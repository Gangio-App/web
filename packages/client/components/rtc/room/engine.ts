import {
  ACESFilmicToneMapping,
  type CanvasTexture,
  Clock,
  type Light,
  Mesh,
  type Object3D,
  MeshBasicMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  Plane,
  Raycaster,
  RingGeometry,
  Scene,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
  PlaneGeometry,
  VideoTexture,
  NoBlending,
  Color,
  DoubleSide,
} from "three";
import { CSS3DObject, CSS3DRenderer } from "three/examples/jsm/renderers/CSS3DRenderer.js";

import { type KeybindId, isKeybindKey } from "@revolt/common/lib/keybinds";

import { type Clip, HOPS, type RoomCharacter, makeCharacter } from "./chibi";
import { outfitKey, starterOutfit } from "./outfit";
import { idleScreen } from "./idleScreen";
import { popSound } from "./popcorn";
import { LIGHTS, type LightId } from "./lights";
import { ChessTable3D, type ChessPacket, type ChessView } from "./games/chess3d";
import { OkeyTable3D, type OkeyPacket, type OkeyView } from "./games/okey3d";
import { PoolTable, type PoolView } from "./pool/table";
import type { Hit } from "./pool/physics";
import type { PoolPacket } from "./pool/rules";
import { PositionBuffer, SEND_HZ, STALE_MS, gainForDistance } from "./positions";
import { type RoomBuild, buildRoom, fallbackRoom } from "./rooms";
import type { Anim, Outfit, Pose, RoomTheme, Seat } from "./types";

const WALK_SPEED = 2.6; // m/s
const RUN_SPEED = 4.6;
const BODY_R = 0.28; // collision radius
/** Emotes that end by themselves (dance keeps going until you move) */
const SHORT_EMOTES: Partial<Record<Anim, number>> = { wave: 2.4, clap: 2.6, cheer: 2.2, samurai_slash: 1.6, ninja_vanish: 1.5, ottoman_salute: 1.6 };

interface Avatar {
  char: RoomCharacter;
  buffer: PositionBuffer;
  pose: Pose;
  /** Emote someone else is playing, until this time */
  emote?: { anim: Anim; until: number };
  /** In the call but not looking at the room: stands still on a spot */
  parked?: boolean;
  /** On the way up to a seat or down from it; x and z are the floor end */
  hop?: { kind: "jump_sit" | "hop_off"; t: number; x: number; z: number; seat: Seat };
  /** The seat they were on a moment ago */
  was?: Seat;
  seen?: boolean;
}

export interface EngineEvents {
  /** Our pose, throttled; send it to everyone */
  pose(p: Pose): void;
  /** Voice gain per participant from distance, ~5 times a second */
  gains(g: Map<string, number>): void;
  /** Voice level 0..1 of a participant right now */
  level(id: string): number;
  /** Someone clicked a character */
  pick?(id: string): void;
  /** Right-clicked someone */
  menu?(id: string): void;
  /** What the E key would do right now, for the on-screen prompt */
  hint?(h: RoomHint): void;
  /** Camera switched between first and third person */
  view?(v: RoomView): void;
  /** Something about the 8-ball game changed; undefined in rooms without a table */
  pool?(v: PoolView | undefined): void;
  /** An 8-ball packet for everyone; `fast` ones may get lost */
  sendPool?(m: PoolPacket, fast?: boolean): void;
  /** Someone clicked a lamp */
  light?(id: LightId): void;
  /** Someone activated the Lounge <-> Game Room door */
  door?(): void;
  /** 3D Chess / Okey / Table Tennis state & network */
  chess?(v: ChessView | undefined): void;
  sendChess?(m: ChessPacket): void;
  okey?(v: OkeyView | undefined): void;
  sendOkey?(m: OkeyPacket, to?: string[]): void;
  /** The room's model is downloading (GLB rooms), then done */
  loading?(on: boolean): void;
}

/** Third person orbits behind you; first person looks out of your eyes */
export type RoomView = "third" | "first";

/** The interaction prompt under the room */
export type RoomHint = "sit" | "stand" | "pool" | "popcorn" | "refund" | "door" | "chess" | "okey" | null;

/** How close a free seat must be for the "E Sit" prompt (metres) */
export const SIT_HINT_DISTANCE = 1.6;
/** What stays in view while we play 8-ball */
const TABLE_LAYER = 1;
const TABLE_BACK = new Color("#bdaaf7");
/** And how close the pool table's rail */
const POOL_HINT_DISTANCE = 1.0;
/** Where people stand to hop onto a seat, in front of it */
const HOP = 0.62;

/**
 * The 3D voice room: draws the room and everyone in it, moves your own
 * character from the keyboard or mouse, and blends everyone else's packets
 * into smooth movement.
 */
export class RoomEngine {
  readonly renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(42, 1, 0.1, 200);
  private clock = new Clock();
  private room!: RoomBuild;
  private me: Avatar;
  private others = new Map<string, Avatar>();
  private keys = new Set<string>();
  private target?: { x: number; z: number; seat?: Seat; pop?: boolean };
  private marker: Mesh;
  private raycaster = new Raycaster();
  private floorPlane = new Plane(new Vector3(0, 1, 0), 0);
  private frame = 0;
  private running = true;
  private lastSent = 0;
  private lastSentPose = "";
  private lastGains = 0;
  private lastHintCheck = 0;
  private hintNow: RoomHint = null;
  private signText = "gangio";
  /** Rings floating over free seats; the close one glows */
  private seatRings = new Map<string, Mesh>();
  private ringGeo = new RingGeometry(0.16, 0.24, 40);
  private localEmote?: { anim: Anim; until: number };
  private view: RoomView = "third";
  /** First-person look up/down, radians, positive looks down */
  private fpPitch = 0.05;
  private resize: ResizeObserver;
  private time = 0;

  // the room's TV: a screen share as a video texture, or a "hole" that shows
  // a page element (the YouTube player) placed right behind the canvas
  private css = new CSS3DRenderer();
  private cssScene = new Scene();
  private tv?: { mesh: Mesh; frame: CSS3DObject; slot: HTMLDivElement };
  private tvVideo?: { el: HTMLVideoElement; tex: VideoTexture };
  private tvMode: "off" | "video" | "page" = "off";

  // camera orbit
  private table?: PoolTable;
  private boards: ChessTable3D[] = [];
  private racks: OkeyTable3D[] = [];
  private chess3d?: ChessTable3D;
  private okey3d?: OkeyTable3D;
  /** The view eases in when we step up to the table: 0 to 1 */
  private atTable = 0;
  private pull?: { x: number; y: number };
  private lightsOff: LightId[] = [];
  private yaw = Math.PI * 0.18;
  private pitch = 0.62;
  private distance = 9;
  private camFocus = new Vector3();
  private drag?: { x: number; y: number; moved: boolean; button: number };

  constructor(
    private host: HTMLElement,
    readonly selfId: string,
    outfit: Outfit,
    theme: RoomTheme,
    private events: EngineEvents,
  ) {
    this.renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    // the "soft" kind ignores the lights' blur radius; this one uses it
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    const canvas = this.renderer.domElement;
    canvas.style.display = "block";
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.outline = "none";
    canvas.tabIndex = 0;
    canvas.style.position = "relative";
    host.prepend(canvas);
    // page layer for the TV, under the canvas
    const cssEl = this.css.domElement;
    cssEl.style.position = "absolute";
    cssEl.style.inset = "0";
    cssEl.style.pointerEvents = "none";
    host.prepend(cssEl);

    this.marker = new Mesh(new RingGeometry(0.22, 0.32, 32), new MeshBasicMaterial({ color: "#b9a7ff", transparent: true, opacity: 0.9 }));
    this.marker.rotation.x = -Math.PI / 2;
    this.marker.visible = false;

    this.me = { char: makeCharacter(outfit), buffer: new PositionBuffer(), pose: { x: 0, z: 0, yaw: Math.PI, anim: "idle" } };
    this.setTheme(theme);

    this.resize = new ResizeObserver(() => this.fit());
    this.resize.observe(host);
    this.fit();
    this.bindInput(canvas);
    this.loop();
  }

