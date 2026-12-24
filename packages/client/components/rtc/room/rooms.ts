import {
  AmbientLight,
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  Float32BufferAttribute,
  Fog,
  Group,
  HemisphereLight,
  InstancedMesh,
  Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PlaneGeometry,
  PointLight,
  Points,
  PointsMaterial,
  RepeatWrapping,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  Vector3,
  AdditiveBlending,
  DoubleSide,
  type Texture,
} from "three";

import { toon } from "./character";
import { cinemaRoom } from "./cinema";
import { clubRoom } from "./club";
import { gameRoom } from "./gameroom";
import type { LightId } from "./lights";
import type { Bounds, Obstacle, RoomTheme, Seat } from "./types";

/** Everything the engine needs from a room */
export interface RoomBuild {
  group: Group;
  bounds: Bounds;
  obstacles: Obstacle[];
  seats: Seat[];
  spawn: { x: number; z: number };
  background: Color;
  fog?: Fog;
  /** Where the TV sits, for screen shares (optional) */
  screen?: { x: number; y: number; z: number; w: number; h: number; yaw: number };
  /** Write the room's name on its sign (rooms without one ignore it) */
  setSign?(text: string): void;
  /** Where the sign hangs (GLB rooms) */
  sign?: { x: number; y: number; z: number; w: number; h: number; yaw: number };
  /** Stand inside and everyone in the room hears you at full volume */
  stage?: { x: number; z: number; r: number; on?(x: number, z: number): boolean };
  /** Walls and ceiling the third-person camera may look through */
  walls?: { mesh: Object3D; kind: "wall" | "ceil"; normal: [number, number, number] }[];
  /** Floor height here (stepped cinema rows, stages); 0 when missing */
  heightAt?(x: number, z: number): number;
  /** Lights people can switch, where they hang and how close a click must be */
  switches?: { id: LightId; x: number; y: number; z: number; r: number }[];
  /** What the lights menu offers here, if it isn't the clubhouse */
  lights?: LightId[];
  /** Heights of the floors, for clicks on them */
  levels?: number[];
  /** Where the camera starts */
  look?: { yaw: number; pitch: number; distance: number };
  /** What the screen shows with nothing on */
  idle?: Texture;
  /** Tell the room what its screen is showing */
  setScreen?(mode: "off" | "video" | "page", tex?: Texture): void;
  /** A bucket of popcorn to take, and where to stand for it */
  popcorn?: { x: number; y: number; z: number; at: { x: number; z: number } };
  /** Portal door between rooms (e.g. Lounge <-> Game Room) */
  door?: { x: number; z: number; to: "gameroom" | "lounge" };
  /** Interactive game tables in the Game Room */
  stations?: {
    chess?: { x: number; z: number; r: number };
    okey?: { x: number; z: number; r: number };
    pingpong?: { x: number; z: number; r: number };
  };
  /** Update the 3D ping-pong table animation */
  setPingPong?(active: boolean, bx: number, by: number, bz: number, pxN: number, pxS: number): void;
  /** Turn these off and everything else on */
  setLights?(off: LightId[]): void;
  /** How bright the room is right now, 0 to 1 */
  brightness?: number;
  /** The middle of the 8-ball table's cloth */
  pool?: { x: number; y: number; z: number };
  /** Leave out everything but the table; the engine hides what isn't part of the room */
  showTable?(on: boolean): void;
  /** GLB rooms load in the background; seats, screen and sign fill in then */
  ready?: Promise<void>;
  /** Ambient animation: fire, lights, fireflies */
  update(dt: number, t: number): void;
  dispose(): void;
}

export { ROOM_THEMES } from "./themes";

export function buildRoom(theme: RoomTheme): RoomBuild {
  switch (theme) {
    case "rooftop":
      return rooftop();
    case "campfire":
      return campfire();
    case "cinema":
      return cinemaRoom();
    case "gameroom":
      return gameRoom();
    case "lounge":
      return clubRoom();
    default:
      return lounge();
  }
}

/** The hand-built lounge, if a modelled room can't load */
export const fallbackRoom = () => lounge();

// ---------- helpers ----------

class Kit {
  readonly group = new Group();
  readonly obstacles: Obstacle[] = [];
  readonly seats: Seat[] = [];
  private mats = new Map<string, Material>();
  private disposables: { dispose(): void }[] = [];

  mat(color: string, extra?: Parameters<typeof toon>[1]) {
    const key = color + JSON.stringify(extra ?? {});
    let m = this.mats.get(key);
    if (!m) {
      m = toon(color, extra);
      this.mats.set(key, m);
    }
    return m;
  }

  track<T extends { dispose(): void }>(x: T) {
    this.disposables.push(x);
    return x;
  }

