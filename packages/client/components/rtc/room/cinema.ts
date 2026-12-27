import {
  AdditiveBlending,
  BackSide,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  LinearFilter,
  type Material,
  Mesh,
  MeshBasicMaterial,
  NoColorSpace,
  PlaneGeometry,
  Points,
  ShaderMaterial,
  ShadowMaterial,
  SRGBColorSpace,
  type Texture,
  TextureLoader,
  Vector2,
  Vector3,
  Vector4,
} from "three";

import { COMMON, type Meta } from "./club";
import { HUES, type LightId, isLight } from "./lights";
import { loadPack } from "./pack";
import type { RoomBuild } from "./rooms";

/**
 * The Gangio cinema (art/rooms/build_movies.py). Like the clubhouse every lamp
 * was baked on its own. On top of that the film itself lights the room: its
 * colours fall on the seats and the people, run through the projector's beam
 * and show up in the polished stage. The beam is only there while someone
 * shares a screen.
 */

const N = 11;
/** The film, shrunk: enough for its light, and quick to read */
const FW = 32;
const FH = 18;
/** What is left of these lights while a film is on, if they are switched on */
const DIM: Record<string, number> = { room: 0.2, sconces: 0.55, signs: 0.6, cove: 0.6, bar: 0.65, posters: 0.6, stage: 0.3 };
/** How strong each baked layer is */
const GAIN: Record<string, number> = { room: 1.25, night: 1.2, screen: 2.1, cove: 1.5, stars: 1.3, sconces: 1.5, aisle: 1.5, stage: 1.3, signs: 1.4, bar: 1.3, posters: 1.5 };

