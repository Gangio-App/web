import {
  ACESFilmicToneMapping,
  Clock,
  Mesh,
  MeshBasicMaterial,
  PCFSoftShadowMap,
  PerspectiveCamera,
  Plane,
  Raycaster,
  RingGeometry,
  Scene,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";

import { Character } from "./character";
import { outfitKey, starterOutfit } from "./outfit";
import { PositionBuffer, SEND_HZ, STALE_MS, gainForDistance } from "./positions";
import { type RoomBuild, buildRoom } from "./rooms";
import type { Anim, Outfit, Pose, RoomTheme, Seat } from "./types";

const WALK_SPEED = 2.6; // m/s
const RUN_SPEED = 4.6;
const BODY_R = 0.28; // collision radius
/** Emotes that end by themselves (dance keeps going until you move) */
const SHORT_EMOTES: Partial<Record<Anim, number>> = { wave: 2.4, clap: 2.6, cheer: 2.2 };

interface Avatar {
  char: Character;
  buffer: PositionBuffer;
  pose: Pose;
  /** Emote someone else is playing, until this time */
  emote?: { anim: Anim; until: number };
  /** In the call but not looking at the room: stands still on a spot */
  parked?: boolean;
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
}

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
  private target?: { x: number; z: number; seat?: Seat };
  private marker: Mesh;
  private raycaster = new Raycaster();
  private floorPlane = new Plane(new Vector3(0, 1, 0), 0);
  private frame = 0;
  private running = true;
  private lastSent = 0;
  private lastSentPose = "";
  private lastGains = 0;
  private localEmote?: { anim: Anim; until: number };
  private resize: ResizeObserver;
  private time = 0;

  // camera orbit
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
    this.renderer = new WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFSoftShadowMap;
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    const canvas = this.renderer.domElement;
    canvas.style.display = "block";
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.outline = "none";
    canvas.tabIndex = 0;
    host.prepend(canvas);

    this.marker = new Mesh(new RingGeometry(0.22, 0.32, 32), new MeshBasicMaterial({ color: "#b9a7ff", transparent: true, opacity: 0.9 }));
    this.marker.rotation.x = -Math.PI / 2;
    this.marker.visible = false;

    this.me = { char: new Character(outfit), buffer: new PositionBuffer(), pose: { x: 0, z: 0, yaw: Math.PI, anim: "idle" } };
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
      this.scene.remove(this.room.group);
      this.room.dispose();
    }
    this.room = buildRoom(theme);
    this.scene.background = this.room.background;
    this.scene.fog = this.room.fog ?? null;
    this.scene.add(this.room.group, this.marker, this.me.char.root);
    for (const a of this.others.values()) this.scene.add(a.char.root);
    // a free spot near the door
    const { x, z } = this.room.spawn;
    const spread = () => (Math.random() - 0.5) * 2;
    Object.assign(this.me.pose, { x: x + spread(), z: z + spread(), anim: "idle", seat: undefined });
    this.collide(this.me.pose);
    this.target = undefined;
    this.camFocus.set(this.me.pose.x, 1, this.me.pose.z);
    this.lastSentPose = "";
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
  receive(id: string, pose: Pose, outfit?: Outfit) {
    let a = this.others.get(id);
    if (!a) {
      a = { char: new Character(outfit ?? starterOutfit(id)), buffer: new PositionBuffer(), pose };
      a.char.root.position.set(pose.x, 0, pose.z);
      this.others.set(id, a);
      this.scene.add(a.char.root);
    } else if (outfit && outfitKey(outfit) !== outfitKey(a.char.outfit)) a.char.setOutfit(outfit);
    a.parked = false;
    a.buffer.push(pose, performance.now());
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
    const a = this.others.get(id);
    if (!a) return;
    a.char.dispose();
    this.others.delete(id);
  }

  has(id: string) {
    return this.others.has(id);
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
    if (this.me.pose.anim === "sit" && anim !== "wave" && anim !== "clap") this.standUp();
    this.target = undefined;
    this.localEmote = { anim, until: performance.now() + (SHORT_EMOTES[anim] ?? 600) * 1000 };
    this.sendNow();
  }

  /** Sit on the nearest free seat, or stand up */
  toggleSit() {
    if (this.me.pose.anim === "sit") return this.standUp();
    const seat = this.nearestSeat(this.me.pose.x, this.me.pose.z, 6);
    if (seat) this.target = { x: seat.x, z: seat.z, seat };
  }

  currentPose() {
    return this.me.pose;
  }

  // ---------- internals ----------

  private standUp() {
    const s = this.room.seats.find((x) => x.id === this.me.pose.seat);
    this.me.pose.anim = "idle";
    this.me.pose.seat = undefined;
    if (s) {
      this.me.pose.x = s.x + Math.sin(s.yaw) * 0.7;
      this.me.pose.z = s.z + Math.cos(s.yaw) * 0.7;
    }
    this.collide(this.me.pose);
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
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private typing(e: KeyboardEvent) {
    const t = e.target as HTMLElement | null;
    return !!t && (t.isContentEditable || t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT");
  }

  private bindInput(canvas: HTMLCanvasElement) {
    const down = (e: KeyboardEvent) => {
      if (this.typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (!this.host.isConnected) return;
      const k = e.key.toLowerCase();
      if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright", "shift"].includes(k)) {
        // only steal arrows when the room has focus, so chat keeps working
        if (k.startsWith("arrow") && document.activeElement !== canvas) return;
        this.keys.add(k);
        if (k !== "shift") e.preventDefault();
      }
      if (document.activeElement !== canvas) return;
      if (k === "e") this.toggleSit();
      if (k === "q") this.yaw += 0.35;
      if (k === "r") this.yaw -= 0.35;
      const emote = ({ "1": "wave", "2": "clap", "3": "cheer", "4": "dance" } as Record<string, Anim>)[k];
      if (emote) this.playEmote(emote);
    };
    const up = (e: KeyboardEvent) => this.keys.delete(e.key.toLowerCase());
    const blur = () => this.keys.clear();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);

    const pointerDown = (e: PointerEvent) => {
      canvas.focus();
      this.drag = { x: e.clientX, y: e.clientY, moved: false, button: e.button };
      canvas.setPointerCapture(e.pointerId);
    };
    const pointerMove = (e: PointerEvent) => {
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
      if (!d || d.moved || d.button !== 0) return;
      this.click(e);
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      this.distance = Math.min(18, Math.max(3.5, this.distance * (1 + Math.sign(e.deltaY) * 0.1)));
    };
    canvas.addEventListener("pointerdown", pointerDown);
    canvas.addEventListener("pointermove", pointerMove);
    canvas.addEventListener("pointerup", pointerUp);
    canvas.addEventListener("wheel", wheel, { passive: false });
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());

    this.unbind = () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }
  private unbind = () => {};

  private click(e: PointerEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);

    // a character?
    let hit: { id: string; d: number } | undefined;
    for (const [id, a] of this.others) {
      const head = new Vector3(a.char.root.position.x, 0.8, a.char.root.position.z);
      const d = this.raycaster.ray.distanceToPoint(head);
      if (d < 0.55 && (!hit || d < hit.d)) hit = { id, d };
    }
    if (hit) return this.events.pick?.(hit.id);

    const p = new Vector3();
    if (!this.raycaster.ray.intersectPlane(this.floorPlane, p)) return;
    // clicked near a seat: go sit there
    const seat = this.nearestSeat(p.x, p.z, 0.7);
    if (this.me.pose.anim === "sit") this.standUp();
    this.localEmote = undefined;
    const t = seat ? { x: seat.x, z: seat.z, seat } : { x: p.x, z: p.z };
    if (!seat) this.collide(t);
    this.target = t;
    this.marker.position.set(t.x, 0.02, t.z);
    this.marker.visible = true;
  }

  private sendNow() {
    this.lastSent = 0;
    this.lastSentPose = "";
  }

  private moveLocal(dt: number) {
    const p = this.me.pose;
    const k = this.keys;
    let mx = (k.has("d") || k.has("arrowright") ? 1 : 0) - (k.has("a") || k.has("arrowleft") ? 1 : 0);
    let mz = (k.has("s") || k.has("arrowdown") ? 1 : 0) - (k.has("w") || k.has("arrowup") ? 1 : 0);
    const run = k.has("shift");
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
      p.yaw = turnTo(p.yaw, Math.atan2(wx, wz), dt * 12);
      p.anim = run ? "run" : "walk";
      this.collide(p);
      return;
    }
    if (this.target && p.anim !== "sit") {
      const dx = this.target.x - p.x;
      const dz = this.target.z - p.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.08 || (this.target.seat && d < 0.3)) {
        const seat = this.target.seat;
        this.target = undefined;
        this.marker.visible = false;
        if (seat && !this.taken(seat)) {
          Object.assign(p, { x: seat.x, z: seat.z, yaw: seat.yaw, anim: "sit", seat: seat.id });
          this.sendNow();
          return;
        }
        p.anim = "idle";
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
      if (Math.hypot(p.x - before.x, p.z - before.z) < step * 0.15) {
        this.target = undefined;
        this.marker.visible = false;
        p.anim = "idle";
      }
      return;
    }
    if (p.anim === "walk" || p.anim === "run") p.anim = "idle";
  }

  private loop = () => {
    if (!this.running) return;
    this.frame = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, this.clock.getDelta());
    this.time += dt;
    const now = performance.now();

    this.moveLocal(dt);
    const p = this.me.pose;
    let anim: Anim = p.anim;
    if (this.localEmote) {
      if (now > this.localEmote.until || p.anim === "walk" || p.anim === "run") this.localEmote = undefined;
      else anim = this.localEmote.anim;
    }
    const mySeat = p.seat ? this.room.seats.find((s) => s.id === p.seat) : undefined;
    this.me.char.root.position.set(p.x, 0, p.z);
    this.me.char.root.rotation.y = p.yaw;
    this.me.char.update(dt, anim, this.events.level(this.selfId), mySeat?.y);

    // send our pose: 10/s while it changes, once a second otherwise
    const sent = { ...p, anim };
    const key = `${p.x.toFixed(2)},${p.z.toFixed(2)},${p.yaw.toFixed(2)},${anim},${p.seat ?? ""}`;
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
      a.char.root.position.set(s.x, 0, s.z);
      a.char.root.rotation.y = s.yaw;
      a.char.root.visible = a.parked || now - a.buffer.lastAt < STALE_MS * 4;
      a.char.update(dt, anim, this.events.level(id), seat?.y);
    }

    // camera follows us
    this.camFocus.lerp(new Vector3(p.x, 0.9, p.z), Math.min(1, dt * 6));
    const cd = this.distance;
    this.camera.position.set(
      this.camFocus.x + Math.sin(this.yaw) * Math.cos(this.pitch) * cd,
      this.camFocus.y + Math.sin(this.pitch) * cd,
      this.camFocus.z + Math.cos(this.yaw) * Math.cos(this.pitch) * cd,
    );
    this.camera.lookAt(this.camFocus);

    this.room.update(dt, this.time);
    if (this.marker.visible) this.marker.scale.setScalar(1 + Math.sin(this.time * 6) * 0.08);
    this.renderer.render(this.scene, this.camera);

    // name tags follow heads
    const w = this.host.clientWidth;
    const h = this.host.clientHeight;
    const v = new Vector3();
    const place = (a: Avatar, id: string) => {
      const label = this.labels.get(id);
      if (!label) return;
      v.set(a.char.root.position.x, a.char.headTop, a.char.root.position.z).project(this.camera);
      const visible = v.z < 1 && Math.abs(v.x) < 1.2 && Math.abs(v.y) < 1.2 && a.char.root.visible;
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
      for (const [id, a] of this.others) g.set(id, gainForDistance(Math.hypot(a.pose.x - p.x, a.pose.z - p.z)));
      this.events.gains(g);
    }
  };

  dispose() {
    this.running = false;
    cancelAnimationFrame(this.frame);
    this.unbind();
    this.resize.disconnect();
    this.me.char.dispose();
    this.others.forEach((a) => a.char.dispose());
    this.room.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}

function turnTo(from: number, to: number, f: number) {
  const TURN = Math.PI * 2;
  const diff = ((((to - from) % TURN) + TURN + Math.PI) % TURN) - Math.PI;
  return from + diff * Math.min(1, f);
}