  box(color: string, w: number, h: number, d: number, x: number, y: number, z: number, parent: Object3D = this.group, extra?: Parameters<typeof toon>[1]) {
    const m = new Mesh(this.track(new BoxGeometry(w, h, d)), this.mat(color, extra));
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  cyl(color: string, rTop: number, rBottom: number, h: number, x: number, y: number, z: number, parent: Object3D = this.group, seg = 20, extra?: Parameters<typeof toon>[1]) {
    const m = new Mesh(this.track(new CylinderGeometry(rTop, rBottom, h, seg)), this.mat(color, extra));
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  ball(color: string, r: number, x: number, y: number, z: number, parent: Object3D = this.group, extra?: Parameters<typeof toon>[1]) {
    const m = new Mesh(this.track(new SphereGeometry(r, 18, 14)), this.mat(color, extra));
    m.position.set(x, y, z);
    m.castShadow = true;
    parent.add(m);
    return m;
  }

  block(x: number, z: number, r: number) {
    this.obstacles.push({ x, z, r });
  }

  seat(id: string, x: number, z: number, yaw: number, y = 0.45) {
    this.seats.push({ id, x, z, yaw, y });
  }

  floor(color: string, w: number, d: number, texture?: CanvasTexture) {
    const geo = this.track(new PlaneGeometry(w, d));
    const m = new Mesh(geo, texture ? this.track(toonWithMap(color, texture)) : this.mat(color));
    m.rotation.x = -Math.PI / 2;
    m.receiveShadow = true;
    this.group.add(m);
    return m;
  }

  dispose() {
    this.disposables.forEach((d) => d.dispose());
    this.mats.forEach((m) => m.dispose());
  }
}

function toonWithMap(color: string, map: CanvasTexture) {
  const m = toon(color);
  m.map = map;
  return m;
}

/** A soft round dot; bare points are drawn as squares */
const spark = () =>
  canvasTexture(32, 32, (c) => {
    const g = c.createRadialGradient(16, 16, 1, 16, 16, 16);
    g.addColorStop(0, "#fff");
    g.addColorStop(0.35, "rgba(255,255,255,.7)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, 32, 32);
  });

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat = 1) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!);
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  tex.wrapS = tex.wrapT = RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  return tex;
}

function sun(group: Group, color: string, intensity: number, x: number, y: number, z: number, size = 12) {
  const light = new DirectionalLight(color, intensity);
  light.position.set(x, y, z);
  light.castShadow = true;
  light.shadow.mapSize.set(1024, 1024);
  light.shadow.camera.left = -size;
  light.shadow.camera.right = size;
  light.shadow.camera.top = size;
  light.shadow.camera.bottom = -size;
  light.shadow.bias = -0.0005;
  light.shadow.radius = 3;
  group.add(light);
  return light;
}

function stars(kit: Kit, count: number, radius: number, minY: number) {
  const pos: number[] = [];
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const e = minY + Math.random() * (Math.PI / 2 - minY);
    pos.push(Math.cos(a) * Math.cos(e) * radius, Math.sin(e) * radius, Math.sin(a) * Math.cos(e) * radius);
  }
  const geo = kit.track(new BufferGeometry());
  geo.setAttribute("position", new Float32BufferAttribute(pos, 3));
  const p = new Points(geo, kit.track(new PointsMaterial({ color: "#ffffff", size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0.85 })));
  kit.group.add(p);
  return p;
}

/** A plant in a pot */
function plant(kit: Kit, x: number, z: number, s = 1) {
  kit.cyl("#c2683f", 0.22 * s, 0.17 * s, 0.4 * s, x, 0.2 * s, z);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const leaf = kit.ball("#2f9e5b", 0.2 * s, x + Math.cos(a) * 0.14 * s, 0.58 * s + (i % 2) * 0.1 * s, z + Math.sin(a) * 0.14 * s);
    leaf.scale.set(1, 1.5, 0.7);
  }
  kit.ball("#37b56a", 0.22 * s, x, 0.82 * s, z);
  kit.block(x, z, 0.3 * s);
}

// ---------- the Gang Lounge ----------