  // ---------- room ----------

  setTheme(theme: RoomTheme) {
    if (this.room) {
      this.dropTable();
      this.scene.remove(this.room.group);
      this.room.dispose();
      this.seatRings.forEach((r) => (r.material as MeshBasicMaterial).dispose());
    }
    this.useRoom(buildRoom(theme));
  }

  private useRoom(room: RoomBuild) {
    this.room = room;
    this.scene.background = this.room.background;
    this.scene.fog = this.room.fog ?? null;
    this.scene.add(this.room.group, this.marker, this.me.char.root);
    for (const a of this.others.values()) this.scene.add(a.char.root);
    this.room.setLights?.(this.lightsOff);
    this.placeRoom();
    this.events.loading?.(!!room.ready);
    room.ready?.then(
      () => {
        if (this.room !== room || !this.running) return;
        if (!room.stations) this.placeRoom();
        this.events.loading?.(false);
      },
      (err) => {
        console.warn("[room] model failed to load, using the simple room", err);
        if (this.room !== room || !this.running) return;
        this.scene.remove(room.group);
        room.dispose();
        this.useRoom(fallbackRoom());
      },
    );
  }

  /** Sign, seat rings, spawn spot and TV: again once a GLB room has loaded */
  private placeRoom() {
    this.room.setSign?.(this.signText);
    // seat rings live in the room group, so they go with it
    this.seatRings.forEach((r) => {
      r.removeFromParent();
      (r.material as MeshBasicMaterial).dispose();
    });
    this.seatRings.clear();
    for (const seat of this.room.seats) {
      const ring = new Mesh(
        this.ringGeo,
        new MeshBasicMaterial({ color: "#b9a7ff", transparent: true, opacity: 0.5, depthWrite: false, side: DoubleSide }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(seat.x, this.floorY(seat.x, seat.z) + seat.y + 0.018, seat.z);
      ring.renderOrder = 2;
      this.room.group.add(ring);
      this.seatRings.set(seat.id, ring);
    }
    // a free spot near the door
    const { x, z } = this.room.spawn;
    const spread = () => (Math.random() - 0.5) * 2;
    Object.assign(this.me.pose, { x: x + spread(), z: z + spread(), anim: "idle", seat: undefined, pop: undefined });
    this.collide(this.me.pose);
    this.target = undefined;
    this.camFocus.set(this.me.pose.x, 1 + this.floorY(this.me.pose.x, this.me.pose.z), this.me.pose.z);
    if (this.room.look && this.looked !== this.room) {
      Object.assign(this, this.room.look);
      this.looked = this.room;
    }
    this.lastSentPose = "";
    this.me.hop = this.me.was = undefined;
    this.buildTv();
    this.dropTable();
    if (this.room.pool) {
      this.table = new PoolTable(this.room.pool, this.selfId, {
        send: (m, fast) => this.events.sendPool?.(m, fast),
        changed: (v) => this.events.pool?.(v),
        sound: (h) => poolSound(h, this.table ? Math.hypot(this.me.pose.x - this.table.at.x, this.me.pose.z - this.table.at.z) : 9),
      });
      this.scene.add(this.table.group);
      this.events.pool?.(this.table.view());
    }
    const st = this.room.stations;
    if (!st) return;
    this.boards = st.chess.map((at, table) => new ChessTable3D(at,this.selfId,{
      send:m=>this.events.sendChess?.({...m,table}),
      changed:v=>{if(this.chess3d && this.chess3d.at === at)this.events.chess?.(v)}
    }));
    this.racks = st.okey.map((at, table) => new OkeyTable3D(at,this.selfId,{
      send:(m,to)=>this.events.sendOkey?.({...m,table},to),
      changed:v=>{if(this.okey3d && this.okey3d.at === at)this.events.okey?.(v)}
    }, table===1));
    for(const g of [...this.boards,...this.racks])this.scene.add(g.group);
  }

  private dropTable() {
    if (this.table) {
      if (this.table.playing) this.table.leave();
      this.table.dispose();
      this.table = undefined;
      this.events.pool?.(undefined);
    }
    for(const g of [...this.boards,...this.racks]){
      if(g.playing)g.leave();
      g.dispose();
    }
    this.boards=[];this.racks=[];
    this.chess3d=undefined;this.okey3d=undefined;
    this.events.chess?.(undefined);this.events.okey?.(undefined);
  }

  // ---------- lights ----------

  /** Which lights can be switched here; empty in rooms without switches */
  get switches(): LightId[] {
    return this.room.lights ?? (this.room.switches?.length ? [...LIGHTS] : []);
  }
  setLights(off: LightId[]) {
    this.lightsOff = off;
    this.room.setLights?.(off);
  }

  // ---------- 8-ball ----------

  get pool() {
    return this.table;
  }
  /** Close enough to the table to follow a game */
  get watchingPool() {
    const t = this.table;
    return !!t && Math.hypot(this.me.pose.x - t.at.x, this.me.pose.z - t.at.z) < 3.6;
  }
  receivePool(id: string, m: PoolPacket) {
    this.table?.receive(id, m);
  }
  /** Step up to the table, or leave it */
  togglePool() {
    const t = this.table;
    if (!t) return;
    if (t.playing) return t.leave();
    if (this.view === "first") this.setView("third");
    this.target = undefined;
    this.marker.visible = false;
    this.localEmote = undefined;
    if (this.me.pose.anim === "sit") this.standUp();
    if (t.join()) this.atTable = 0;
  }
  private tableOnly = false;
  /**
   * The table and what is on it sit on a layer of their own as well, so the
   * camera can leave out everything else
   */
  private showOnlyTable(on: boolean) {
    this.tableOnly = on;
    const all = (o: Object3D) => o.traverse((x) => x.layers.enable(TABLE_LAYER));
    if (on) {
      all(this.table!.group);
      this.scene.traverse((o) => (o as Light).isLight && o.layers.enable(TABLE_LAYER));
    }
    this.camera.layers.set(on ? TABLE_LAYER : 0);
    this.camera.up.set(0, 1, 0);
    this.room.showTable?.(on);
    this.scene.background = on ? TABLE_BACK : this.room.background;
    this.css.domElement.style.visibility = on ? "hidden" : "";
  }
  /** Straight down on the table, as large as fits between the score and the buttons */
  private lookAtTable(dt: number) {
    const t = this.table!;
    this.atTable = Math.min(1, this.atTable + dt * 2.6);
    const w = this.host.clientWidth;
    const h = this.host.clientHeight;
    const tall = h > w * 1.05;
    const [tw, th] = tall ? [1.56, 2.6] : [2.6, 1.56];
    const top = 112;
    const bottom = 84;
    const scale = Math.max(40, Math.min((w - (tall ? 124 : 176)) / tw, (h - top - bottom) / th));
    const ease = 1 + 0.35 * (1 - this.atTable) ** 3;
    const d = (h / scale / (2 * Math.tan((this.camera.fov * Math.PI) / 360))) * ease;
    // the free space isn't quite in the middle of the screen
    const off = (top - bottom) / 2 / scale;
    const x = t.at.x - (tall ? off : 0);
    const z = t.at.z - (tall ? 0 : off);
    this.camera.up.set(tall ? -1 : 0, 0, tall ? 0 : -1);
    this.camera.position.set(x, t.at.y + d, z);
    this.camera.lookAt(x, t.at.y, z);
  }
  // ---------- popcorn ----------

  private nearPopcorn() {
    const c = this.room.popcorn;
    return !!c && Math.hypot(this.me.pose.x - c.at.x, this.me.pose.z - c.at.z) < 1.15;
  }

  /** Take a bucket from the snack bar, or give it back */
  togglePopcorn() {
    const c = this.room.popcorn;
    const p = this.me.pose;
    if (!c || this.me.hop) return;
    if (p.anim === "sit") this.standUp();
    this.target = undefined;
    this.marker.visible = false;
    this.localEmote = undefined;
    p.yaw = Math.atan2(c.x - p.x, c.z - p.z);
    p.pop = p.pop ? undefined : true;
    if (p.pop) popSound();
    this.sendNow();
  }

  private nearTable() {
    const t = this.table;
    if (!t) return false;
    const dx = Math.max(0, Math.abs(this.me.pose.x - t.at.x) - 1.05);
    const dz = Math.max(0, Math.abs(this.me.pose.z - t.at.z) - 0.55);
    return Math.hypot(dx, dz) < POOL_HINT_DISTANCE;
  }

  /** Both players' places while they play: at the cue, or waiting beside the table */
  private poolSpot(id: string): { x: number; z: number; yaw: number; anim: Anim } | undefined {
    const t = this.table!;
    const seat = t.state.players[0] === id ? 0 : t.state.players[1] === id ? 1 : undefined;
    if (seat === undefined) return;
    const since = (performance.now() - t.shotAt) / 1000;
    if (t.shooter === id && (t.state.phase === "aim" || t.busy)) {
      const s = this.stood && t.busy ? this.stood : t.stand();
      if (!t.busy) this.stood = s;
      return { ...s, anim: t.busy ? (since < 0.6 ? "shoot" : "idle") : "aim" };
    }
    // on the far side, so their heads don't cover the table
    return { x: t.at.x + (seat ? 0.62 : -0.62), z: t.at.z - 1.2, yaw: 0, anim: t.state.phase === "over" && t.state.winner === seat ? "cheer" : "idle" };
  }
  private stood?: { x: number; z: number; yaw: number };

  /** Switch between first and third person */
  setView(v: RoomView) {
    if (this.view === v) return;
    this.view = v;
    this.camera.fov = v === "first" ? 74 : 42;
    this.camera.updateProjectionMatrix();
    if (v === "first") {
      this.fpPitch = 0.05;
      // look where the character faces
      if (this.me.pose.anim !== "sit") this.yaw = this.me.pose.yaw - Math.PI;
      this.target = undefined;
      this.marker.visible = false;
    } else if (document.pointerLockElement === this.renderer.domElement) document.exitPointerLock();
    this.me.char.root.visible = v === "third";
    this.events.view?.(v);
  }

  toggleView() {
    this.setView(this.view === "first" ? "third" : "first");
  }

  get currentView() {
    return this.view;
  }

  /** Whether the mouse is captured for first-person looking */
  get lookLocked() {
    return document.pointerLockElement === this.renderer.domElement;
  }

  /** Standing on the room's stage: everyone hears you at full volume */
  get onStage() {
    const st = this.room.stage;
    return !!st && onTheStage(st, this.me.pose);
  }

  /** The text on the room's sign: the channel name */
  setSign(text: string) {
    this.signText = text || "gangio";
    this.room.setSign?.(this.signText);
  }

  /** Free seat closest to me within the prompt distance */
  private closeSeat() {
    const p = this.me.pose;
    if (p.anim === "sit" || this.table?.playing) return undefined;
    return this.nearestSeat(p.x, p.z, SIT_HINT_DISTANCE);
  }

  private updateSeatRings(now: number) {
    const sitting = this.me.pose.anim === "sit";
    const close = this.closeSeat();
    const pulse = 0.5 + 0.5 * Math.sin(now / 320);
    for (const seat of this.room.seats) {
      const ring = this.seatRings.get(seat.id);
      if (!ring) continue;
      ring.visible = !sitting && !this.table?.playing && !this.taken(seat);
      if (!ring.visible) continue;
      const hot = close?.id === seat.id;
      const mat = ring.material as MeshBasicMaterial;
      mat.opacity = hot ? 0.75 + 0.25 * pulse : 0.22 + 0.12 * pulse;
      ring.scale.setScalar(hot ? 1.25 + 0.08 * pulse : 1);
    }
    if (now - this.lastHintCheck < 150) return;
    this.lastHintCheck = now;
    const t = this.table;
    const free = !!t && t.state.players.includes(null);
    const st = this.nearStation();
    const hint: RoomHint = t?.playing
      ? null
      : sitting
        ? "stand"
        : this.nearDoor()
          ? "door"
          : st
            ? st
            : this.nearPopcorn()
              ? (this.me.pose.pop ? "refund" : "popcorn")
              : free && this.nearTable()
                ? "pool"
                : close
                  ? "sit"
                  : null;
    if (hint !== this.hintNow) {
      this.hintNow = hint;
      this.events.hint?.(hint);
    }
  }

  private nearDoor() {
    const d = this.room.door;
    if (!d) return false;
    return Math.hypot(this.me.pose.x - d.x, this.me.pose.z - d.z) < 1.35;
  }

  private nearest<T extends {at:{x:number;z:number}}>(all:T[]){
    const d=(g:T)=>Math.hypot(this.me.pose.x-g.at.x,this.me.pose.z-g.at.z);
    return [...all].sort((a,b)=>d(a)-d(b))[0];
  }
  private nearStation(): "chess" | "okey" | null {
    if(this.chess3d?.playing||this.okey3d?.playing)return null;
    const s=this.room.stations;
    if(!s)return null;
    let distance=Infinity,kind:"chess"|"okey"|null=null;
    for(const k of ["chess","okey"] as const)for(const pt of s[k]){
      const d=Math.hypot(this.me.pose.x-pt.x,this.me.pose.z-pt.z);
      if(d<pt.r&&d<distance){kind=k;distance=d}
    }
    return kind;
  }
  get chess(){return this.chess3d}
  get near101(){return this.nearest(this.racks)?.hundred ?? false}
  get okey(){return this.okey3d}
  receiveChess(id:string,m:ChessPacket){this.boards[m.table??0]?.receive(id,m)}
  receiveOkey(id:string,m:OkeyPacket){this.racks[m.table??0]?.receive(id,m)}
  greetTables(id:string, chess:(m:ChessPacket)=>void){
    this.boards.forEach((g,table)=>g.hello(m=>chess({...m,table})));
    for(const g of this.racks)g.hello(id);
  }
  toggleChess(){
    if(this.chess3d?.playing)return this.chess3d.leave();
    if(this.nearStation()!=="chess")return;
    if(this.view==="first")this.setView("third");
    if(document.pointerLockElement)document.exitPointerLock();
    this.chess3d=this.nearest(this.boards);
    this.chess3d?.join();
  }
  toggleOkey(){
    if(this.okey3d?.playing)return this.okey3d.leave();
    if(this.nearStation()!=="okey")return;
    if(this.view==="first")this.setView("third");
    if(document.pointerLockElement)document.exitPointerLock();
    this.okey3d=this.nearest(this.racks);
    this.okey3d?.join();
  }
  private lookAtStation(dt: number) {
    this.camera.up.set(0, 1, 0);
    if (this.chess3d?.playing) {
      const a = this.chess3d.at;
      const side = this.chess3d.me === 1 ? -1 : 1;
      const goal = new Vector3(a.x, a.y + 1.65, a.z + 0.67 * side);
      this.camera.position.lerp(goal, Math.min(1, dt * 6));
      this.camera.lookAt(a.x, a.y, a.z);
    } else if (this.okey3d?.playing) {
      const a = this.okey3d.at;
      const m = this.okey3d.me ?? 0;
      const ox=Math.sin(m*Math.PI/2),oz=Math.cos(m*Math.PI/2);
      const dist=3.2;
      const goal=new Vector3(a.x+ox*dist,a.y+dist*.65625,a.z+oz*dist);
      this.camera.position.lerp(goal, Math.min(1, dt * 6));
      this.camera.lookAt(a.x+ox*.42,a.y,a.z+oz*.42);
    }
  }

  // ---------- TV ----------

  /** Page element shown on the TV in "page" mode (sized 1280×720 css px) */
  get screenSlot(): HTMLDivElement | undefined {
    return this.tv?.slot;
  }

  private buildTv() {
    const keepSlot = this.tv?.slot;
    if (this.tv) {
      this.scene.remove(this.tv.mesh);
      this.tv.mesh.geometry.dispose();
      this.cssScene.remove(this.tv.frame);
      this.tv = undefined;
    }
    const s = this.room.screen;
    if (!s) return;
    const mesh = new Mesh(new PlaneGeometry(s.w, s.h), new MeshBasicMaterial({ color: "#07060b" }));
    mesh.position.set(s.x, s.y, s.z);
    mesh.rotation.y = s.yaw;
    const slot = keepSlot ?? document.createElement("div");
    slot.style.width = "1280px";
    slot.style.height = "720px";
    slot.style.background = "#000";
    slot.style.overflow = "hidden";
    const frame = new CSS3DObject(slot);
    frame.position.copy(mesh.position);
    frame.rotation.y = s.yaw;
    frame.scale.setScalar(s.w / 1280);
    // a video fills the screen's height or width, whichever fits
    this.scene.add(mesh);
    this.cssScene.add(frame);
    this.tv = { mesh, frame, slot };
    this.applyTv();
  }

  /** Show a screen share on the TV (undefined to turn it off) */
  setScreenVideo(video: HTMLVideoElement | undefined) {
    if (this.tvVideo?.el === video) return;
    this.tvVideo?.tex.dispose();
    this.tvVideo = video ? { el: video, tex: new VideoTexture(video) } : undefined;
    if (this.tvVideo) this.tvVideo.tex.colorSpace = SRGBColorSpace;
    this.applyTv();
  }

  /** Show the page element in `screenSlot` on the TV */
  setScreenPage(on: boolean) {
    this.tvPage = on;
    this.applyTv();
  }
  private tvPage = false;
  private looked?: RoomBuild;
  private nap?: CanvasTexture;

  private applyTv() {
    const tv = this.tv;
    if (!tv) return;
    const old = tv.mesh.material as MeshBasicMaterial;
    tv.mesh.scale.set(1, 1, 1);
    if (this.tvVideo) {
      this.tvMode = "video";
      tv.mesh.material = new MeshBasicMaterial({ map: this.tvVideo.tex, toneMapped: false });
    } else if (this.tvPage) {
      this.tvMode = "page";
      // writes transparent pixels, so the page element behind the canvas shows,
      // while people walking in front of the TV still cover it
      tv.mesh.material = new MeshBasicMaterial({ color: new Color(0, 0, 0), opacity: 0, blending: NoBlending, side: DoubleSide });
    } else {
      this.tvMode = "off";
      tv.mesh.material = new MeshBasicMaterial({ map: this.room.idle ?? (this.nap ??= idleScreen(this.room.screen!.w / this.room.screen!.h)), toneMapped: false });
    }
    old.dispose();
    this.room.setScreen?.(this.tvMode, this.tvVideo?.tex);
    tv.slot.style.visibility = this.tvMode === "page" ? "visible" : "hidden";
  }

  /** Keep a screen share's picture in proportion inside the TV frame */
  private fitTvVideo() {
    const v = this.tvVideo?.el;
    const tv = this.tv;
    if (!v || !tv || !v.videoWidth || !v.videoHeight) return;
    const s = this.room.screen!;
    const a = v.videoWidth / v.videoHeight;
    const frame = s.w / s.h;
    tv.mesh.scale.set(a < frame ? a / frame : 1, a > frame ? frame / a : 1, 1);
  }

  get seats() {
    return this.room.seats;
  }

  // ---------- people ----------

  setOutfit(id: string, outfit: Outfit) {
    const a = id === this.selfId ? this.me : this.others.get(id);
    a?.char.setOutfit(outfit);
  }

  /** Someone's pose arrived */
  receive(id: string, pose: Pose, outfit?: Outfit, sentAt?: number) {
    let a = this.others.get(id);
    if (!a) {
      a = { char: makeCharacter(outfit ?? starterOutfit(id)), buffer: new PositionBuffer(), pose };
      a.char.root.position.set(pose.x, 0, pose.z);
      this.others.set(id, a);
      this.scene.add(a.char.root);
    } else if (outfit && outfitKey(outfit) !== outfitKey(a.char.outfit)) a.char.setOutfit(outfit);
    a.parked = false;
    a.buffer.receive(pose, performance.now(), sentAt);
  }

  /**
   * Someone in the call who isn't looking at the room: stand them on a spot
   * of their own so the room shows everyone. Their packets take over if they
   * open it.
   */
  park(id: string, outfit: Outfit) {
    const a = this.others.get(id);
    if (a && !a.parked) return;
    if (a) {
      if (outfitKey(outfit) !== outfitKey(a.char.outfit)) a.char.setOutfit(outfit);
      return;
    }
    let h = 0;
    for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
    const free = this.room.seats.filter((s) => !this.taken(s));
    const seat = free.length ? free[h % free.length] : undefined;
    const pose: Pose = seat
      ? { x: seat.x, z: seat.z, yaw: seat.yaw, anim: "sit", seat: seat.id }
      : { x: this.room.spawn.x + ((h % 7) - 3) * 0.8, z: this.room.spawn.z - 2 - ((h >> 3) % 3), yaw: Math.PI, anim: "idle" };
    this.receive(id, pose, outfit);
    this.others.get(id)!.parked = true;
  }

  emote(id: string, anim: Anim) {
    const a = this.others.get(id);
    if (a) a.emote = { anim, until: performance.now() + (SHORT_EMOTES[anim] ?? 8) * 1000 };
  }

  remove(id: string) {
    for(const g of [...this.boards,...this.racks])g.drop(id);
    const a = this.others.get(id);
    if (!a) return;
    a.char.dispose();
    this.others.delete(id);
    this.table?.drop(id);

  }

  has(id: string) {
    return this.others.has(id);
  }

  /** Do we answer for the room when someone new comes in? One of us is enough */
  answers(to: string) {
    const here = [this.selfId, ...[...this.others].filter(([, a]) => !a.parked).map(([id]) => id)].filter((id) => id !== to);
    return here.sort()[0] === this.selfId;
  }

  /** Everyone drawn besides us */
  ids() {
    return [...this.others.keys()];
  }

  /** The element that follows someone's head (name tag, bubble) */
  attachLabel(id: string, el: HTMLElement | undefined) {
    if (el) this.labels.set(id, el);
    else this.labels.delete(id);
  }
  private labels = new Map<string, HTMLElement>();

  /** Play an emote ourselves */
  playEmote(anim: Anim) {
    if (this.table?.playing || this.me.hop) return;
    if (this.me.pose.anim === "sit" && anim !== "wave" && anim !== "clap") this.standUp();
    this.target = undefined;
    this.localEmote = { anim, until: performance.now() + (SHORT_EMOTES[anim] ?? 600) * 1000 };
    this.sendNow();
  }

  /** Sit on the nearest free seat, or stand up */
  toggleSit() {
    if (this.table?.playing || this.me.hop) return;
    if (this.me.pose.anim === "sit") return this.standUp();
    const seat = this.nearestSeat(this.me.pose.x, this.me.pose.z, 6);
    if (!seat) return;
    this.target = this.frontOf(seat);
    this.marker.position.set(seat.x, this.floorY(seat.x, seat.z) + 0.02, seat.z);
    this.marker.visible = true;
  }

  currentPose() {
    return this.me.pose;
  }

  // ---------- internals ----------

  /** The spot on the floor someone hops up from */
  private frontOf(seat: Seat) {
    return { x: seat.x + Math.sin(seat.yaw) * HOP, z: seat.z + Math.cos(seat.yaw) * HOP, seat };
  }

  private standUp() {
    const p = this.me.pose;
    const s = this.room.seats.find((x) => x.id === p.seat);
    p.anim = "idle";
    p.seat = undefined;
    if (s) Object.assign(p, { x: this.frontOf(s).x, z: this.frontOf(s).z });
    this.collide(p);
    if (s) this.me.hop = { kind: "hop_off", t: 0, x: p.x, z: p.z, seat: s };
    this.sendNow();
  }

  private taken(seat: Seat) {
    for (const a of this.others.values()) if (a.pose.seat === seat.id) return true;
    return false;
  }

  private nearestSeat(x: number, z: number, within: number) {
    let best: Seat | undefined;
    let bestD = within;
    for (const s of this.room.seats) {
      const d = Math.hypot(s.x - x, s.z - z);
      if (d < bestD && !this.taken(s)) {
        best = s;
        bestD = d;
      }
    }
    return best;
  }

  private collide(p: { x: number; z: number }) {
    const b = this.room.bounds;
    for (let pass = 0; pass < 2; pass++) {
      for (const o of this.room.obstacles) {
        const dx = p.x - o.x;
        const dz = p.z - o.z;
        const d = Math.hypot(dx, dz);
        const min = o.r + BODY_R;
        if (d < min && d > 0.0001) {
          p.x = o.x + (dx / d) * min;
          p.z = o.z + (dz / d) * min;
        }
      }
      p.x = Math.min(b.maxX, Math.max(b.minX, p.x));
      p.z = Math.min(b.maxZ, Math.max(b.minZ, p.z));
    }
  }

  private fit() {
    const w = Math.max(1, this.host.clientWidth);
    const h = Math.max(1, this.host.clientHeight);
    this.renderer.setSize(w, h, false);
    this.css.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private typing(e: KeyboardEvent) {
    const t = e.target as HTMLElement | null;
    return !!t && (t.isContentEditable || t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT");
  }

  private bindInput(canvas: HTMLCanvasElement) {
    // movement is tracked by action, so rebinding (Settings > Keybinds) just works
    const MOVES = ["room_forward", "room_back", "room_left", "room_right", "room_run"] as const;
    const ARROWS: Record<string, string> = { arrowup: "room_forward", arrowdown: "room_back", arrowleft: "room_left", arrowright: "room_right" };
    const down = (e: KeyboardEvent) => {
      if (this.typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (!this.host.isConnected) return;
      const arrow = ARROWS[e.key.toLowerCase()];
      // only steal arrows when the room has focus, so chat keeps working
      if (arrow && document.activeElement === canvas) {
        this.keys.add(arrow);
        e.preventDefault();
      }
      for (const id of MOVES)
        if (isKeybindKey(e, id)) {
          this.keys.add(id);
          if (id !== "room_run") e.preventDefault();
        }
      if (document.activeElement !== canvas || e.repeat) return;
      if (isKeybindKey(e, "room_sit")) {
        if (this.hintNow === "door") this.events.door?.();
        else if (this.hintNow === "chess") this.toggleChess();
        else if (this.hintNow === "okey") this.toggleOkey();
        else if (this.hintNow === "pool") this.togglePool();
        else if (this.hintNow === "popcorn" || this.hintNow === "refund") this.togglePopcorn();
        else this.toggleSit();
      }
      if (this.table?.playing) return;
      if (isKeybindKey(e, "room_view")) this.toggleView();
      if (isKeybindKey(e, "room_turn_left")) this.yaw += 0.35;
      if (isKeybindKey(e, "room_turn_right")) this.yaw -= 0.35;
      const emotes: [KeybindId, Anim][] = [["room_wave", "wave"], ["room_clap", "clap"], ["room_cheer", "cheer"], ["room_dance", "dance"]];
      for (const [id, anim] of emotes) if (isKeybindKey(e, id)) this.playEmote(anim);
    };
    const up = (e: KeyboardEvent) => {
      const arrow = ARROWS[e.key.toLowerCase()];
      if (arrow) this.keys.delete(arrow);
      for (const id of MOVES) if (isKeybindKey(e, id)) this.keys.delete(id);
    };
    const blur = () => this.keys.clear();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);

    const pointerDown = (e: PointerEvent) => {
      canvas.focus();
      if (this.okey3d?.playing) return;
      if (this.chess3d?.playing && e.button === 0) {
        this.raycaster.setFromCamera(this.ndc(e), this.camera);
        if (this.chess3d.onPointerDown(this.raycaster.ray)) return;
      }
      const t = this.table;
      if (t?.playing) {
        this.drag = { x: e.clientX, y: e.clientY, moved: false, button: e.button };
        canvas.setPointerCapture(e.pointerId);
        if (e.button === 0) {
          // a finger only aims; it shoots with the slider on the side
          if (e.pointerType !== "touch" && t.ready) this.pull = { x: e.clientX, y: e.clientY };
          else this.aimAt(e);
        }
        return;
      }
      if (this.view === "first") {
        if (document.pointerLockElement !== canvas) {
          void canvas.requestPointerLock?.();
          return;
        }
        // locked: a click picks whoever is in the middle of the view
        if (e.button === 0) this.pickAt(new Vector2(0, 0));
        return;
      }
      this.drag = { x: e.clientX, y: e.clientY, moved: false, button: e.button };
      canvas.setPointerCapture(e.pointerId);
    };
    let swung = false;
    const pointerMove = (e: PointerEvent) => {
      const t = this.table;
      if (t?.playing) {
        if (this.pull) {
          // pull away from the ball: the further, the harder
          t.setPower((Math.hypot(e.clientX - this.pull.x, e.clientY - this.pull.y) - 6) / 190);
        } else if (e.pointerType !== "touch" || this.drag) this.aimAt(e);
        return;
      }
      if (!this.drag) return;
      const dx = e.clientX - this.drag.x;
      const dy = e.clientY - this.drag.y;
      if (!this.drag.moved && Math.hypot(dx, dy) < 4) return;
      this.drag.moved = true;
      this.drag.x = e.clientX;
      this.drag.y = e.clientY;
      this.yaw -= dx * 0.006;
      this.pitch = Math.min(1.25, Math.max(0.22, this.pitch + dy * 0.004));
    };
    const pointerUp = (e: PointerEvent) => {
      const d = this.drag;
      this.drag = undefined;
      swung = !!d?.moved;
      const t = this.table;
      if (t?.playing) {
        if (this.pull) {
          this.pull = undefined;
          if (t.power > 0.03) t.shoot();
          else t.setPower(0);
        } else if (d?.button === 0) t.place();
        return;
      }
      if (!d || d.moved || d.button !== 0) return;
      this.click(e);
    };
    const look = (e: MouseEvent) => {
      if (document.pointerLockElement !== canvas) return;
      this.yaw -= e.movementX * 0.0022;
      this.fpPitch = Math.min(1.35, Math.max(-1.35, this.fpPitch + e.movementY * 0.0022));
    };
    const lockChange = () => this.events.view?.(this.view);
    document.addEventListener("mousemove", look);
    document.addEventListener("pointerlockchange", lockChange);
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      if (this.view === "first" || this.table?.playing) return;
      this.distance = Math.min(18, Math.max(3.5, this.distance * (1 + Math.sign(e.deltaY) * 0.1)));
    };
    canvas.addEventListener("pointerdown", pointerDown);
    canvas.addEventListener("pointermove", pointerMove);
    canvas.addEventListener("pointerup", pointerUp);
    canvas.addEventListener("wheel", wheel, { passive: false });
    canvas.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      // turning the camera with the right button isn't asking for a menu
      if (swung || this.drag?.moved || this.view === "first" || this.table?.playing) return;
      const id = this.personAt(this.ndc(e));
      if (id) this.events.menu?.(id);
    });

    this.unbind = () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
      document.removeEventListener("mousemove", look);
      document.removeEventListener("pointerlockchange", lockChange);
      if (document.pointerLockElement === canvas) document.exitPointerLock();
    };
  }
  private unbind = () => {};