export function cinemaRoom(): RoomBuild {
  const group = new Group();
  const trash: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T) => (trash.push(x), x);

  const now = new Float32Array(N).fill(1);
  const goal = new Float32Array(N).fill(1);
  const tints = Array.from({ length: N }, () => new Color("#ffffff"));
  let groups: string[] = [];
  let off = new Set<string>();
  const is = (g: string) => now[Math.max(0, groups.indexOf(g))];

  // ---------- the film ----------
  let mode: "off" | "video" | "page" = "off";
  let film: Texture | undefined;
  let beamOn = 0;
  let readAt = 0;
  const small = document.createElement("canvas");
  small.width = FW;
  small.height = FH;
  const ink = small.getContext("2d", { willReadFrequently: true })!;
  ink.fillStyle = "#000";
  ink.fillRect(0, 0, FW, FH);
  const glowMap = keep(new CanvasTexture(small));
  glowMap.colorSpace = NoColorSpace;
  glowMap.generateMipmaps = false;
  glowMap.minFilter = LinearFilter;
  let idle: Texture | undefined;
  const IDLE = new Color("#ff9470").multiplyScalar(0.5);
  const light = IDLE.clone();
  const lightGoal = IDLE.clone();
  const u = {
    uFilm: { value: glowMap as Texture },
    uSmall: { value: glowMap as Texture },
    uFit: { value: new Vector2(1, 1) },
    uScreen: { value: new Vector4(0, 2.6, 3.4, 1.9) },
    uScreenZ: { value: -6 },
    uShow: { value: 0.5 },
    uTime: { value: 0 },
  };

  /** Look at what is playing a few times a second */
  function read(time: number) {
    if (time - readAt < 0.11 && time >= readAt) return;
    readAt = time;
    const v = film?.image as HTMLVideoElement | undefined;
    if (mode === "video" && v?.videoWidth) {
      try {
        ink.globalAlpha = 0.55; // blend a little, so cuts are soft
        ink.drawImage(v, 0, 0, FW, FH);
        ink.globalAlpha = 1;
        const { data } = ink.getImageData(0, 0, FW, FH);
        let [r, g, b] = [0, 0, 0];
        for (let i = 0; i < data.length; i += 4) {
          r += data[i] ** 2;
          g += data[i + 1] ** 2;
          b += data[i + 2] ** 2;
        }
        const n = (data.length / 4) * 65025;
        lightGoal.setRGB(r / n, g / n, b / n);
        // more colour than there is on average, and never pitch black
        const m = (lightGoal.r + lightGoal.g + lightGoal.b) / 3;
        lightGoal.setRGB(...([lightGoal.r, lightGoal.g, lightGoal.b].map((c) => Math.max(0, m + (c - m) * 1.5) * 1.5 + 0.05) as [number, number, number]));
        glowMap.needsUpdate = true;
      } catch {
        lightGoal.set("#8f96c8");
      }
    } else if (mode === "page") {
      // a web player can't be looked into: a soft flicker instead
      const f = 0.55 + 0.12 * Math.sin(time * 1.9) + 0.08 * Math.sin(time * 4.3);
      lightGoal.setRGB(0.5 * f, 0.56 * f, 0.85 * f);
      ink.fillStyle = `rgb(${lightGoal.r * 200},${lightGoal.g * 200},${lightGoal.b * 230})`;
      ink.fillRect(0, 0, FW, FH);
      glowMap.needsUpdate = true;
    } else lightGoal.copy(IDLE);
  }

  // ---------- live lights, for the characters only ----------
  const hemi = new HemisphereLight("#ffe9d6", "#8a5a78", 1.6);
  const key = new DirectionalLight("#ffe2c0", 1.6);
  key.position.set(2.5, 9, 5);
  key.castShadow = true;
  const detail = window.matchMedia?.("(pointer: coarse)").matches ? 1024 : 2048;
  key.shadow.mapSize.set(detail, detail);
  Object.assign(key.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 0.5, far: 30 });
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  key.shadow.radius = detail / 512;
  // from the screen, in the colour of the film
  const front = new DirectionalLight("#ffffff", 0);
  front.position.set(0, 3, -7);
  // an edge from the coloured lines along the walls
  const rim = new DirectionalLight("#a77bff", 0);
  rim.position.set(-5, 5, 5);
  group.add(hemi, key, front, rim);
  const shade = new ShadowMaterial({ opacity: 0.3, color: "#12060f" });

  // ---------- steps ----------
  let tiers = { x: 0, z: -12.6, r: 11, step: 1.25, rise: 0.3, n: 4, stage: 8.75, sh: 0.28, sw: 5.6 };
  const heightAt = (x: number, z: number) => {
    const r = Math.hypot(x - tiers.x, z - tiers.z);
    if (r < tiers.stage && Math.abs(x) < tiers.sw) return tiers.sh;
    return Math.max(0, Math.min(tiers.n, Math.floor((r - tiers.r) / tiers.step) + 1)) * tiers.rise;
  };

  let hue = 0;
  const cove = new Color(HUES[0].colour);
  const want = new Color();

  const build: RoomBuild = {
    group,
    bounds: { minX: -6.4, maxX: 6.4, minZ: -5.2, maxZ: 5.7 },
    obstacles: [],
    seats: [],
    spawn: { x: 2.8, z: 3.2 },
    background: new Color("#150b1f"),
    walls: [],
    switches: [],
    lights: ["room", "cove", "stars", "sconces", "aisle", "stage", "signs", "bar", "posters","screen","night","beam","dust"],
    levels: [0, 0.28, 0.3, 0.6, 0.9, 1.2],
    look: { yaw: 0.12, pitch: 0.4, distance: 7 },
    brightness: 1,
    heightAt,
    setLights(list) {
      off = new Set(list);
    },
    setScreen(m, tex) {
      mode = m;
      film = tex;
      readAt = -1;
      const t = m === "video" ? tex : m === "off" ? idle : undefined;
      u.uFilm.value = t ?? glowMap;
    },
    update(dt, time) {
      const playing = mode !== "off";
      const ease = Math.min(1, dt * (playing ? 2.4 : 3.5));
      groups.forEach((g, i) => {
        goal[i] = off.has(g) ? 0 : g === "night" ? 1 : g === "screen" ? (playing ? 1 : 0.55) : playing ? (DIM[g] ?? 1) : 1;
        now[i] += (goal[i] - now[i]) * (off.has(g) ? Math.min(1, dt * 7) : ease);
      });
      read(time);
      light.lerp(lightGoal, Math.min(1, dt * 7));
      const s = groups.indexOf("screen");
      if (s >= 0) tints[s].copy(light);

      // the colour of the lines on the walls; at a party it wanders
      const party = off.has("hue_party");
      if (party) {
        want.setHSL((hue = (hue + dt * 0.07) % 1), 0.95, 0.56);
        // yellow and green shine far brighter than blue: keep them from washing out
        want.multiplyScalar(Math.min(1, 0.3 / (want.r * 0.3 + want.g * 0.59 + want.b * 0.11)));
      } else want.set(HUES.find((h) => off.has(h.id))?.colour ?? HUES[0].colour);
      cove.lerp(want, Math.min(1, dt * 5));
      const c = groups.indexOf("cove");
      if (c >= 0) tints[c].copy(cove).multiplyScalar(party ? 1.15 + 0.35 * Math.sin(time * 5.2) : 1);

      beamOn += ((playing && !off.has("beam") ? 1 : 0) - beamOn) * Math.min(1, dt * 2.2);
      u.uTime.value = time;
      u.uShow.value = (playing ? 1 : 0.62) * (s < 0 ? 1 : now[s]);
      const v = film?.image as HTMLVideoElement | undefined;
      const a = mode === "video" && v?.videoWidth ? v.videoWidth / v.videoHeight : 16 / 9;
      const frame = u.uScreen.value.z / u.uScreen.value.w;
      u.uFit.value.set(a < frame ? a / frame : 1, a > frame ? frame / a : 1);

      const room = now[0];
      build.brightness = room;
      const lamps = 0.3 * is("sconces") + 0.2 * is("bar") + 0.16 * is("signs") + 0.14 * is("posters");
      hemi.intensity = 0.95 + 0.95 * room + 0.75 * lamps + 0.25 * is("cove");
      hemi.color.set("#b9a8ff").lerp(WARM, Math.min(1, room + lamps)).lerp(cove, 0.35 * is("cove") * (1 - room));
      key.intensity = 0.3 + 1.35 * room + 0.4 * lamps;
      front.color.copy(light).multiplyScalar(1 / Math.max(0.2, light.r, light.g, light.b)).lerp(SOFT, 0.5);
      front.intensity = (0.5 + 2.3 * Math.max(light.r, light.g, light.b)) * is("screen") * (1 - 0.45 * room);
      rim.color.copy(cove);
      rim.intensity = 1.9 * is("cove") * (1 - 0.6 * room);
      shade.opacity = 0.12 + 0.2 * room;
      build.background.copy(DARK).lerp(DAY, room);
      if (beam) {
        beam.visible = beamOn > 0.01;
        dust.visible=beam.visible&&!off.has("dust");
        (beam.material as ShaderMaterial).uniforms.uOn.value = beamOn;
        (dust.material as ShaderMaterial).uniforms.uOn.value = beamOn;
      }
      for (const p of pictures) p.mat.color.setScalar(0.1 + 0.98 * is(p.g));
    },
    dispose() {
      trash.forEach((d) => d.dispose());
      group.traverse((o) => {
        const m = o as Mesh;
        if (!m.geometry) return;
        m.geometry.dispose();
        (Array.isArray(m.material) ? m.material : [m.material]).forEach((x: Material) => x.dispose());
      });
      key.dispose();
    },
  };

  const pictures: { g: string; mat: MeshBasicMaterial }[] = [];
  let beam: Mesh | undefined;
  let dust!: Points;

  const image = (name: string, srgb = false, flip = false) =>
    new TextureLoader().loadAsync(`/rooms/movies-${name}.webp`).then((t) => {
      t.flipY = flip;
      t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
      t.generateMipmaps = flip;
      if (!flip) t.minFilter = LinearFilter;
      else t.anisotropy = 4;
      return keep(t);
    });

  build.ready = Promise.all([loadPack<Meta>("/rooms/movies.bin"), image("film", true, true), image("albedo", true), image("room"), image("mask0"), image("mask1"), image("mask2"), image("mask3")]).then(
    ([pack, still, albedo, room, ...masks]) => {
      const { meta } = pack;
      groups = meta.groups;
      groups.forEach((g, i) => tints[i].set(meta.colour[g] ?? "#ffffff"));
      build.idle = idle = still;
      if (mode === "off") u.uFilm.value = still;

      const mat = keep(
        new ShaderMaterial({
          uniforms: { uAlbedo: { value: albedo }, uRoom: { value: room }, uMask: { value: masks }, uOn: { value: now }, uTint: { value: tints }, uGain: { value: groups.map((g) => (GAIN[g] ?? 1) * (meta.gain?.[g] ?? 1)) }, ...u },
          vertexShader: /* glsl */ `
attribute float glow;
varying vec2 vUv;
varying float vGroup;
varying float vGlow;
varying vec3 vAt;
varying vec3 vNor;
void main() {
  vUv = uv;
  vAt = position;
  vNor = normal;
  vGroup = floor(glow / 1000.0) - 1.0;
  vGlow = mod(glow, 1000.0) / 100.0;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
          fragmentShader: /* glsl */ `
uniform sampler2D uAlbedo, uRoom, uFilm, uSmall;
uniform sampler2D uMask[4];
uniform float uOn[${N}];
uniform float uGain[${N}];
uniform vec3 uTint[${N}];
uniform vec2 uFit;
uniform vec4 uScreen;
uniform float uScreenZ, uShow, uTime;
varying vec2 vUv;
varying float vGroup;
varying float vGlow;
varying vec3 vAt;
varying vec3 vNor;
${COMMON}
vec3 sq(vec3 v) { return v * v * 4.0; }
/** What the screen shows where this ray meets it, softer from further away */
vec3 film(vec3 at, vec3 dir, float blur) {
  if (dir.z > -0.02) return vec3(0.0);
  float t = (uScreenZ - at.z) / dir.z;
  vec2 q = (at.xy + dir.xy * t - uScreen.xy) / (uScreen.zw * uFit);
  float edge = blur * 2.0 + 0.02;
  vec2 m = smoothstep(vec2(1.0 + edge), vec2(1.0 - edge), abs(q));
  if (m.x * m.y <= 0.0 || t < 0.0) return vec3(0.0);
  vec2 c = clamp(q * 0.5 + 0.5, 0.004, 0.996);
  vec3 s = vec3(0.0);
  for (int i = 0; i < 6; i++) {
    float a = float(i) * 2.4;
    s += pow(texture2D(uFilm, clamp(c + vec2(cos(a), sin(a) * 1.7) * blur * sqrt(float(i) / 6.0), 0.004, 0.996)).rgb, vec3(uRaw));
  }
  return s / 6.0 * m.x * m.y;
}
void main() {
  vec3 base = texture2D(uAlbedo, vUv).rgb;
  vec3 a = sq(texture2D(uMask[0], vUv).rgb);
  vec3 b = sq(texture2D(uMask[1], vUv).rgb);
  vec3 c = sq(texture2D(uMask[2], vUv).rgb);
  vec3 d = sq(texture2D(uMask[3], vUv).rgb);
  vec3 light = sq(texture2D(uRoom, vUv).rgb) * (uOn[0] * uGain[0]);
  #define ADD(i, m) light += uTint[i] * (m * uOn[i] * uGain[i]);
  // the film colours the room, but red stays red
  ADD(1, a.r) light += mix(uTint[2], vec3(dot(uTint[2], vec3(0.33))), 0.38) * (a.g * uOn[2] * uGain[2]); ADD(3, a.b) ADD(4, b.r) ADD(5, b.g) ADD(6, b.b) ADD(7, c.r) ADD(8, c.g) ADD(9, c.b) ADD(10, d.r)

  vec3 N = normalize(vNor);
  vec3 V = normalize(cameraPosition - vAt);
  vec3 R = reflect(-V, N);
  float nv = clamp(dot(N, V), 0.0, 1.0);
  float rim = pow(1.0 - nv, 3.0);
  float lum = dot(light, vec3(0.3, 0.55, 0.15));
  vec3 add = vec3(0.0);
  float kind = vGroup - 19.0;
  if (kind > -0.5 && kind < 0.5) {
    // gold: bright bands of the room around it, and the film
    float bands = 0.30 + 0.9 * smoothstep(0.15, 0.75, R.y) + 0.45 * smoothstep(0.25, 0.0, abs(R.y + 0.15));
    light = mix(light, vec3(lum), 0.6) * (0.5 + 0.75 * bands);
    add = mix(base, vec3(0.9, 0.8, 0.62), 0.55) * film(vAt, R, 0.10) * uShow * 1.1 + vec3(1.0, 0.86, 0.6) * pow(max(R.y, 0.0), 14.0) * lum * 1.6;
  } else if (kind > 0.5 && kind < 1.5) {
    // velvet: its edges catch the light
    add = (light * 0.55 + uTint[2] * uOn[2] * 0.12 * max(0.0, -N.z + 0.35)) * mix(base, vec3(1.0, 0.72, 0.74), 0.35) * rim * 1.3;
  } else if (kind > 1.5 && kind < 2.5) {
    // the stage is polished: the film stands on its head in it
    float up = smoothstep(0.7, 0.95, N.y);
    vec3 r = R + vec3(sin(vAt.x * 9.0) * 0.008, 0.0, 0.0);
    add = film(vAt, r, 0.015 + 0.03 * clamp((vAt.z - uScreenZ) * 0.3, 0.0, 1.0)) * uShow * up * (0.16 + 0.75 * pow(1.0 - nv, 2.5));
  } else if (kind > 2.5) add = light * rim * 0.25 + film(vAt, R, 0.09) * uShow * (0.03 + 0.35 * rim);

  float own = 0.0;
  for (int i = 0; i < ${N}; i++) if (abs(vGroup - float(i)) < 0.5) own = uOn[i];
  vec3 shine = base;
  // the lines take the colour they are set to
  if (abs(vGroup - 3.0) < 0.5) shine = uTint[3] * uTint[3] * 0.85 + uTint[3] * 0.12;
  // the bulbs around the sign and the posters run
  if ((abs(vGroup - 8.0) < 0.5 || abs(vGroup - 10.0) < 0.5) && vGlow > 5.0) own *= 0.55 + 0.45 * step(0.0, sin(uTime * 5.0 - floor((vAt.x + vAt.z + 9.0) / 0.22 + 0.5) * 2.0944));
  gl_FragColor = vec4(film(base * light + add + shine * vGlow * own), 1.0);
}`.replace("uniform vec2 uFit;", "uniform vec2 uFit;\nuniform float uRaw;"),
        }),
      );
      // a video comes as it is stored, a picture already as light
      mat.uniforms.uRaw = { value: 1 };
      mat.onBeforeRender = () => {
        mat.uniforms.uRaw.value = u.uFilm.value === still ? 1 : 2.2;
      };

      const P = pack.array("pos");
      const pos = new Float32Array(P.length);
      for (let i = 0; i < P.length; i++) pos[i] = P[i] * meta.unit;
      const index = pack.array("index") as Uint32Array;
      const at = new BufferAttribute(pos, 3);
      const nor = new BufferAttribute(normals(pos, index), 3, true);
      const uv = new BufferAttribute(pack.array("uv") as Uint16Array, 2, true);
      const shine = new BufferAttribute(pack.array("glow") as Uint16Array, 1);
      const wall: Record<string, Mesh> = {};
      for (const p of meta.pieces) {
        const g = new BufferGeometry();
        g.setAttribute("position", at);
        g.setAttribute("normal", nor);
        g.setAttribute("uv", uv);
        g.setAttribute("glow", shine);
        g.setIndex(new BufferAttribute(index.slice(p.i[0], p.i[0] + p.i[1]), 1));
        const mesh = new Mesh(g, mat);
        mesh.matrixAutoUpdate = false;
        mesh.frustumCulled = false;
        group.add(mesh);
        wall[p.n] = mesh;
        if (p.n === "ROOM") continue;
        const n = p.n.slice(5);
        const side = [n === "px" ? 1 : n === "nx" ? -1 : 0, 0, n === "pz" ? 1 : n === "nz" ? -1 : 0] as [number, number, number];
        mesh.userData.centre = p.n === "CEIL" ? new Vector3(0, 5.4, 0) : new Vector3(side[0] * 6.8, 2.9, side[2] * 6.2);
        build.walls!.push({ mesh, kind: p.n === "CEIL" ? "ceil" : "wall", normal: side });
      }
      const on = (x: number, z: number) => (z < -5 ? wall.WALL_nz : z > 5.5 ? wall.WALL_pz : x < -6 ? wall.WALL_nx : x > 6 ? wall.WALL_px : undefined) ?? group;

      const num = (m: Meta["marks"][number], k: string) => Number(m[k]);
      const lens = new Vector3(0, 4.3, 5.5);
      for (const m of meta.marks) {
        const [x, y, z] = m.at;
        if (m.n.startsWith("SEAT_")) build.seats.push({ id: m.n.slice(5), x, z, y: num(m, "y"), yaw: num(m, "yaw") });
        else if (m.n.startsWith("COL_")) build.obstacles.push({ x, z, r: num(m, "r") });
        else if (m.n === "BOUNDS") build.bounds = { minX: num(m, "minX"), maxX: num(m, "maxX"), minZ: num(m, "minZ"), maxZ: num(m, "maxZ") };
        else if (m.n === "SPAWN") build.spawn = { x, z };
        else if (m.n === "TIERS") tiers = { x, z, r: num(m, "r"), step: num(m, "step"), rise: num(m, "rise"), n: num(m, "count"), stage: num(m, "stage"), sh: num(m, "sh"), sw: num(m, "sw") };
        else if (m.n === "BEAM") lens.set(x, y, z);
        else if (m.n === "POPCORN") build.popcorn = { x, y, z, at: { x: num(m, "x"), z: num(m, "z") } };
        else if (m.n === "STAGE") build.stage = { x, z, r: 4, on: (px, pz) => Math.hypot(px - tiers.x, pz - tiers.z) < tiers.stage && Math.abs(px) < tiers.sw };
        else if (m.n === "SCREEN") {
          build.screen = { x, y, z: z + 0.012, w: num(m, "w"), h: num(m, "h"), yaw: num(m, "yaw") };
          u.uScreen.value.set(x, y, num(m, "w") / 2, num(m, "h") / 2);
          u.uScreenZ.value = z;
        } else if (m.n === "SIGN") sign(on(x, z), x, y, z, num(m, "w"), num(m, "h"));
        else if (m.n.startsWith("PIC_")) picture(on(x, z), String(m.g), String(m.f), x, y, z, num(m, "w"), num(m, "h"), num(m, "yaw"));
        else if (m.n.startsWith("SW_")) {
          const id = m.n.slice(3).replace(/[-\d]+$/, "");
          if (isLight(id)) build.switches!.push({ id: id as LightId, x, y, z, r: num(m, "r") });
        }
      }
      catcher();
      beamOf(lens);
      stars(wall.CEIL ?? group);
      groups.forEach((g, i) => (now[i] = off.has(g) ? 0 : 1));
    },
  );

  /** Shadows land on every step and on the stage */
  function catcher() {
    const verts: number[] = [];
    const X = 6.7;
    const n = 40;
    const strip = (y: number, x1: number, front: (x: number) => number, back: (x: number) => number) => {
      for (let i = 0; i < n; i++) {
        const [a, b] = [-x1 + (2 * x1 * i) / n, -x1 + (2 * x1 * (i + 1)) / n];
        verts.push(a, y, back(a), a, y, front(a), b, y, front(b), a, y, back(a), b, y, front(b), b, y, back(b));
      }
    };
    const arc = (r: number) => (x: number) => tiers.z + Math.sqrt(Math.max(0, r * r - x * x));
    const up = 0.012;
    for (let k = 0; k <= tiers.n; k++)
      strip(k * tiers.rise + up, X, k === tiers.n ? () => 6.1 : arc(tiers.r + k * tiers.step), k ? arc(tiers.r + (k - 1) * tiers.step) : () => -5.5);
    strip(tiers.sh + up, tiers.sw, arc(tiers.stage), () => -5.9);
    const g = keep(new BufferGeometry());
    g.setAttribute("position", new BufferAttribute(new Float32Array(verts), 3));
    g.computeVertexNormals();
    const m = new Mesh(g, keep(shade));
    m.receiveShadow = true;
    group.add(m);
  }

  /**
   * The projector's light: walks along the view through the beam and looks up
   * which part of the picture passes there
   */
  function beamOf(lens: Vector3) {
    const s = build.screen!;
    const lo = new Vector3(s.x - s.w / 2, Math.min(s.y - s.h / 2, lens.y - 0.1), s.z + 0.02);
    const hi = new Vector3(s.x + s.w / 2, Math.max(s.y + s.h / 2, lens.y + 0.1), lens.z);
    const g = new BoxGeometry(hi.x - lo.x, hi.y - lo.y, hi.z - lo.z);
    g.translate((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, (lo.z + hi.z) / 2);
    beam = new Mesh(
      g,
      new ShaderMaterial({
        uniforms: { ...u, uOn: { value: 0 }, uLens: { value: lens }, uLo: { value: lo }, uHi: { value: hi } },
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        side: BackSide,
        vertexShader: `varying vec3 vP;\nvoid main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `
uniform sampler2D uSmall;
uniform vec4 uScreen;
uniform vec2 uFit;
uniform vec3 uLens, uLo, uHi;
uniform float uOn, uTime;
varying vec3 vP;
float hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float noise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
void main() {
  vec3 rd = normalize(vP - cameraPosition);
  vec3 inv = 1.0 / (rd + vec3(1e-5));
  vec3 t0 = (uLo - cameraPosition) * inv, t1 = (uHi - cameraPosition) * inv;
  vec3 a = min(t0, t1), b = max(t0, t1);
  float near = max(max(max(a.x, a.y), a.z), 0.0);
  float far = min(min(b.x, b.y), b.z);
  float len = far - near;
  if (len <= 0.0) discard;
  float dt = len / 18.0;
  float t = near + dt * hash(vec3(gl_FragCoord.xy, 1.0));
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 18; i++) {
    vec3 p = cameraPosition + rd * t;
    float k = clamp((p.z - uLens.z) / (uScreen.w * 0.0 + uLo.z - uLens.z), 0.001, 1.0);
    vec2 q = ((p.xy - uLens.xy) / k + uLens.xy - uScreen.xy) / (uScreen.zw * uFit);
    vec2 m = smoothstep(vec2(1.03), vec2(0.82), abs(q));
    float d = m.x * m.y;
    if (d > 0.0) {
      vec3 c = texture2D(uSmall, q * 0.5 + 0.5).rgb;
      c = c * c * 1.5 + 0.10;
      float smoke = 0.55 + 0.75 * noise(p * vec3(1.5, 2.2, 1.0) + vec3(uTime * 0.10, -uTime * 0.05, uTime * 0.16));
      // the light spreads out on its way
      sum += c * d * smoke * (0.05 + 0.55 / (0.35 + k * 7.0));
    }
    t += dt;
  }
  // brighter looking towards the lens
  float to = pow(max(0.0, dot(rd, normalize(uLens - cameraPosition))), 10.0);
  gl_FragColor = vec4(sum * dt * uOn * (0.5 + 0.42 * to), 1.0);
}`,
      }),
    );
    beam.renderOrder = 5;
    beam.visible = false;
    group.add(beam);

    // dust turning in it
    const n = 150;
    const p = new Float32Array(n * 3);
    const r = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const k = 0.08 + 0.8 * Math.random();
      p[i * 3] = lens.x + (s.x + (Math.random() - 0.5) * s.w * 0.9 - lens.x) * k;
      p[i * 3 + 1] = lens.y + (s.y + (Math.random() - 0.5) * s.h * 0.9 - lens.y) * k;
      p[i * 3 + 2] = lens.z + (s.z - lens.z) * k;
      r[i] = Math.random() * 6.28;
    }
    dust = new Points(dots(p, r), sparkle("0.5 + 0.5 * sin(uTime * 0.9 + seed * 3.0)", 0.016, "p += vec3(sin(uTime * 0.21 + seed), sin(uTime * 0.17 + seed * 2.0), cos(uTime * 0.13 + seed)) * 0.16;", "#ffffff"));
    dust.renderOrder = 6;
    dust.visible = false;
    group.add(dust);
  }

  function stars(on: Mesh | Group) {
    const n = 260;
    const p = new Float32Array(n * 3);
    const r = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      p.set([(((i * 0.618034) % 1) - 0.5) * 12.6, 5.86, (((i * 0.7548777) % 1) - 0.5) * 11.2], i * 3);
      r[i] = (i * 1.7) % 6.28;
    }
    const m = sparkle("0.45 + 0.55 * sin(uTime * (0.5 + fract(seed) * 1.6) + seed * 9.0)", 0.052, "", "#fff1d8");
    const s = new Points(dots(p, r), m);
    s.onBeforeRender = () => (m.uniforms.uOn.value = is("stars"));
    s.frustumCulled = false;
    on.add(s);
  }

  function dots(p: Float32Array, r: Float32Array) {
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(p, 3));
    g.setAttribute("aSeed", new BufferAttribute(r, 1));
    return g;
  }

  /** Round points that come and go */
  function sparkle(pulse: string, size: number, move: string, colour: string) {
    return new ShaderMaterial({
      uniforms: { uTime: u.uTime, uOn: { value: 0 }, uColour: { value: new Color(colour) } },
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      vertexShader: /* glsl */ `
attribute float aSeed;
uniform float uTime;
varying float vA;
void main() {
  float seed = aSeed;
  vec3 p = position;
  ${move}
  vA = ${pulse};
  vec4 v = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * v;
  gl_PointSize = clamp(${size.toFixed(3)} * (0.6 + 0.8 * fract(seed * 7.1)) * 1500.0 / -v.z, 1.5, 26.0);
}`,
      fragmentShader: /* glsl */ `
uniform float uOn;
uniform vec3 uColour;
varying float vA;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  gl_FragColor = vec4(uColour * (smoothstep(0.42, 0.18, d) + 0.35 * smoothstep(1.0, 0.0, d)) * vA * uOn, 1.0);
}`,
    });
  }

  function picture(parent: Group | Mesh, g: string, f: string, x: number, y: number, z: number, w: number, h: number, yaw: number) {
    const name = f.startsWith("menu") ? (f === "menu1" ? "menu0" : "menu1") : `poster${f.slice(1)}`;
    const mat = keep(new MeshBasicMaterial({ color: "#000", toneMapped: false }));
    void image(name, true, true).then((t) => {
      mat.map = t;
      mat.needsUpdate = true;
    });
    const m = new Mesh(new PlaneGeometry(w, h), mat);
    m.position.set(x, y, z).add(new Vector3(Math.sin(yaw) * 0.004, 0, Math.cos(yaw) * 0.004));
    m.rotation.y = yaw;
    parent.add(m);
    pictures.push({ g, mat });
  }

  /** The channel's name, in letters on the marquee */
  function sign(parent: Group | Mesh, x: number, y: number, z: number, w: number, h: number) {
    const canvas = document.createElement("canvas");
    canvas.width = 1280;
    canvas.height = Math.round((1280 * h) / w);
    const tex = keep(new CanvasTexture(canvas));
    tex.colorSpace = SRGBColorSpace;
    tex.anisotropy = 4;
    const mat = keep(new MeshBasicMaterial({ map: tex, toneMapped: false }));
    const plate = new Mesh(new PlaneGeometry(w, h), mat);
    plate.position.set(x, y, z + 0.004);
    parent.add(plate);
    pictures.push({ g: "signs", mat });
    build.switches!.push({ id: "signs", x, y, z, r: 0.5 });
    build.setSign = (text) => {
      const c = canvas.getContext("2d")!;
      const [W, H] = [canvas.width, canvas.height];
      c.fillStyle = "#fff3dd";
      c.fillRect(0, 0, W, H);
      // rails the letters stand on
      c.fillStyle = "rgba(125,15,39,.16)";
      c.fillRect(0, H * 0.13, W, 3);
      c.fillRect(0, H * 0.87, W, 3);
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillStyle = "#b3203f";
      const s = text.toLocaleUpperCase();
      let size = H * 0.72;
      const font = () => (c.font = `900 ${size}px "Inter", "Nunito", system-ui, sans-serif`);
      // not in the type library yet, and older browsers just leave it out
      (c as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = "10px";
      font();
      while (size > 20 && c.measureText(s).width > W * 0.93) {
        size -= 3;
        font();
      }
      c.fillText(s, W / 2 + 5, H / 2 + size * 0.04);
      tex.needsUpdate = true;
    };
  }

  return build;
}