function lounge(): RoomBuild {
  const kit = new Kit();
  const W = 14;
  const D = 12;
  const g = kit.group;

  // floor: warm planks
  const planks = kit.track(
    canvasTexture(256, 256, (c) => {
      for (let i = 0; i < 8; i++) {
        c.fillStyle = i % 2 ? "#b98257" : "#c48d60";
        c.fillRect(0, i * 32, 256, 32);
        c.fillStyle = "rgba(0,0,0,0.12)";
        c.fillRect(0, i * 32, 256, 2);
        c.fillRect(((i * 97) % 256) | 0, i * 32, 2, 32);
      }
    }, 4),
  );
  kit.floor("#ffffff", W, D, planks);

  // rug
  const rug = new Mesh(kit.track(new CircleGeometry(2.4, 48)), kit.mat("#5b46c9"));
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(-2.2, 0.012, 0.8);
  rug.receiveShadow = true;
  g.add(rug);
  const rugInner = new Mesh(kit.track(new CircleGeometry(2.0, 48)), kit.mat("#7c5cff"));
  rugInner.rotation.x = -Math.PI / 2;
  rugInner.position.set(-2.2, 0.014, 0.8);
  g.add(rugInner);

  // walls: back and left (the front and right stay open, like a dollhouse)
  kit.box("#2b2540", W, 3.4, 0.2, 0, 1.7, -D / 2);
  kit.box("#332c4d", 0.2, 3.4, D, -W / 2, 1.7, 0);
  kit.box("#1d1930", W, 0.12, 0.25, 0, 0.06, -D / 2 + 0.1); // skirting
  kit.box("#1d1930", 0.25, 0.12, D, -W / 2 + 0.1, 0.06, 0);

  // big window onto the night city
  const city = kit.track(
    canvasTexture(512, 256, (c) => {
      const sky = c.createLinearGradient(0, 0, 0, 256);
      sky.addColorStop(0, "#0d0b2a");
      sky.addColorStop(1, "#47307a");
      c.fillStyle = sky;
      c.fillRect(0, 0, 512, 256);
      for (let i = 0; i < 26; i++) {
        const w = 14 + ((i * 37) % 30);
        const h = 60 + ((i * 53) % 150);
        const x = (i * 21) % 512;
        c.fillStyle = i % 3 ? "#1a1638" : "#231d47";
        c.fillRect(x, 256 - h, w, h);
        c.fillStyle = "#ffd77a";
        for (let y = 256 - h + 6; y < 250; y += 10) for (let xx = x + 3; xx < x + w - 3; xx += 7) if ((xx * y) % 5 === 0) c.fillRect(xx, y, 3, 4);
      }
    }),
  );
  const win = new Mesh(kit.track(new PlaneGeometry(5.2, 2.1)), kit.track(new MeshBasicMaterial({ map: city })));
  win.position.set(1.2, 1.85, -D / 2 + 0.12);
  g.add(win);
  kit.box("#14111f", 5.4, 0.12, 0.16, 1.2, 0.76, -D / 2 + 0.16);
  kit.box("#14111f", 5.4, 0.12, 0.16, 1.2, 2.94, -D / 2 + 0.16);
  for (const x of [-1.45, 1.2, 3.85]) kit.box("#14111f", 0.1, 2.2, 0.16, x, 1.85, -D / 2 + 0.16);

  // neon sign with the channel name
  const neonCanvas = document.createElement("canvas");
  neonCanvas.width = 1024;
  neonCanvas.height = 192;
  const neon = kit.track(new CanvasTexture(neonCanvas));
  neon.colorSpace = SRGBColorSpace;
  const drawSign = (text: string) => {
    const c = neonCanvas.getContext("2d")!;
    c.clearRect(0, 0, 1024, 192);
    c.textAlign = "center";
    c.textBaseline = "middle";
    let size = 120;
    c.font = `bold ${size}px system-ui, sans-serif`;
    while (size > 40 && c.measureText(text).width > 960) {
      size -= 6;
      c.font = `bold ${size}px system-ui, sans-serif`;
    }
    c.shadowColor = "#b9a7ff";
    c.shadowBlur = 26;
    c.fillStyle = "#e9e3ff";
    c.fillText(text, 512, 100);
    neon.needsUpdate = true;
  };
  drawSign("gangio");
  const sign = new Mesh(kit.track(new PlaneGeometry(3.2, 0.6)), kit.track(new MeshBasicMaterial({ map: neon, transparent: true })));
  sign.rotation.y = Math.PI / 2;
  sign.position.set(-W / 2 + 0.12, 2.45, -1.6);
  g.add(sign);
  const neonGlow = new PointLight("#9b7dff", 6, 5, 2);
  neonGlow.position.set(-W / 2 + 0.8, 2.4, -1.6);
  g.add(neonGlow);

  // L-shaped sofa around a coffee table, on the rug
  const sofa = (x: number, z: number, yaw: number, len: number, id: string, seats: number) => {
    const s = new Group();
    s.position.set(x, 0, z);
    s.rotation.y = yaw;
    kit.box("#4338ca", len, 0.42, 0.9, 0, 0.21, 0, s);
    kit.box("#4f46e5", len, 0.7, 0.25, 0, 0.6, -0.36, s);
    kit.box("#3730a3", 0.22, 0.6, 0.9, len / 2 - 0.11, 0.45, 0, s);
    kit.box("#3730a3", 0.22, 0.6, 0.9, -len / 2 + 0.11, 0.45, 0, s);
    for (let i = 0; i < seats; i++) {
      const lx = -len / 2 + 0.22 + ((len - 0.44) / seats) * (i + 0.5);
      kit.box("#6366f1", (len - 0.5) / seats - 0.04, 0.14, 0.7, lx, 0.48, 0.05, s);
      const wp = new Vector3(lx, 0, 0.15).applyAxisAngle(new Vector3(0, 1, 0), yaw).add(new Vector3(x, 0, z));
      kit.seat(`${id}${i}`, wp.x, wp.z, yaw, 0.55);
    }
    g.add(s);
    // block the sofa's footprint with a few circles along it
    for (let i = 0; i <= 3; i++) {
      const lx = -len / 2 + (len / 3) * i;
      const wp = new Vector3(lx, 0, -0.2).applyAxisAngle(new Vector3(0, 1, 0), yaw).add(new Vector3(x, 0, z));
      kit.block(wp.x, wp.z, 0.42);
    }
  };
  sofa(-2.2, -1.6, 0, 3.2, "sofa-a-", 3);
  sofa(-4.6, 0.9, Math.PI / 2, 2.6, "sofa-b-", 2);
  // armchair opposite
  sofa(-1.2, 3.2, Math.PI, 1.1, "chair-", 1);

  // coffee table
  kit.box("#7a4a2c", 1.5, 0.08, 0.8, -2.2, 0.42, 0.7);
  for (const [dx, dz] of [
    [0.65, 0.32],
    [-0.65, 0.32],
    [0.65, -0.32],
    [-0.65, -0.32],
  ])
    kit.box("#5a341e", 0.07, 0.4, 0.07, -2.2 + dx, 0.2, 0.7 + dz);
  kit.cyl("#f4f4f5", 0.08, 0.06, 0.12, -2.5, 0.52, 0.6); // mug
  kit.box("#e5484d", 0.3, 0.04, 0.22, -1.9, 0.48, 0.8); // book
  kit.block(-2.2, 0.7, 0.85);

  // bar counter with stools
  kit.box("#2a1f3d", 4.2, 1.05, 0.7, 3.2, 0.525, -3.4);
  kit.box("#7c5cff", 4.3, 0.06, 0.8, 3.2, 1.08, -3.4, g, { emissive: "#3b2a99", emissiveIntensity: 0.25 } as never);
  kit.box("#3d2f57", 4.2, 1.8, 0.3, 3.2, 1.9, -D / 2 + 0.35);
  for (let i = 0; i < 6; i++) kit.cyl(["#36c48f", "#f59e0b", "#e5484d", "#3fa7f5"][i % 4], 0.06, 0.06, 0.3, 1.6 + i * 0.6, 2.05, -D / 2 + 0.4);
  for (let i = 0; i < 4; i++) {
    const x = 1.8 + i * 0.95;
    kit.cyl("#1f1b2e", 0.05, 0.05, 0.7, x, 0.35, -2.55);
    kit.cyl("#f59e0b", 0.24, 0.24, 0.08, x, 0.72, -2.55);
    kit.seat(`stool-${i}`, x, -2.55, Math.PI, 0.78);
  }
  for (let i = 0; i <= 4; i++) kit.block(1.2 + i, -3.4, 0.5);

  // TV wall for screen shares
  kit.box("#0b0a12", 3.4, 2.0, 0.12, -W / 2 + 0.14, 1.7, 3.0).rotation.y = Math.PI / 2;
  kit.box("#1e1a2e", 2.2, 0.5, 0.5, -W / 2 + 0.45, 0.25, 3.0).rotation.y = Math.PI / 2;
  kit.block(-W / 2 + 0.45, 3.0, 0.6);

  // arcade cabinet
  const arcade = new Group();
  arcade.position.set(5.6, 0, 1.0);
  arcade.rotation.y = -Math.PI / 2;
  kit.box("#7c5cff", 0.8, 1.8, 0.7, 0, 0.9, 0, arcade);
  const scr = kit.box("#3fa7f5", 0.6, 0.45, 0.02, 0, 1.3, 0.36, arcade, { emissive: "#3fa7f5", emissiveIntensity: 0.8 } as never);
  scr.castShadow = false;
  kit.box("#27272a", 0.7, 0.08, 0.3, 0, 0.95, 0.38, arcade);
  kit.ball("#e5484d", 0.04, -0.15, 1.0, 0.45, arcade);
  kit.ball("#10b981", 0.04, 0.1, 1.0, 0.45, arcade);
  g.add(arcade);
  kit.block(5.6, 1.0, 0.55);

  // bookshelf and plants
  const shelf = new Group();
  shelf.position.set(-W / 2 + 0.3, 0, -4.2);
  shelf.rotation.y = Math.PI / 2;
  kit.box("#5a341e", 1.6, 2.2, 0.4, 0, 1.1, 0, shelf);
  for (let r = 0; r < 4; r++) {
    kit.box("#3e2414", 1.5, 0.04, 0.36, 0, 0.3 + r * 0.5, 0.02, shelf);
    for (let b = 0; b < 6; b++) kit.box(["#e5484d", "#3fa7f5", "#f59e0b", "#10b981", "#ec4899", "#7c5cff"][(b + r) % 6], 0.14, 0.32, 0.26, -0.6 + b * 0.22 + (r % 2) * 0.04, 0.48 + r * 0.5, 0.04, shelf);
  }
  g.add(shelf);
  kit.block(-W / 2 + 0.3, -4.2, 0.9);
  plant(kit, 6.2, -5.2, 1.1);
  plant(kit, -6.2, 5.2, 1);
  plant(kit, 0.2, -5.3, 0.9);

  // floor lamp
  kit.cyl("#1f1b2e", 0.03, 0.03, 1.6, -5.6, 0.8, -1.9);
  const shade = kit.cyl("#ffe7b0", 0.18, 0.3, 0.32, -5.6, 1.7, -1.9, g, 20, { emissive: "#ffcf80", emissiveIntensity: 0.7 } as never);
  shade.castShadow = false;
  const lampLight = new PointLight("#ffcf80", 5, 6, 2);
  lampLight.position.set(-5.6, 1.6, -1.9);
  g.add(lampLight);
  kit.block(-5.6, -1.9, 0.3);

  // light
  g.add(new HemisphereLight("#cbbcff", "#3a2b1f", 1.2));
  g.add(new AmbientLight("#6b5fa0", 0.35));
  sun(g, "#fff1dd", 1.6, 6, 10, 6);
  const barGlow = new PointLight("#7c5cff", 4, 6, 2);
  barGlow.position.set(3.2, 1.6, -2.6);
  g.add(barGlow);

  return {
    group: g,
    bounds: { minX: -W / 2 + 0.4, maxX: W / 2 - 0.3, minZ: -D / 2 + 0.4, maxZ: D / 2 - 0.3 },
    obstacles: kit.obstacles,
    seats: kit.seats,
    spawn: { x: 1.5, z: 2.5 },
    background: new Color("#17131f"),
    screen: { x: -W / 2 + 0.22, y: 1.7, z: 3.0, w: 3.2, h: 1.8, yaw: Math.PI / 2 },
    setSign: drawSign,
    update(_dt, t) {
      neonGlow.intensity = 6 + Math.sin(t * 3) * 0.6 + (Math.random() < 0.01 ? -4 : 0);
      (scr.material as never as { emissiveIntensity: number }).emissiveIntensity = 0.6 + Math.sin(t * 5) * 0.2;
    },
    dispose: () => kit.dispose(),
  };
}