  /** Aim at (or hold the cue ball over) the spot under the pointer */
  private aimAt(e: PointerEvent) {
    const t = this.table!;
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.raycaster.setFromCamera(new Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1), this.camera);
    const p = new Vector3();
    if (this.raycaster.ray.intersectPlane(new Plane(new Vector3(0, 1, 0), -t.at.y - 0.042), p)) t.pointAt(p.x, p.z);
  }

  private ndc(e: MouseEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    return new Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
  }

  /** Whoever is under this point of the view */
  private personAt(ndc: Vector2) {
    this.raycaster.setFromCamera(ndc, this.camera);
    let hit: { id: string; d: number } | undefined;
    for (const [id, a] of this.others) {
      const head = new Vector3(a.char.root.position.x, a.char.root.position.y + 0.8, a.char.root.position.z);
      const d = this.raycaster.ray.distanceToPoint(head);
      if (d < 0.55 && (!hit || d < hit.d)) hit = { id, d };
    }
    return hit?.id;
  }

  /** Open the profile of whoever is under this point of the view */
  private pickAt(ndc: Vector2) {
    const id = this.personAt(ndc);
    if (id) this.events.pick?.(id);
    return !!id;
  }

  private click(e: PointerEvent) {
    if (this.pickAt(this.ndc(e))) return;
    const lamp = this.lampAt();
    if (lamp && this.events.light) return this.events.light(lamp.id);

    // the snack bar: walk up and take one
    const c = this.room.popcorn;
    if (c && this.raycaster.ray.distanceToPoint(new Vector3(c.x, c.y, c.z)) < 0.4) {
      if (this.me.pose.anim === "sit") this.standUp();
      this.localEmote = undefined;
      this.target = { ...c.at, pop: true };
      this.marker.position.set(c.at.x, this.floorY(c.at.x, c.at.z) + 0.03, c.at.z);
      this.marker.visible = true;
      return;
    }
    const p = this.floorAt();
    if (!p) return;
    // clicked near a seat: go sit there
    const seat = this.nearestSeat(p.x, p.z, 0.7);
    if (this.me.pose.anim === "sit") this.standUp();
    this.localEmote = undefined;
    const t = seat ? this.frontOf(seat) : { x: p.x, z: p.z };
    if (!seat) this.collide(t);
    this.target = t;
    this.marker.position.set(t.x, this.floorY(t.x, t.z) + 0.03, t.z);
    this.marker.visible = true;
  }

  /** The spot on the floor under the pointer; higher steps are in front of lower ones */
  private floorAt() {
    const p = new Vector3();
    for (const y of [...(this.room.levels ?? [0])].sort((a, b) => b - a)) {
      this.floorPlane.constant = -y;
      if (this.raycaster.ray.intersectPlane(this.floorPlane, p) && (!this.room.levels || Math.abs(this.floorY(p.x, p.z) - y) < 0.01)) return p;
    }
    // the front of a step
    this.floorPlane.constant = 0;
    return this.raycaster.ray.intersectPlane(this.floorPlane, p) ? p : undefined;
  }

  /** A lamp under the pointer: switch it */
  private lampAt() {
    const ray = this.raycaster.ray;
    let best: { id: LightId; d: number } | undefined;
    for (const s of this.room.switches ?? []) {
      if (!s.r) continue;
      const at = new Vector3(s.x, s.y, s.z);
      if (ray.distanceToPoint(at) > s.r) continue;
      const d = at.distanceTo(this.camera.position);
      if (!best || d < best.d) best = { id: s.id, d };
    }
    return best;
  }

  private sendNow() {
    this.lastSent = 0;
    this.lastSentPose = "";
  }

  private moveLocal(dt: number) {
    const p = this.me.pose;
    const k = this.keys;
    if(this.chess3d?.playing||this.okey3d?.playing){p.anim="idle";return}
    if (this.me.hop) return;
    if (this.table?.playing) {
      // at the table: the arrows and A, D nudge the aim
      const fine = k.has("room_run") ? 0.12 : 0.5;
      this.table.turn(((k.has("room_right") ? 1 : 0) - (k.has("room_left") ? 1 : 0)) * fine * dt);
      const s = this.poolSpot(this.selfId)!;
      const d = Math.hypot(s.x - p.x, s.z - p.z);
      const step = Math.min(1, (dt * 7 * Math.max(0.35, d)) / Math.max(d, 0.001));
      p.x += (s.x - p.x) * step;
      p.z += (s.z - p.z) * step;
      p.yaw = turnTo(p.yaw, s.yaw, dt * 10);
      p.anim = d > 0.5 ? "run" : s.anim;
      return;
    }
    if (p.anim === "aim" || p.anim === "shoot" || p.anim === "cheer") p.anim = "idle";
    let mx = (k.has("room_right") ? 1 : 0) - (k.has("room_left") ? 1 : 0);
    let mz = (k.has("room_back") ? 1 : 0) - (k.has("room_forward") ? 1 : 0);
    const run = k.has("room_run");
    if (mx || mz) {
      // keys move relative to the camera
      const len = Math.hypot(mx, mz);
      mx /= len;
      mz /= len;
      const s = Math.sin(this.yaw);
      const c = Math.cos(this.yaw);
      const wx = mx * c + mz * s;
      const wz = -mx * s + mz * c;
      if (p.anim === "sit") this.standUp();
      this.target = undefined;
      this.marker.visible = false;
      this.localEmote = undefined;
      const speed = run ? RUN_SPEED : WALK_SPEED;
      p.x += wx * speed * dt;
      p.z += wz * speed * dt;
      // first person: the body faces where you look, strafing included
      p.yaw = turnTo(p.yaw, this.view === "first" ? this.yaw + Math.PI : Math.atan2(wx, wz), dt * 12);
      p.anim = run ? "run" : "walk";
      this.collide(p);
      return;
    }
    if (this.target && p.anim !== "sit") {
      const dx = this.target.x - p.x;
      const dz = this.target.z - p.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.08) {
        const { seat, pop } = this.target;
        this.target = undefined;
        this.marker.visible = false;
        if (seat && !this.taken(seat)) {
          this.me.hop = { kind: "jump_sit", t: 0, x: p.x, z: p.z, seat };
          Object.assign(p, { x: seat.x, z: seat.z, yaw: seat.yaw, anim: "sit", seat: seat.id });
          // first person: look out from the seat
          if (this.view === "first") {
            this.yaw = seat.yaw - Math.PI;
            this.fpPitch = 0.05;
          }
          this.sendNow();
          return;
        }
        p.anim = "idle";
        if (pop && !p.pop) this.togglePopcorn();
        return;
      }
      const step = Math.min(d, WALK_SPEED * 1.1 * dt);
      const before = { x: p.x, z: p.z };
      p.x += (dx / d) * step;
      p.z += (dz / d) * step;
      if (!this.target.seat) this.collide(p);
      p.yaw = turnTo(p.yaw, Math.atan2(dx, dz), dt * 12);
      p.anim = "walk";
      // stuck against something: give up
      if (!this.target.seat && Math.hypot(p.x - before.x, p.z - before.z) < step * 0.15) {
        this.target = undefined;
        this.marker.visible = false;
        p.anim = "idle";
      }
      return;
    }
    if (p.anim === "walk" || p.anim === "run") p.anim = "idle";
    // standing still in first person: turn with the view so others see where you look
    if (this.view === "first" && p.anim !== "sit") p.yaw = turnTo(p.yaw, this.yaw + Math.PI, dt * 10);
  }

  private roomFps = 0;
  private nextRender = 0;

  setStreamingPerformance(fps: number) {
    if (this.roomFps === fps) return;
    const active = fps > 0;
    this.roomFps = fps;
    this.nextRender = 0;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, fps === 20 ? 0.8 : active ? 1 : 2));
    this.renderer.shadowMap.enabled = !active;
    this.fit();
  }

  private loop = () => {
    if (!this.running) return;
    this.frame = requestAnimationFrame(this.loop);
    const now = performance.now();
    if (this.roomFps) {
      if (now < this.nextRender) return;
      // Carry fractional frames across refresh rates, but never catch up after a stall.
      const step = 1000 / this.roomFps;
      this.nextRender = (now - this.nextRender >= step ? now : this.nextRender) + step;
    }
    const dt = Math.min(0.05, this.clock.getDelta());
    this.time += dt;

    this.moveLocal(dt);
    this.updateSeatRings(now);
    const p = this.me.pose;
    let anim: Anim = p.anim;
    if (this.localEmote) {
      if (now > this.localEmote.until || p.anim === "walk" || p.anim === "run") this.localEmote = undefined;
      else anim = this.localEmote.anim;
    }
    this.me.char.handsFree?.(!!this.table?.playing || anim === "clap" || !!p.pop);
    this.me.char.snack?.(!!p.pop);
    this.me.char.root.visible=this.view==="third"&&!this.okey3d?.playing;
    this.show(this.me, dt, p.x, p.z, p.yaw, anim, this.events.level(this.selfId), this.room.seats.find((s) => s.id === p.seat));

    // send our pose: 10/s while it changes, once a second otherwise
    const sent = { ...p, anim };
    const key = `${p.x.toFixed(2)},${p.z.toFixed(2)},${p.yaw.toFixed(2)},${anim},${p.seat ?? ""},${p.pop ? 1 : 0}`;
    const due = key !== this.lastSentPose ? 1000 / SEND_HZ : 1000;
    if (now - this.lastSent >= due) {
      this.lastSent = now;
      this.lastSentPose = key;
      this.events.pose(sent);
    }

    // everyone else
    for (const [id, a] of this.others) {
      const s = a.parked ? a.buffer.last : a.buffer.sample(now);
      if (!s) continue;
      a.pose = s;
      let anim: Anim = s.anim;
      if (a.emote) {
        if (now > a.emote.until || s.anim === "walk" || s.anim === "run") a.emote = undefined;
        else anim = a.emote.anim;
      }
      const seat = s.seat ? this.room.seats.find((x) => x.id === s.seat) : undefined;
      const pos = a.char.root.position;
      // they sat down or got up: play the hop here too, if they were close by
      if (!a.parked && !a.hop) {
        if (seat && !a.was && a.seen && Math.hypot(seat.x - pos.x, seat.z - pos.z) < 2.5) a.hop = { kind: "jump_sit", t: 0, ...this.frontOf(seat) };
        else if (!seat && a.was) a.hop = { kind: "hop_off", t: 0, ...this.frontOf(a.was) };
      }
      a.was = seat;
      a.seen = true;
      const playing = !!this.table && this.table.state.players.includes(id);
      a.char.handsFree?.(playing || anim === "clap" || !!s.pop);
      a.char.snack?.(!!s.pop);
      // follow the sample with a little damping: corrections glide instead of
      // snapping, and a big jump (a seat, a new room) is taken at once
      const far = Math.hypot(s.x - pos.x, s.z - pos.z) > 2.5 || s.anim === "sit" || !!a.hop;
      const f = far ? 1 : 1 - Math.exp(-dt * 18);
      a.char.root.visible = a.parked || now - a.buffer.lastAt < STALE_MS * 4;
      const chair=this.okey3d?.chair(id) ?? this.racks.find(g=>g.hasPlayer(id))?.chair(id);
      if(chair){
        a.char.handsFree?.(true);
        this.show(a,dt,chair.x,chair.z,chair.yaw,"sit",this.events.level(id),chair);
        continue;
      }
      this.show(a, dt, pos.x + (s.x - pos.x) * f, pos.z + (s.z - pos.z) * f, far ? s.yaw : turnTo(a.char.root.rotation.y, s.yaw, f), anim, this.events.level(id), seat);
    }

    const t = this.table;
    if (t) {
      const shooter = t.shooter === this.selfId ? this.me : t.shooter ? this.others.get(t.shooter) : undefined;
      t.setLight(0.12 + 0.1 * (t.playing ? 1 : (this.room.brightness ?? 1)));
      t.update(now, shooter?.char.hand?.(this.hand));
    }

    for(const g of this.racks)g.melds.update();
    for(const g of this.boards)g.animateMove();

    // while we play there is only the table: no room, no people
    const playing = !!t?.playing;
    if (playing !== this.tableOnly) this.showOnlyTable(playing);

    // camera follows us
    const root = this.me.char.root.position;
    this.camFocus.lerp(new Vector3(root.x, root.y + 0.75, root.z), Math.min(1, dt * 6));
    // Clip surrounding walls and furniture between the seat and the camera.
    const near=this.okey3d?.playing?1.95:.1;
    const zoom=this.okey3d?.playing?Math.min(1,this.camera.aspect/.82):1;
    if(this.camera.near!==near||this.camera.zoom!==zoom){
      this.camera.near=near;
      this.camera.zoom=zoom;
      this.camera.updateProjectionMatrix();
    }
    if (this.chess3d?.playing || this.okey3d?.playing) {
      this.lookAtStation(dt);
    } else if (this.view === "first") {
      const eye = root.y + (this.me.char.eye ?? this.me.char.headTop - 0.14);
      const fx = -Math.sin(this.yaw);
      const fz = -Math.cos(this.yaw);
      this.camera.position.set(root.x + fx * 0.1, eye, root.z + fz * 0.1);
      const cp = Math.cos(this.fpPitch);
      this.camera.lookAt(
        this.camera.position.x + fx * cp,
        eye - Math.sin(this.fpPitch),
        this.camera.position.z + fz * cp,
      );
    } else {
      const cd = this.distance;
      this.camera.position.set(
        this.camFocus.x + Math.sin(this.yaw) * Math.cos(this.pitch) * cd,
        this.camFocus.y + Math.sin(this.pitch) * cd,
        this.camFocus.z + Math.cos(this.yaw) * Math.cos(this.pitch) * cd,
      );
      this.camera.lookAt(this.camFocus);
    }
    if (playing) this.lookAtTable(dt);
    this.cutaway();

    this.room.update(dt, this.time);
    if (this.marker.visible) this.marker.scale.setScalar(1 + Math.sin(this.time * 6) * 0.08);
    if (this.tvMode === "video") this.fitTvVideo();
    this.renderer.render(this.scene, this.camera);
    if(this.okey3d?.playing)this.okey3d.melds.project(this.camera);
    if (this.tvMode === "page") this.css.render(this.cssScene, this.camera);

    // name tags follow heads
    const w = this.host.clientWidth;
    const h = this.host.clientHeight;
    const v = new Vector3();
    const place = (a: Avatar, id: string) => {
      const label = this.labels.get(id);
      if (!label) return;
      v.set(a.char.root.position.x, a.char.root.position.y + a.char.headTop, a.char.root.position.z).project(this.camera);
      const visible = v.z < 1 && Math.abs(v.x) < 1.2 && Math.abs(v.y) < 1.2 && a.char.root.visible && !playing;
      label.style.opacity = visible ? "1" : "0";
      label.style.transform = `translate(-50%, -100%) translate(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * h}px)`;
      label.style.zIndex = String(Math.round((1 - v.z) * 10000));
      const talking = this.events.level(id) > 0.05;
      if (talking !== label.hasAttribute("data-talking")) label.toggleAttribute("data-talking", talking);
    };
    place(this.me, this.selfId);
    this.others.forEach(place);
    for (const [id, el] of this.labels) if (id !== this.selfId && !this.others.has(id)) el.style.opacity = "0";

    // distance volume, 5 times a second
    if (now - this.lastGains > 200) {
      this.lastGains = now;
      const g = new Map<string, number>();
      const st = this.room.stage;
      for (const [id, a] of this.others) {
        // whoever stands on the stage is heard everywhere
        const onStage = st && onTheStage(st, a.pose);
        g.set(id, onStage ? 1 : gainForDistance(Math.hypot(a.pose.x - p.x, a.pose.z - p.z)));
      }
      this.events.gains(g);
    }
  };

  private hand = new Vector3();

  /** Draw someone here, hopping between the floor and their seat if they are on the way */
  private show(a: Avatar, dt: number, x: number, z: number, yaw: number, anim: Anim, level: number, seat?: Seat) {
    const root = a.char.root;
    let clip: Clip = anim;
    let lift = 1;
    let seatY = seat?.y;
    if (a.hop) {
      const h = a.hop;
      h.t += dt;
      const { s, from, to } = HOPS[h.kind];
      const k = Math.min(1, Math.max(0, (h.t - from) / (to - from)));
      const e = k * k * (3 - 2 * k);
      const up = h.kind === "jump_sit" ? e : 1 - e;
      // a jump ends on the seat, a hop off where they stand now
      if (h.kind === "jump_sit") {
        x = h.x + (h.seat.x - h.x) * e;
        z = h.z + (h.seat.z - h.z) * e;
      } else {
        x = h.seat.x + (x - h.seat.x) * e;
        z = h.seat.z + (z - h.seat.z) * e;
        yaw = turnTo(h.seat.yaw, yaw, e);
      }
      clip = h.kind;
      lift = up;
      seatY = h.seat.y;
      if (h.t >= s || (h.kind === "jump_sit" && !seat)) a.hop = undefined;
    }
    root.position.set(x, this.easeY(root.position.y, x, z, dt), z);
    root.rotation.y = a.hop?.kind === "jump_sit" ? turnTo(root.rotation.y, yaw, dt * 14) : yaw;
    a.char.update(dt, clip, level, seatY, lift);
  }

  /** Floor height under a point (cinema steps, stages) */
  private floorY(x: number, z: number) {
    return this.room.heightAt?.(x, z) ?? 0;
  }

  /** Step up and down smoothly instead of popping */
  private easeY(y: number, x: number, z: number, dt: number) {
    const to = this.floorY(x, z);
    return Math.abs(to - y) < 0.002 ? to : y + (to - y) * Math.min(1, dt * 14);
  }

  /** Hide the walls (and ceiling) between the third-person camera and us */
  private cutaway() {
    const walls = this.room.walls;
    if (!walls?.length) return;
    const c = this.camera.position;
    for (const w of walls) {
      if (this.view === "first") {
        w.mesh.visible = true;
        continue;
      }
      const centre = (w.mesh.userData.centre ??= (() => {
        const m = w.mesh as Mesh;
        m.updateWorldMatrix(true, false);
        m.geometry.computeBoundingBox();
        return m.geometry.boundingBox!.getCenter(new Vector3()).applyMatrix4(m.matrixWorld);
      })()) as Vector3;
      if (w.kind === "ceil") w.mesh.visible = c.y < centre.y - 0.05 && !this.table?.playing;
      else {
        const [nx, , nz] = w.normal;
        // outside the wall's plane, or so close to it that it fills the view: hide it
        w.mesh.visible = c.x * nx + c.z * nz < centre.x * nx + centre.z * nz - 0.9;
      }
    }
  }

  dispose() {
    this.running = false;
    cancelAnimationFrame(this.frame);
    this.unbind();
    this.resize.disconnect();
    this.dropTable();
    this.me.char.dispose();
    this.others.forEach((a) => a.char.dispose());
    this.room.dispose();
    this.seatRings.forEach((r) => (r.material as MeshBasicMaterial).dispose());
    this.ringGeo.dispose();
    this.tvVideo?.tex.dispose();
    this.nap?.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.css.domElement.remove();
  }
}