/** Smooth normals, across the cuts in the atlas but not around real edges */
function normals(pos: Float32Array, index: Uint32Array) {
  const count = pos.length / 3;
  const face = new Float32Array(index.length);
  const ids = new Uint32Array(count);
  const seen = new Map<string, number>();
  for (let i = 0; i < count; i++) {
    const k = `${Math.round(pos[i * 3] * 2000)},${Math.round(pos[i * 3 + 1] * 2000)},${Math.round(pos[i * 3 + 2] * 2000)}`;
    const id = seen.get(k) ?? seen.size;
    seen.set(k, id);
    ids[i] = id;
  }
  const sum = new Float32Array(seen.size * 3);
  for (let f = 0; f < index.length; f += 3) {
    const [a, b, c] = [index[f] * 3, index[f + 1] * 3, index[f + 2] * 3];
    const [ux, uy, uz] = [pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]];
    const [vx, vy, vz] = [pos[c] - pos[a], pos[c + 1] - pos[a + 1], pos[c + 2] - pos[a + 2]];
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    for (let k = 0; k < 3; k++) {
      face[f + k] = n[k];
      for (const v of [index[f], index[f + 1], index[f + 2]]) sum[ids[v] * 3 + k] += n[k];
    }
  }
  const out = new Int8Array(count * 3);
  for (let f = 0; f < index.length; f += 3) {
    const l = Math.hypot(face[f], face[f + 1], face[f + 2]) || 1;
    for (const v of [index[f], index[f + 1], index[f + 2]]) {
      const s = ids[v] * 3;
      const m = Math.hypot(sum[s], sum[s + 1], sum[s + 2]) || 1;
      const same = (sum[s] * face[f] + sum[s + 1] * face[f + 1] + sum[s + 2] * face[f + 2]) / (m * l);
      for (let k = 0; k < 3; k++) out[v * 3 + k] = Math.round(127 * (same > 0.5 ? sum[s + k] / m : face[f + k] / l));
    }
  }
  return out;
}

const SOFT = new Color("#fff4ea");
const WARM = new Color("#ffe6cf");
const DAY = new Color("#2a1638");
const DARK = new Color("#0b0612");