// ---------- the Rooftop ----------

function rooftop(): RoomBuild {
  const kit = new Kit();
  const g = kit.group;
  const W = 16;
  const D = 13;

  const tiles = kit.track(
    canvasTexture(128, 128, (c) => {
      c.fillStyle = "#4b4a5a";
      c.fillRect(0, 0, 128, 128);
      c.fillStyle = "#565566";
      c.fillRect(2, 2, 60, 60);
      c.fillRect(66, 66, 60, 60);
      c.fillStyle = "#43424f";
      c.fillRect(66, 2, 60, 60);
      c.fillRect(2, 66, 60, 60);
    }, 6),
  );
  kit.floor("#ffffff", W, D, tiles);

  // parapet and railing
  for (const [x, z, w, d] of [
    [0, -D / 2, W, 0.3],
    [0, D / 2, W, 0.3],
    [-W / 2, 0, 0.3, D],
    [W / 2, 0, 0.3, D],
  ] as const) {
    kit.box("#3a3946", w, 0.5, d, x, 0.25, z);
    kit.box("#9ca3af", w, 0.05, d * 0.3 + 0.02, x, 1.05, z);
  }
  for (let i = -7; i <= 7; i++) {
    kit.box("#9ca3af", 0.04, 0.55, 0.04, i, 0.78, -D / 2);
    kit.box("#9ca3af", 0.04, 0.55, 0.04, i, 0.78, D / 2);
  }

  // skyline all around (instanced, lit windows)
  const towerGeo = kit.track(new BoxGeometry(1, 1, 1));
  const towers = new InstancedMesh(towerGeo, kit.mat("#1b1934"), 80);
  const windowsGeo = kit.track(new PlaneGeometry(1, 1));
  const lit = kit.track(
    canvasTexture(64, 128, (c) => {
      c.fillStyle = "#1b1934";
      c.fillRect(0, 0, 64, 128);
      for (let y = 4; y < 128; y += 9) for (let x = 4; x < 64; x += 9) if (Math.random() < 0.45) {
        c.fillStyle = Math.random() < 0.8 ? "#ffd77a" : "#9bd1ff";
        c.fillRect(x, y, 5, 5);
      }
    }),
  );
  const facades = new InstancedMesh(windowsGeo, kit.track(new MeshBasicMaterial({ map: lit })), 80);
  const m = new Matrix4();
  const dummy = new Object3D();
  let n = 0;
  for (let i = 0; i < 80; i++) {
    const a = (i / 80) * Math.PI * 2 + Math.random() * 0.05;
    const r = 26 + Math.random() * 22;
    const h = 6 + Math.random() * 22;
    const w = 2.5 + Math.random() * 3;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    dummy.position.set(x, h / 2 - 8, z);
    dummy.rotation.set(0, -a + Math.PI / 2, 0);
    dummy.scale.set(w, h, w);
    dummy.updateMatrix();
    towers.setMatrixAt(n, dummy.matrix);
    // facade facing the roof
    dummy.position.set(x - Math.cos(a) * (w / 2 + 0.01), h / 2 - 8, z - Math.sin(a) * (w / 2 + 0.01));
    dummy.lookAt(0, h / 2 - 8, 0);
    dummy.scale.set(w * 0.92, h * 0.95, 1);
    dummy.updateMatrix();
    facades.setMatrixAt(n, dummy.matrix);
    n++;
  }
  void m;
  g.add(towers, facades);

  // string lights
  const bulbs: Mesh[] = [];
  const bulbMat = kit.mat("#ffe7a3", { emissive: "#ffcf66", emissiveIntensity: 1 });
  const bulbGeo = kit.track(new SphereGeometry(0.06, 10, 8));
  const line = (ax: number, az: number, bx: number, bz: number) => {
    for (let i = 0; i <= 14; i++) {
      const f = i / 14;
      const b = new Mesh(bulbGeo, bulbMat);
      b.position.set(ax + (bx - ax) * f, 3.2 - Math.sin(f * Math.PI) * 0.6, az + (bz - az) * f);
      g.add(b);
      bulbs.push(b);
    }
  };
  for (const [ax, az, bx, bz] of [
    [-7, -5, 7, -5],
    [-7, 0, 7, 0],
    [-7, 5, 7, 5],
  ] as const) {
    line(ax, az, bx, bz);
    kit.cyl("#2a2936", 0.05, 0.05, 3.2, ax, 1.6, az);
    kit.cyl("#2a2936", 0.05, 0.05, 3.2, bx, 1.6, bz);
  }

  // water tower
  const tower = new Group();
  tower.position.set(5.6, 0, -4.2);
  for (const [dx, dz] of [
    [0.6, 0.6],
    [-0.6, 0.6],
    [0.6, -0.6],
    [-0.6, -0.6],
  ])
    kit.cyl("#5a3b2b", 0.06, 0.06, 2.2, dx, 1.1, dz, tower);
  kit.cyl("#8b5a3c", 1.0, 1.0, 1.6, 0, 3.0, 0, tower);
  const roofCone = new Mesh(kit.track(new ConeGeometry(1.1, 0.7, 20)), kit.mat("#5a3b2b"));
  roofCone.position.y = 4.15;
  tower.add(roofCone);
  g.add(tower);
  kit.block(5.6, -4.2, 1.1);

  // bean bags and a low table
  const bag = (x: number, z: number, yaw: number, color: string, id: string) => {
    const b = kit.ball(color, 0.5, x, 0.32, z);
    b.scale.set(1, 0.65, 1);
    const back = kit.ball(color, 0.38, x - Math.sin(yaw) * 0.32, 0.55, z - Math.cos(yaw) * 0.32);
    back.scale.set(1.1, 1, 0.7);
    back.rotation.y = yaw;
    kit.seat(id, x + Math.sin(yaw) * 0.05, z + Math.cos(yaw) * 0.05, yaw, 0.45);
    kit.block(x, z, 0.45);
  };
  const colors = ["#7c5cff", "#ec4899", "#14b8a6", "#f59e0b", "#3b82f6", "#e5484d"];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    bag(-2 + Math.cos(a) * 2.3, 1.2 + Math.sin(a) * 2.3, Math.atan2(-Math.cos(a), -Math.sin(a)), colors[i], `bag-${i}`);
  }
  kit.cyl("#3a3946", 0.6, 0.6, 0.3, -2, 0.15, 1.2);
  kit.block(-2, 1.2, 0.7);

  // a grill corner and plants
  kit.box("#27272a", 1.2, 0.9, 0.6, 4.8, 0.45, 3.8);
  kit.box("#52525b", 1.25, 0.06, 0.65, 4.8, 0.93, 3.8);
  kit.block(4.8, 3.8, 0.75);
  plant(kit, -7, -5.5, 1.2);
  plant(kit, 7, 5.5, 1.2);
  plant(kit, -7, 5.5, 1);

  // moon and stars
  const moon = new Mesh(kit.track(new SphereGeometry(3, 24, 18)), kit.track(new MeshBasicMaterial({ color: "#fff6d8" })));
  moon.position.set(-30, 34, -60);
  g.add(moon);
  stars(kit, 500, 90, 0.15);

  g.add(new HemisphereLight("#cfc8ff", "#4a4168", 2.1));
  g.add(new AmbientLight("#7d72c4", 0.9));
  sun(g, "#d3daff", 1.3, 5, 12, 8, 10);
  const warm = new PointLight("#ffcf80", 8, 14, 1.6);
  warm.position.set(0, 2.8, 0);
  g.add(warm);

  return {
    group: g,
    bounds: { minX: -W / 2 + 0.5, maxX: W / 2 - 0.5, minZ: -D / 2 + 0.5, maxZ: D / 2 - 0.5 },
    obstacles: kit.obstacles,
    seats: kit.seats,
    spawn: { x: 2, z: 3 },
    background: new Color("#0c0b1d"),
    fog: new Fog("#0c0b1d", 30, 75),
    update(_dt, t) {
      bulbs.forEach((b, i) => {
        const s = 0.85 + Math.sin(t * 2 + i * 0.7) * 0.15;
        b.scale.setScalar(s);
      });
    },
    dispose: () => kit.dispose(),
  };
}

