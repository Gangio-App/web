import {
  BoxGeometry,
  LinearFilter,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Group,
  HemisphereLight,
  type Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NoColorSpace,
  PlaneGeometry,
  PointLight,
  ShaderMaterial,
  ShadowMaterial,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  SRGBColorSpace,
  type Texture,
  TextureLoader,
  Vector3,
} from "three";

import { type LightId, isLight } from "./lights";
import { loadPack } from "./pack";
import type { RoomBuild } from "./rooms";

/**
 * The Gangio clubhouse (art/rooms/build_club.py). The light of every lamp was
 * baked on its own, so any of them can be switched in the app: the shader adds
 * up whatever is on. "night" is the moonlight that is always left.
 */
export interface Meta {
  groups: string[];
  colour: Record<string, string>;
  /** What each layer was divided by to use its whole range */
  gain?: Record<string, number>;
  pieces: { n: string; i: [number, number] }[];
  marks: ({ n: string; at: [number, number, number] } & Record<string, number | string>)[];
  unit: number;
}

export const COMMON = /* glsl */ `
vec3 film(vec3 x) {
  x = x * (1.0 + x / 9.0) / (1.0 + x) * 1.55;
  return mix(x * 12.92, 1.055 * pow(max(x, vec3(1e-5)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, x));
}`;