const onTheStage = (st: NonNullable<RoomBuild["stage"]>, p: { x: number; z: number }) => (st.on ? st.on(p.x, p.z) : Math.hypot(p.x - st.x, p.z - st.z) < st.r);

let audio: AudioContext | undefined;
let lastClick = 0;
/** Soft clicks and knocks, made here so there's nothing to download */
function poolSound(h: Hit, distance: number) {
  const now = performance.now();
  if (now - lastClick < 18 || h.v < 0.06) return;
  lastClick = now;
  audio ??= new AudioContext();
  if (audio.state !== "running") void audio.resume().catch(() => void 0);
  const t = audio.currentTime;
  const o = audio.createOscillator();
  const g = audio.createGain();
  const [f0, f1, len, loud] = h.k === "ball" ? [2100, 900, 0.05, 0.16] : h.k === "rail" ? [240, 120, 0.09, 0.14] : [330, 90, 0.28, 0.22];
  o.type = h.k === "ball" ? "triangle" : "sine";
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + len);
  g.gain.setValueAtTime(loud * Math.min(1, 0.15 + h.v / 3) * Math.max(0.15, 1 - distance / 9), t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(audio.destination);
  o.start(t);
  o.stop(t + len + 0.02);
}

function turnTo(from: number, to: number, f: number) {
  const TURN = Math.PI * 2;
  const diff = ((((to - from) % TURN) + TURN + Math.PI) % TURN) - Math.PI;
  return from + diff * Math.min(1, f);
}