// ---------- the Campfire ----------

function campfire(): RoomBuild {
  const kit = new Kit();
  const g = kit.group;
  const R = 9;

  const grass = kit.track(
    canvasTexture(128, 128, (c) => {
      c.fillStyle = "#3f6b3a";
      c.fillRect(0, 0, 128, 128);
      for (let i = 0; i < 500; i++) {
        c.fillStyle = Math.random() < 0.5 ? "#467a3f" : "#375e33";
        c.fillRect(Math.random() * 128, Math.random() * 128, 2, 3);
      }
    }, 8),
  );
  const ground = new Mesh(kit.track(new CircleGeometry(40, 64)), toonWithMap("#ffffff", grass));
  kit.track(ground.material as Material);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  g.add(ground);
  const dirt = new Mesh(kit.track(new CircleGeometry(3.2, 40)), kit.mat("#7a5a3a"));
  dirt.rotation.x = -Math.PI / 2;
  dirt.position.y = 0.01;
  g.add(dirt);

  // fire: stones, logs, flames, light
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const s = kit.ball("#8b8b94", 0.16, Math.cos(a) * 0.62, 0.1, Math.sin(a) * 0.62);
    s.scale.set(1, 0.7, 1);
  }
  for (let i = 0; i < 4; i++) {
    const log = kit.cyl("#5a341e", 0.07, 0.07, 0.9, 0, 0.18, 0);
    log.rotation.set(Math.PI / 2.4, (i / 4) * Math.PI, 0);
  }
  const flames: Mesh[] = [];
  const flameGeo = kit.track(new ConeGeometry(0.28, 0.9, 12));
  for (const [c, s, y] of [
    ["#ff5a1f", 1, 0.45],
    ["#ffb02e", 0.7, 0.5],
    ["#fff3a0", 0.4, 0.45],
  ] as const) {
    const f = new Mesh(flameGeo, kit.track(new MeshBasicMaterial({ color: c, transparent: true, opacity: 0.9, blending: AdditiveBlending, depthWrite: false })));
    f.position.y = y;
    f.scale.setScalar(s);
    g.add(f);
    flames.push(f);
  }
  const fire = new PointLight("#ff8a3d", 14, 12, 1.6);
  fire.position.set(0, 1, 0);
  fire.castShadow = true;
  fire.shadow.mapSize.set(512, 512);
  g.add(fire);
  kit.block(0, 0, 0.9);

  // log benches around the fire
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.2;
    const x = Math.cos(a) * 2.3;
    const z = Math.sin(a) * 2.3;
    const log = kit.cyl("#6b4226", 0.22, 0.22, 1.6, x, 0.22, z);
    // lying along the circle (tangent), not pointing at the fire
    log.rotation.set(0, -a - Math.PI / 2, Math.PI / 2);
    const yaw = Math.atan2(-x, -z);
    const tx = -Math.sin(a);
    const tz = Math.cos(a);
    kit.seat(`log-${i}-a`, x + tx * 0.4, z + tz * 0.4, yaw, 0.42);
    kit.seat(`log-${i}-b`, x - tx * 0.4, z - tz * 0.4, yaw, 0.42);
    kit.block(x + tx * 0.5, z + tz * 0.5, 0.3);
    kit.block(x - tx * 0.5, z - tz * 0.5, 0.3);
  }

  // trees all around (instanced)
  const trunkGeo = kit.track(new CylinderGeometry(0.18, 0.26, 1.4, 8));
  const leafGeo = kit.track(new ConeGeometry(1.2, 2.6, 10));
  const trunks = new InstancedMesh(trunkGeo, kit.mat("#5a3b2b"), 70);
  const leaves = new InstancedMesh(leafGeo, kit.mat("#24563a"), 140);
  trunks.castShadow = leaves.castShadow = true;
  const d = new Object3D();
  let li = 0;
  for (let i = 0; i < 70; i++) {
    const a = (i / 70) * Math.PI * 2 + Math.random() * 0.08;
    const r = R + 1 + Math.random() * 14;
    const s = 0.8 + Math.random() * 0.8;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    d.position.set(x, 0.7 * s, z);
    d.scale.setScalar(s);
    d.rotation.set(0, 0, 0);
    d.updateMatrix();
    trunks.setMatrixAt(i, d.matrix);
    for (let k = 0; k < 2; k++) {
      d.position.set(x, (1.9 + k * 1.1) * s, z);
      d.scale.setScalar(s * (1 - k * 0.25));
      d.updateMatrix();
      leaves.setMatrixAt(li++, d.matrix);
    }
  }
  g.add(trunks, leaves);

  // tent
  const tent = new Mesh(kit.track(new ConeGeometry(1.5, 2, 4)), kit.mat("#e36b3a"));
  tent.position.set(-4.6, 1, -3.4);
  tent.rotation.y = Math.PI / 4;
  tent.castShadow = true;
  g.add(tent);
  const door = new Mesh(kit.track(new PlaneGeometry(0.8, 1.1)), kit.mat("#3a1d10"));
  door.position.set(-4.0, 0.55, -2.8);
  door.rotation.y = Math.PI / 4;
  g.add(door);
  kit.block(-4.6, -3.4, 1.4);

  // rocks, mushrooms, a guitar leaning on a log
  for (const [x, z, s] of [
    [5.2, -2.6, 0.6],
    [4.6, 4.2, 0.45],
    [-5.6, 3.4, 0.5],
    [1.8, -5.6, 0.7],
  ] as const) {
    const rock = kit.ball("#7d7d88", s, x, s * 0.4, z);
    rock.scale.set(1.3, 0.7, 1);
    kit.block(x, z, s * 1.1);
  }
  for (let i = 0; i < 8; i++) {
    const x = Math.cos(i * 2.4) * (5 + (i % 3));
    const z = Math.sin(i * 2.4) * (5 + (i % 3));
    kit.cyl("#f4f4f5", 0.04, 0.05, 0.16, x, 0.08, z);
    const cap = kit.ball("#e5484d", 0.1, x, 0.18, z);
    cap.scale.y = 0.6;
  }
  const guitar = new Group();
  guitar.position.set(2.6, 0, 1.6);
  guitar.rotation.set(0, -0.6, 0.35);
  const body = kit.ball("#c2683f", 0.22, 0, 0.3, 0, guitar);
  body.scale.set(1, 1.2, 0.35);
  kit.box("#3e2414", 0.06, 0.7, 0.04, 0, 0.75, 0, guitar);
  g.add(guitar);

  // fireflies
  const flyPos: number[] = [];
  const flySeed: number[] = [];
  for (let i = 0; i < 60; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 3 + Math.random() * 8;
    flyPos.push(Math.cos(a) * r, 0.6 + Math.random() * 2.2, Math.sin(a) * r);
    flySeed.push(Math.random() * 10);
  }
  const flyGeo = kit.track(new BufferGeometry());
  flyGeo.setAttribute("position", new Float32BufferAttribute(flyPos, 3));
  const flies = new Points(flyGeo, kit.track(new PointsMaterial({ color: "#d9ff7a", size: 0.16, map: kit.track(spark()), transparent: true, opacity: 0.9, blending: AdditiveBlending, depthWrite: false })));
  g.add(flies);
  const base = Float32Array.from(flyPos);

  stars(kit, 700, 90, 0.25);
  const moon = new Mesh(kit.track(new SphereGeometry(2.4, 24, 18)), kit.track(new MeshBasicMaterial({ color: "#fff6d8" })));
  moon.position.set(35, 40, -50);
  g.add(moon);

  g.add(new HemisphereLight("#b9b6f2", "#4c6340", 1.7));
  g.add(new AmbientLight("#66629e", 0.8));
  sun(g, "#c3cdff", 0.9, 8, 14, 8, 12);

  return {
    group: g,
    bounds: { minX: -R, maxX: R, minZ: -R, maxZ: R },
    obstacles: kit.obstacles,
    seats: kit.seats,
    spawn: { x: 0, z: 4.2 },
    background: new Color("#11132a"),
    fog: new Fog("#11132a", 14, 40),
    update(_dt, t) {
      flames.forEach((f, i) => {
        const s = [1, 0.7, 0.4][i];
        f.scale.set(s * (1 + Math.sin(t * 13 + i) * 0.08), s * (1 + Math.sin(t * 9 + i * 2) * 0.18), s);
        f.rotation.y = t * (i + 1) * 0.6;
      });
      fire.intensity = 13 + Math.sin(t * 17) * 1.5 + Math.sin(t * 7.3) * 1.2;
      const pos = flies.geometry.getAttribute("position");
      for (let i = 0; i < pos.count; i++) {
        const s = flySeed[i];
        pos.setXYZ(i, base[i * 3] + Math.sin(t * 0.6 + s) * 0.4, base[i * 3 + 1] + Math.sin(t * 0.9 + s * 2) * 0.25, base[i * 3 + 2] + Math.cos(t * 0.5 + s) * 0.4);
      }
      pos.needsUpdate = true;
      (flies.material as PointsMaterial).opacity = 0.6 + Math.sin(t * 2) * 0.3;
    },
    dispose: () => kit.dispose(),
  };
}

void TorusGeometry;
void DoubleSide;