export function clubRoom(): RoomBuild {
  const group = new Group();
  const trash: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T) => (trash.push(x), x);

  // how bright each group is right now, and where it's heading
  const now = new Float32Array(11).fill(1);
  const goal = new Float32Array(11).fill(1);
  const tints = Array.from({ length: 11 }, () => new Color("#ffffff"));
  let groups: string[] = [];
  let off = new Set<string>();

  // live lights, for the characters only
  const hemi = new HemisphereLight("#fff4fb", "#d9b8e8", 1.9);
  const key = new DirectionalLight("#ffeedd", 1.9);
  key.position.set(3, 9, 6);
  key.castShadow = true;
  // phones get by with less
  const detail = window.matchMedia?.("(pointer: coarse)").matches ? 1024 : 2048;
  key.shadow.mapSize.set(detail, detail);
  Object.assign(key.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 0.5, far: 30 });
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  key.shadow.radius = detail / 512;
  // an edge of light from the lamps along the back wall, at night only
  const rim = new DirectionalLight("#e3b8ff", 0);
  rim.position.set(-4, 5, -7);
  group.add(hemi, key, rim);
  const glow: { id: string; light: PointLight; full: number }[] = [];
  const shade = new ShadowMaterial({ opacity: 0.26, color: "#3a2050" });

  const build: RoomBuild = {
    group,
    bounds: { minX: -6, maxX: 6, minZ: -4.6, maxZ: 4.6 },
    obstacles: [],
    seats: [],
    spawn: { x: 3, z: 3.4 },
    background: new Color("#d9ccff"),
    walls: [],
    switches: [],
    brightness: 1,
    setLights(list) {
      off = new Set(list);
      groups.forEach((g, i) => (goal[i] = g === "night" || !off.has(g) ? 1 : 0));
    },
    update(dt, time) {
      for (let i = 0; i < now.length; i++) now[i] += (goal[i] - now[i]) * Math.min(1, dt * 7);
      const room = now[0];
      build.brightness = room;
      // enough in the dark to make out black hair and dark skin
      hemi.intensity = 1.9;
      hemi.color.set("#aaa2ee").lerp(WHITE, room);
      key.intensity = 0.55 + 1.35 * room;
      rim.intensity = 2.6 * (1 - room);
      shade.opacity = 0.08 + 0.18 * room;
      build.background.copy(DARK).lerp(DAY, room);
      for (const l of glow) l.light.intensity = l.full * now[Math.max(0, groups.indexOf(l.id))] * (1.25 - 0.55 * room);
      for (const m of lava) {
        m.uniforms.uTime.value = time;
        m.uniforms.uOn.value = now[Math.max(0, groups.indexOf(m.userData.id))];
        m.uniforms.uRoom.value = room;
      }
    },
    dispose() {
      trash.forEach((d) => d.dispose());
      group.traverse((o) => {
        const m = o as Mesh;
        if (!m.isMesh) return;
        m.geometry.dispose();
        (Array.isArray(m.material) ? m.material : [m.material]).forEach((x: Material) => x.dispose());
      });
      key.dispose();
    },
  };
  const lava: ShaderMaterial[] = [];

  // the 8-ball table on its own, on a flat backdrop with a flat shadow
  const table = new Vector3();
  const only = { value: 0 };
  const under = (x: number, z: number) => {
    const w = 1.36;
    const h = 0.84;
    const r = 0.2;
    const s = new Shape();
    s.moveTo(-w + r, -h).lineTo(w - r, -h).quadraticCurveTo(w, -h, w, -h + r).lineTo(w, h - r).quadraticCurveTo(w, h, w - r, h).lineTo(-w + r, h).quadraticCurveTo(-w, h, -w, h - r).lineTo(-w, -h + r).quadraticCurveTo(-w, -h, -w + r, -h);
    const m = new Mesh(keep(new ShapeGeometry(s, 8)), keep(new MeshBasicMaterial({ color: "#a48eec", toneMapped: false })));
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.01, z + 0.1);
    m.layers.set(1);
    return m;
  };
  build.showTable = (on) => (only.value = on ? 1 : 0);

  const image = (name: string, srgb = false) =>
    new TextureLoader().loadAsync(`/rooms/club-${name}.webp`).then((t) => {
      t.flipY = false;
      t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
      // smaller copies of an atlas mix neighbouring pieces, which shows as patches
      t.generateMipmaps = false;
      t.minFilter = LinearFilter;
      return keep(t);
    });

  build.ready = Promise.all([loadPack<Meta>("/rooms/club.bin"), image("albedo", true), image("room"), image("mask0"), image("mask1"), image("mask2"), image("mask3")]).then(
    ([pack, albedo, room, ...masks]) => {
      const { meta } = pack;
      groups = meta.groups;
      groups.forEach((g, i) => tints[i].set(meta.colour[g] ?? "#ffffff"));
      const marks = meta.marks;
      for (const m of marks) if (m.n.startsWith("LAVA_")) tints[groups.indexOf(m.n.slice(5))].set(String(m.col));

      const mat = keep(
        new ShaderMaterial({
          uniforms: { uAlbedo: { value: albedo }, uRoom: { value: room }, uMask: { value: masks }, uOn: { value: now }, uTint: { value: tints }, uTable: { value: table }, uOnly: only },
          vertexShader: /* glsl */ `
attribute float glow;
varying vec2 vUv;
varying float vGroup;
varying float vGlow;
varying vec3 vAt;
void main() {
  vUv = uv;
  vAt = position;
  vGroup = floor(glow / 1000.0) - 1.0;
  vGlow = mod(glow, 1000.0) / 100.0;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
          fragmentShader: /* glsl */ `
uniform sampler2D uAlbedo;
uniform sampler2D uRoom;
uniform sampler2D uMask[4];
uniform float uOn[11];
uniform vec3 uTint[11];
varying vec2 vUv;
varying float vGroup;
varying float vGlow;
varying vec3 vAt;
uniform vec3 uTable;
uniform float uOnly;
${COMMON}
vec3 sq(vec3 v) { return v * v * 4.0; }
void main() {
  if (uOnly > 0.5 && (vAt.y < 0.06 || vAt.y > 0.9 || abs(vAt.x - uTable.x) > 1.45 || abs(vAt.z - uTable.z) > 0.95)) discard;
  vec3 base = texture2D(uAlbedo, vUv).rgb;
  vec3 a = sq(texture2D(uMask[0], vUv).rgb);
  vec3 b = sq(texture2D(uMask[1], vUv).rgb);
  vec3 c = sq(texture2D(uMask[2], vUv).rgb);
  vec3 d = sq(texture2D(uMask[3], vUv).rgb);
  vec3 light = sq(texture2D(uRoom, vUv).rgb) * (uOn[0] * 1.22) + uTint[1] * a.r;
  light += uTint[2] * (a.g * uOn[2]) + uTint[3] * (a.b * uOn[3]) + uTint[4] * (b.r * uOn[4]) + uTint[5] * (b.g * uOn[5]) + uTint[6] * (b.b * uOn[6]);
  light += uTint[7] * (c.r * uOn[7]) + uTint[8] * (c.g * uOn[8]) + uTint[9] * (c.b * uOn[9]) + uTint[10] * (d.r * uOn[10]);
  // the rim of the walls was behind the ceiling in the bake, so it got no light
  if (vAt.y > 3.2) light = max(light, vec3(0.12) + 0.5 * uOn[0]);
  // a game stays readable with the lights off
  if (uOnly > 0.5) light = max(light, vec3(0.62));
  float own = 0.0;
  for (int i = 0; i < 11; i++) if (abs(vGroup - float(i)) < 0.5) own = uOn[i];
  gl_FragColor = vec4(film(base * (light + vGlow * own)), 1.0);
}`,
        }),
      );

      const P = pack.array("pos");
      const pos = new Float32Array(P.length);
      for (let i = 0; i < P.length; i++) pos[i] = P[i] * meta.unit;
      const at = new BufferAttribute(pos, 3);
      const uv = new BufferAttribute(pack.array("uv") as Uint16Array, 2, true);
      const shine = new BufferAttribute(pack.array("glow") as Uint16Array, 1);
      const index = pack.array("index") as Uint32Array;
      for (const p of meta.pieces) {
        const g = new BufferGeometry();
        g.setAttribute("position", at);
        g.setAttribute("uv", uv);
        g.setAttribute("glow", shine);
        g.setIndex(new BufferAttribute(index.slice(p.i[0], p.i[0] + p.i[1]), 1));
        const mesh = new Mesh(g, mat);
        if (p.n === "ROOM") mesh.layers.enable(1);
        mesh.matrixAutoUpdate = false;
        mesh.frustumCulled = false;
        group.add(mesh);
        if (p.n === "ROOM") continue;
        // its own middle; the buffers are shared by all pieces
        const lo = new Vector3(1e9, 1e9, 1e9);
        const hi = new Vector3(-1e9, -1e9, -1e9);
        const v = new Vector3();
        for (let i = p.i[0]; i < p.i[0] + p.i[1]; i++) {
          v.fromArray(pos, index[i] * 3);
          lo.min(v);
          hi.max(v);
        }
        mesh.userData.centre = lo.add(hi).multiplyScalar(0.5);
        const n = p.n.slice(5);
        if (p.n === "CEIL") mesh.userData.centre.y = 2.75;
        build.walls!.push({
          mesh,
          kind: p.n === "CEIL" ? "ceil" : "wall",
          normal: [n === "px" ? 1 : n === "nx" ? -1 : 0, 0, n === "pz" ? 1 : n === "nz" ? -1 : 0],
        });
      }

      const num = (m: Meta["marks"][number], k: string) => Number(m[k]);
      for (const m of marks) {
        const [x, y, z] = m.at;
        if (m.n.startsWith("SEAT_")) build.seats.push({ id: m.n.slice(5), x, z, y: num(m, "y"), yaw: num(m, "yaw") });
        else if (m.n.startsWith("COL_")) build.obstacles.push({ x, z, r: num(m, "r") });
        else if (m.n === "BOUNDS") build.bounds = { minX: num(m, "minX"), maxX: num(m, "maxX"), minZ: num(m, "minZ"), maxZ: num(m, "maxZ") };
        else if (m.n === "SPAWN") build.spawn = { x, z };
        else if (m.n === "SCREEN") build.screen = { x, y, z, w: num(m, "w"), h: num(m, "h"), yaw: num(m, "yaw") };
        else if (m.n === "STAGE") {
          build.stage = { x, z, r: num(m, "r") };
          build.switches!.push({ id: "dance", x, y: 0.1, z, r: 0 });
          lamp("dance", x, 0.7, z, 3);
        } else if (m.n === "POOL") {
          build.pool = { x, y, z };
          table.set(x, y, z);
          group.add(under(x, z));
          build.switches!.push({ id: "pool", x, y: 1.95, z, r: 0.45 });
          lamp("pool", x, 1.8, z, 5);
        } else if (m.n === "SIGN") sign(x, y, z, num(m, "w"), num(m, "h"), num(m, "yaw"));
        else if (m.n.startsWith("LAVA_")) lavaLamp(m.n.slice(5), x, y, z, num(m, "h"), num(m, "r"), String(m.col), String(m.tint), num(m, "seed"));
      }

      // characters' shadows land on the baked floor
      const catcher = new Mesh(keep(new PlaneGeometry(14, 11)), keep(shade));
      catcher.rotation.x = -Math.PI / 2;
      catcher.position.y = 0.036; // above the dance floor's tiles and the rug
      catcher.receiveShadow = true;
      group.add(catcher);

      // Boost-gated Game Room door on the front-left wall
      const doorG = new Group();
      doorG.position.set(-4.4, 0, 4.45);
      const dFrame = new Mesh(keep(new BoxGeometry(1.18, 2.08, 0.16)), keep(new MeshStandardMaterial({ color: "#4b2e26", roughness: 0.6 })));
      dFrame.position.y = 1.04;
      const dLeaf = new Mesh(keep(new BoxGeometry(0.96, 1.92, 0.1)), keep(new MeshStandardMaterial({ color: "#683c82", roughness: 0.5, emissive: "#7c5cff", emissiveIntensity: 0.18 })));
      dLeaf.position.y = 0.96;
      const dKnob = new Mesh(keep(new SphereGeometry(0.06, 10, 10)), keep(new MeshStandardMaterial({ color: "#ffd23f", roughness: 0.25, metalness: 0.85 })));
      dKnob.position.set(0.32, 0.94, -0.08);
      const dCan = document.createElement("canvas");
      dCan.width = 256;
      dCan.height = 64;
      const dCtx = dCan.getContext("2d")!;
      dCtx.fillStyle = "#191228";
      dCtx.fillRect(0, 0, 256, 64);
      dCtx.strokeStyle = "#ffd23f";
      dCtx.lineWidth = 4;
      dCtx.strokeRect(4, 4, 248, 56);
      dCtx.fillStyle = "#ffd23f";
      dCtx.font = "bold 24px system-ui, sans-serif";
      dCtx.textAlign = "center";
      dCtx.textBaseline = "middle";
      dCtx.fillText("GAME ROOM", 128, 33);
      const dTex = keep(new CanvasTexture(dCan));
      dTex.colorSpace = SRGBColorSpace;
      const dSign = new Mesh(keep(new PlaneGeometry(0.94, 0.24)), keep(new MeshBasicMaterial({ map: dTex, side: DoubleSide })));
      dSign.position.set(0, 2.26, -0.08);
      dSign.rotation.y = Math.PI;
      doorG.add(dFrame, dLeaf, dKnob, dSign);
      group.add(doorG);
      build.door = { x: -4.4, z: 3.85, to: "gameroom" };

      build.setLights!([...off] as LightId[]);
      now.set(goal);
    },
  );

  function lamp(id: string, x: number, y: number, z: number, full: number) {
    const l = new PointLight(tints[groups.indexOf(id)], full, 5.5, 1.6);
    l.position.set(x, y, z);
    group.add(l);
    glow.push({ id, light: l, full });
  }

  /** Glass with blobs that rise, melt together and sink again */
  function lavaLamp(id: string, x: number, y: number, z: number, h: number, r: number, col: string, tint: string, seed: number) {
    const y0 = 0.28 * h;
    const y1 = 0.855 * h;
    const mat = new ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uOn: { value: 1 },
        uRoom: { value: 1 },
        uCol: { value: new Color(col) },
        uTint: { value: new Color(tint) },
        uSize: { value: new Vector3(r * 1.1, r * 0.6, y1 - y0) },
        uSeed: { value: seed },
        uEye: { value: new Vector3() },
      },
      side: DoubleSide,
      vertexShader: /* glsl */ `
varying vec3 vP;
void main() {
  vP = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
      fragmentShader: /* glsl */ `
uniform float uTime, uOn, uRoom, uSeed;
uniform vec3 uCol, uTint, uSize, uEye;
varying vec3 vP;
${COMMON}
float wide(float y) { return mix(uSize.x, uSize.y, clamp(y / uSize.z, 0.0, 1.0)); }
float su(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
float lava(vec3 p) {
  float k = uSize.z * 0.10;
  float d = (length(p / vec3(uSize.x, uSize.z * 0.075, uSize.x)) - 1.0) * uSize.z * 0.07;
  d = su(d, (length((p - vec3(0.0, uSize.z, 0.0)) / vec3(uSize.y, uSize.z * 0.05, uSize.y)) - 1.0) * uSize.z * 0.045, k);
  for (int i = 0; i < 6; i++) {
    float f = float(i);
    float s = uSeed * 1.7 + f * 2.4;
    float t = 0.5 - 0.56 * cos(uTime * (0.16 + 0.035 * f) + s);
    float y = t * uSize.z;
    float q = uSize.x * (0.30 + 0.16 * fract(s * 1.37)) * mix(1.12, 0.82, t);
    float room = max(0.0, wide(y) - q) * 0.75;
    vec3 c = vec3(sin(s * 3.1 + uTime * 0.13) * room, y, cos(s * 2.3 + uTime * 0.11) * room);
    float stretch = 1.0 + 0.35 * abs(sin(uTime * (0.16 + 0.035 * f) + s));
    d = su(d, (length((p - c) / vec3(1.0, stretch, 1.0)) - q), k);
  }
  return d;
}
void main() {
  vec3 ro = uEye;
  vec3 rd = normalize(vP - uEye);
  // the glass is a cone: go in where we see it and look for lava until the far side
  float t = 0.0;
  vec3 p = vP;
  if (!gl_FrontFacing) discard;
  float hit = 0.0;
  for (int i = 0; i < 26; i++) {
    float d = lava(p);
    if (d < 0.0012) { hit = 1.0; break; }
    p += rd * max(d * 0.85, 0.001);
    if (length(p.xz) > wide(p.y) + 0.004 || p.y < 0.0 || p.y > uSize.z) break;
  }
  float lit = 0.25 + 0.55 * uRoom + 1.15 * uOn;
  vec3 col = uTint * (0.30 * uRoom + 0.10 + 0.55 * uOn * (1.15 - 0.6 * vP.y / uSize.z));
  col += uCol * uOn * 0.22;
  if (hit > 0.5) {
    vec2 e = vec2(0.003, 0.0);
    vec3 n = normalize(vec3(lava(p + e.xyy) - lava(p - e.xyy), lava(p + e.yxy) - lava(p - e.yxy), lava(p + e.yyx) - lava(p - e.yyx)));
    float top = 0.62 + 0.38 * n.y * -1.0 * uOn + 0.18 * n.y * (1.0 - uOn);
    float rim = pow(1.0 - max(0.0, dot(n, -rd)), 2.0);
    col = uCol * lit * top + mix(uCol, vec3(1.0), 0.6) * rim * 0.5 * uOn;
  }
  // a soft shine on the glass
  vec3 g = normalize(vec3(vP.x, 0.08, vP.z));
  float shine = smoothstep(0.90, 0.985, dot(g, normalize(vec3(-0.55, 0.1, 0.8))));
  col += vec3(shine * (0.16 + 0.34 * uRoom));
  gl_FragColor = vec4(film(col), 1.0);
}`,
    });
    const g = new CylinderGeometry(r * 0.6, r * 1.1, y1 - y0, 40, 1, true);
    g.translate(0, (y1 - y0) / 2, 0);
    const mesh = new Mesh(g, mat);
    mesh.position.set(x, y + y0, z);
    mesh.onBeforeRender = (_r, _s, camera) => (mat.uniforms.uEye.value as Vector3).setFromMatrixPosition(camera.matrixWorld).sub(mesh.position);
    group.add(mesh);
    mat.userData = { id };
    lava.push(mat);
    build.switches!.push({ id: isLight(id) ? id : "room", x, y: y + h * 0.5, z, r: h * 0.36 });
    lamp(id, x, y + h * 0.55, z, id === "mini" ? 1.6 : 4);
  }

  /** The channel's name on the bar sign */
  function sign(x: number, y: number, z: number, w: number, h: number, yaw: number) {
    const canvas = document.createElement("canvas");
    canvas.width = 1024;
    canvas.height = Math.round((1024 * h) / w);
    const tex: Texture = keep(new CanvasTexture(canvas));
    tex.colorSpace = SRGBColorSpace;
    const mat = keep(new MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, depthWrite: false }));
    const plate = new Mesh(keep(new PlaneGeometry(w, h)), mat);
    plate.position.set(x, y, z);
    plate.rotation.y = yaw;
    group.add(plate);
    plate.onBeforeRender = () => mat.color.setScalar(0.35 + 0.65 * now[Math.max(0, groups.indexOf("signs"))]);
    build.switches!.push({ id: "signs" as LightId, x, y, z, r: 0.5 });
    build.setSign = (text) => {
      const c = canvas.getContext("2d")!;
      const W = canvas.width;
      const H = canvas.height;
      c.clearRect(0, 0, W, H);
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.lineJoin = "round";
      const font = (px: number) => `900 ${px}px "Nunito", "Baloo 2", system-ui, sans-serif`;
      let size = H * 0.7;
      c.font = font(size);
      while (size > 24 && c.measureText(text).width > W * 0.88) c.font = font((size -= 4));
      c.lineWidth = size * 0.24;
      c.strokeStyle = "#ff5fa8";
      c.strokeText(text, W / 2, H / 2 + size * 0.05);
      c.fillStyle = "#fffaf0";
      c.fillText(text, W / 2, H / 2 + size * 0.05);
      tex.needsUpdate = true;
    };
  }

  return build;
}

const WHITE = new Color("#fff4fb");
const DAY = new Color("#d9ccff");
const DARK = new Color("#1a1430");
