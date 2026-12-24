import {
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  LinearFilter,
  type Material,
  Mesh,
  MeshStandardMaterial,
  NoColorSpace,
  PlaneGeometry,
  ShaderMaterial,
  ShadowMaterial,
  SphereGeometry,
  SRGBColorSpace,
  TextureLoader,
  Vector3,
} from "three";

import { COMMON, type Meta } from "./club";
import { loadPack } from "./pack";
import type { RoomBuild } from "./rooms";

/**
 * The Gangio Game Room (art/rooms/build_gameroom.py):
 * Baked in Blender with lightmaps for room, night, cove, and table lamps.
 * Unlocked via the Lounge door for Level 1+ boosted servers.
 */
export function gameRoom(): RoomBuild {
  const group = new Group();
  const trash: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T) => (trash.push(x), x);

  const now = new Float32Array(4).fill(1);
  const goal = new Float32Array(4).fill(1);
  const tints = Array.from({ length: 4 }, () => new Color("#ffffff"));

  // Live lights for the characters & dynamic ping-pong ball/paddles
  const hemi = new HemisphereLight("#f2eaff", "#483068", 1.55);
  const key = new DirectionalLight("#fff0dd", 1.55);
  key.position.set(3, 9, 5);
  key.castShadow = true;
  const detail = window.matchMedia?.("(pointer: coarse)").matches ? 1024 : 2048;
  key.shadow.mapSize.set(detail, detail);
  Object.assign(key.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 0.5, far: 30 });
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  key.shadow.radius = detail / 512;
  group.add(hemi, key);
  const shade = new ShadowMaterial({ opacity: 0.28, color: "#191028" });

  // Dynamic ping-pong ball & paddles positioned over the baked table
  const ppGroup = new Group();
  ppGroup.position.set(3.9, 0, -1.2);
  const ppMat = (color: string, emissive?: string) =>
    keep(new MeshStandardMaterial({ color, roughness: 0.35, ...(emissive ? { emissive, emissiveIntensity: 0.3 } : {}) }));
  const ppBall = new Mesh(keep(new SphereGeometry(0.032, 12, 12)), ppMat("#ff9a2e", "#ff9a2e"));
  ppBall.position.set(0, 0.92, 0);
  const padGeo = keep(new CylinderGeometry(0.11, 0.11, 0.02, 16));
  const padN = new Mesh(padGeo, ppMat("#e5484d"));
  padN.rotation.x = Math.PI / 2;
  padN.position.set(0, 0.88, -1.15);
  const padS = new Mesh(padGeo, ppMat("#241b30"));
  padS.rotation.x = Math.PI / 2;
  padS.position.set(0, 0.88, 1.15);
  ppGroup.add(ppBall, padN, padS);
  group.add(ppGroup);

  let ppActive = false;
  let ppState = { bx: 0, bz: 0, by: 0.92, pxN: 0, pxS: 0 };

  const build: RoomBuild = {
    group,
    bounds: { minX: -6.2, maxX: 6.2, minZ: -4.8, maxZ: 4.8 },
    obstacles: [],
    seats: [],
    spawn: { x: -3.2, z: 3.4 },
    background: new Color("#191228"),
    walls: [],
    brightness: 1,
    stations: {},
    setPingPong(active: boolean, bx: number, by: number, bz: number, pxN: number, pxS: number) {
      ppActive = active;
      ppState = { bx, by, bz, pxN, pxS };
    },
    update(_dt, time) {
      if (ppActive) {
        ppBall.position.set(ppState.bx, ppState.by, ppState.bz);
        padN.position.x = ppState.pxN;
        padS.position.x = ppState.pxS;
      } else {
        const u = (time * 1.4) % 2;
        const t = u < 1 ? u : 2 - u;
        const x = Math.sin(time * 1.9) * 0.42;
        const z = -1.02 + t * 2.04;
        const arc = Math.abs(Math.sin(t * Math.PI)) * 0.24;
        ppBall.position.set(x, 0.81 + arc, z);
        padN.position.x = Math.sin(time * 1.9 - 0.5) * 0.35;
        padS.position.x = Math.sin(time * 1.9 + 0.5) * 0.35;
      }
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

  const image = (name: string, srgb = false) =>
    new TextureLoader().loadAsync(`/rooms/gameroom-${name}.webp`).then((t) => {
      t.flipY = false;
      t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
      t.generateMipmaps = false;
      t.minFilter = LinearFilter;
      return keep(t);
    });

  build.ready = Promise.all([
    loadPack<Meta>("/rooms/gameroom.bin"),
    image("albedo", true),
    image("room"),
    image("mask0"),
  ]).then(([pack, albedo, room, mask0]) => {
    const { meta } = pack;
    const groups = meta.groups;
    groups.forEach((g, i) => {
      if (i < tints.length) tints[i].set(meta.colour[g] ?? "#ffffff");
    });

    const mat = keep(
      new ShaderMaterial({
        uniforms: {
          uAlbedo: { value: albedo },
          uRoom: { value: room },
          uMask0: { value: mask0 },
          uOn: { value: now },
          uTint: { value: tints },
          uGain: { value: groups.map((g) => meta.gain?.[g] ?? 1) },
        },
        vertexShader: /* glsl */ `
attribute float glow;
varying vec2 vUv;
varying float vGroup;
varying float vGlow;
void main() {
  vUv = uv;
  vGroup = floor(glow / 1000.0) - 1.0;
  vGlow = mod(glow, 1000.0) / 100.0;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
        fragmentShader: /* glsl */ `
uniform sampler2D uAlbedo;
uniform sampler2D uRoom;
uniform sampler2D uMask0;
uniform float uOn[4];
uniform vec3 uTint[4];
uniform float uGain[4];
varying vec2 vUv;
varying float vGroup;
varying float vGlow;
${COMMON}
vec3 sq(vec3 v) { return v * v * 4.0; }
void main() {
  vec3 base = texture2D(uAlbedo, vUv).rgb;
  vec3 a = sq(texture2D(uMask0, vUv).rgb);
  vec3 light = sq(texture2D(uRoom, vUv).rgb) * (uOn[0] * uGain[0])
    + uTint[1] * (a.r * uOn[1] * uGain[1])
    + uTint[2] * (a.g * uOn[2] * uGain[2])
    + uTint[3] * (a.b * uOn[3] * uGain[3]);
  float own = 0.0;
  for (int i = 0; i < 4; i++) if (abs(vGroup - float(i)) < 0.5) own = uOn[i];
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
      mesh.matrixAutoUpdate = false;
      mesh.frustumCulled = false;
      group.add(mesh);
      if (p.n === "ROOM") continue;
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
      if (p.n === "CEIL") mesh.userData.centre.y = 3.5;
      build.walls!.push({
        mesh,
        kind: p.n === "CEIL" ? "ceil" : "wall",
        normal: [n === "px" ? 1 : n === "nx" ? -1 : 0, 0, n === "pz" ? 1 : n === "nz" ? -1 : 0],
      });
    }

    const num = (m: Meta["marks"][number], k: string) => Number(m[k]);
    for (const m of meta.marks) {
      const [x, , z] = m.at;
      if (m.n.startsWith("SEAT_")) build.seats.push({ id: m.n.slice(5), x, z, y: num(m, "y"), yaw: num(m, "yaw") });
      else if (m.n.startsWith("COL_")) build.obstacles.push({ x, z, r: num(m, "r") });
      else if (m.n === "BOUNDS") build.bounds = { minX: num(m, "minX"), maxX: num(m, "maxX"), minZ: num(m, "minZ"), maxZ: num(m, "maxZ") };
      else if (m.n === "SPAWN") build.spawn = { x, z };
      else if (m.n === "DOOR") build.door = { x, z, to: String(m.to) as "lounge" | "gameroom" };
      else if (m.n === "CHESS") build.stations!.chess = { x, z, r: num(m, "r") };
      else if (m.n === "OKEY") build.stations!.okey = { x, z, r: num(m, "r") };
      else if (m.n === "PINGPONG") {
        build.stations!.pingpong = { x, z, r: num(m, "r") };
        ppGroup.position.set(x, 0, z);
      }
    }

    const catcher = new Mesh(keep(new PlaneGeometry(14, 11)), keep(shade));
    catcher.rotation.x = -Math.PI / 2;
    catcher.position.y = 0.015;
    catcher.receiveShadow = true;
    group.add(catcher);
    now.set(goal);
  });

  return build;
}
