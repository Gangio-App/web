import {
  AmbientLight,
  CanvasTexture,
  Color,
  DirectionalLight,
  Fog,
  Group,
  HemisphereLight,
  type Material,
  Mesh,
  MeshBasicMaterial,
  type Object3D,
  PlaneGeometry,
  ShadowMaterial,
  SRGBColorSpace,
  type Texture,
  TextureLoader,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

import type { RoomBuild } from "./rooms";

/**
 * Rooms modelled in Blender (art/rooms in the repo root). The lighting is
 * baked into one texture atlas, so every surface is a plain textured mesh and
 * the room costs almost nothing to draw. Characters get live lights and a
 * shadow catcher on the floor.
 *
 * Gameplay spots come from empties in the GLB (see art/rooms/roomkit.py):
 * SEAT_*, COL_*, BOUNDS, SPAWN, SCREEN, SIGN, STAGE.
 */
export interface GlbRoomLook {
  /** Lifts a dark bake; 1 leaves it as it is */
  bright?: number;
  background: string;
  fog?: { color: string; near: number; far: number };
  /** Live lights for the characters */
  hemi: [sky: string, ground: string, intensity: number];
  key: { color: string; intensity: number; from: [number, number, number] };
  /** Painted on SKY_* planes (unbaked backdrops) */
  sky?: "city";
}

export function glbRoom(file: string, look: GlbRoomLook): RoomBuild {
  const group = new Group();
  const disposables: { dispose(): void }[] = [];
  const track = <T extends { dispose(): void }>(x: T) => (disposables.push(x), x);

  group.add(new HemisphereLight(look.hemi[0], look.hemi[1], look.hemi[2]));
  group.add(new AmbientLight("#ffffff", 0.15));
  const key = new DirectionalLight(look.key.color, look.key.intensity);
  key.position.set(...look.key.from);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 0.5, far: 40 });
  key.shadow.bias = -0.0004;
  key.shadow.radius = 4;
  group.add(key);

  const build: RoomBuild = {
    group,
    bounds: { minX: -6, maxX: 6, minZ: -5, maxZ: 5 },
    obstacles: [],
    seats: [],
    spawn: { x: 0, z: 2 },
    background: new Color(look.background),
    fog: look.fog ? new Fog(look.fog.color, look.fog.near, look.fog.far) : undefined,
    walls: [],
    update() {},
    dispose() {
      disposables.forEach((d) => d.dispose());
      group.traverse((o) => {
        const m = o as Mesh;
        if (m.isMesh) {
          m.geometry.dispose();
          (Array.isArray(m.material) ? m.material : [m.material]).forEach((x: Material) => x.dispose());
        }
      });
    },
  };

  const base = `/rooms/${file}`;
  build.ready = Promise.all([
    new GLTFLoader().loadAsync(`${base}.glb`),
    new TextureLoader().loadAsync(`${base}.webp`),
  ]).then(([gltf, atlas]) => {
    atlas.flipY = false;
    atlas.colorSpace = SRGBColorSpace;
    atlas.anisotropy = 8;
    track(atlas);
    const baked = track(new MeshBasicMaterial({ map: atlas, toneMapped: false }));
    baked.color.setScalar(look.bright ?? 1);
    const skyTex = look.sky === "city" ? track(cityTexture()) : undefined;

    const markers: Object3D[] = [];
    gltf.scene.traverse((o) => {
      const m = o as Mesh;
      if (m.isMesh) {
        if (o.name.startsWith("SKY")) {
          m.material = new MeshBasicMaterial({ map: skyTex, color: skyTex ? "#ffffff" : look.background, toneMapped: false, fog: false });
        } else {
          m.material = baked;
        }
        m.castShadow = false;
        m.receiveShadow = false;
        m.matrixAutoUpdate = false;
        m.updateMatrix();
        if (o.name.startsWith("WALL_") || o.name === "CEIL") {
          const n = o.name.slice(5);
          build.walls!.push({
            mesh: m,
            kind: o.name === "CEIL" ? "ceil" : "wall",
            normal: [n === "px" ? 1 : n === "nx" ? -1 : 0, 0, n === "pz" ? 1 : n === "nz" ? -1 : 0],
          });
        }
      } else if (o.name && o.name !== "Scene" && Object.keys(o.userData).length) markers.push(o);
    });

    const tiers: { minX: number; maxX: number; minZ: number; maxZ: number; h: number }[] = [];
    for (const o of markers) {
      const d = o.userData as Record<string, number>;
      const { x, y, z } = o.position;
      const name = o.name;
      if (name.startsWith("SEAT_")) build.seats.push({ id: name.slice(5), x, z, y: d.y, yaw: d.yaw });
      else if (name.startsWith("COL_")) build.obstacles.push({ x, z, r: d.r });
      else if (name === "BOUNDS") build.bounds = { minX: d.minX, maxX: d.maxX, minZ: d.minZ, maxZ: d.maxZ };
      else if (name === "SCREEN") build.screen = { x, y, z, w: d.w, h: d.h, yaw: d.yaw };
      else if (name === "SIGN") build.sign = { x, y, z, w: d.w, h: d.h, yaw: d.yaw };
      else if (name === "STAGE") build.stage = { x, z, r: d.r };
      else if (name.startsWith("TIER_")) tiers.push({ minX: d.minX, maxX: d.maxX, minZ: d.minZ, maxZ: d.maxZ, h: d.h });
    }
    if (tiers.length)
      build.heightAt = (px, pz) => {
        let h = 0;
        for (const t of tiers) if (px >= t.minX && px <= t.maxX && pz >= t.minZ && pz <= t.maxZ) h = Math.max(h, t.h);
        return h;
      };
    // SPAWN carries no extras
    const spawn = gltf.scene.getObjectByName("SPAWN");
    if (spawn) build.spawn = { x: spawn.position.x, z: spawn.position.z };

    group.add(gltf.scene);

    // characters' shadows land on the baked floor
    const b = build.bounds;
    const catcher = new Mesh(
      track(new PlaneGeometry(b.maxX - b.minX + 2, b.maxZ - b.minZ + 2)),
      track(new ShadowMaterial({ opacity: 0.35 })),
    );
    catcher.rotation.x = -Math.PI / 2;
    catcher.position.set((b.minX + b.maxX) / 2, 0.004, (b.minZ + b.maxZ) / 2);
    catcher.receiveShadow = true;
    group.add(catcher);

    // the channel name, glowing over the sign plate
    if (build.sign) {
      const s = build.sign;
      const canvas = document.createElement("canvas");
      canvas.width = 1024;
      canvas.height = Math.round((1024 * s.h) / s.w);
      const tex = track(new CanvasTexture(canvas));
      tex.colorSpace = SRGBColorSpace;
      const plate = new Mesh(
        track(new PlaneGeometry(s.w, s.h)),
        track(new MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, depthWrite: false })),
      );
      plate.position.set(s.x, s.y, s.z);
      plate.rotation.y = s.yaw;
      group.add(plate);
      build.setSign = (text) => drawNeon(canvas, tex, text);
    }
  });
  return build;
}

/** Neon lettering, sized to fit */
function drawNeon(canvas: HTMLCanvasElement, tex: Texture, text: string) {
  const c = canvas.getContext("2d")!;
  const W = canvas.width;
  const H = canvas.height;
  c.clearRect(0, 0, W, H);
  c.textAlign = "center";
  c.textBaseline = "middle";
  let size = H * 0.72;
  const font = (px: number) => `800 ${px}px system-ui, "Segoe UI", sans-serif`;
  c.font = font(size);
  while (size > 24 && c.measureText(text).width > W * 0.9) {
    size -= 4;
    c.font = font(size);
  }
  for (const [blur, color] of [
    [H * 0.35, "rgba(167,123,255,0.9)"],
    [H * 0.12, "rgba(200,170,255,1)"],
  ] as const) {
    c.shadowColor = color;
    c.shadowBlur = blur;
    c.fillStyle = "#f4eeff";
    c.fillText(text, W / 2, H / 2 + size * 0.04);
  }
  c.shadowBlur = 0;
  c.fillStyle = "#ffffff";
  c.fillText(text, W / 2, H / 2 + size * 0.04);
  tex.needsUpdate = true;
}

/** Night skyline for SKY_* planes: gradient, towers, lit windows */
function cityTexture() {
  const W = 2048;
  const H = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext("2d")!;
  const sky = c.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, "#070818");
  sky.addColorStop(0.55, "#1c1640");
  sky.addColorStop(1, "#5a2f6e");
  c.fillStyle = sky;
  c.fillRect(0, 0, W, H);
  // stars
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  c.fillStyle = "rgba(255,255,255,0.7)";
  for (let i = 0; i < 220; i++) c.fillRect(rnd() * W, rnd() * H * 0.45, 1.5, 1.5);
  // moon
  c.fillStyle = "#f3efe0";
  c.shadowColor = "#cfd8ff";
  c.shadowBlur = 40;
  c.beginPath();
  c.arc(W * 0.78, H * 0.18, 34, 0, Math.PI * 2);
  c.fill();
  c.shadowBlur = 0;
  // three layers of towers, far to near
  for (const [layer, shade, lit] of [
    [0, "#1a1736", 0.18],
    [1, "#141129", 0.28],
    [2, "#0c0a1a", 0.4],
  ] as const) {
    let x = -20;
    while (x < W) {
      const w = 50 + rnd() * (90 + layer * 40);
      const h = H * (0.18 + rnd() * (0.32 + layer * 0.1));
      const top = H - h;
      c.fillStyle = shade;
      c.fillRect(x, top, w, h);
      if (rnd() < 0.25) c.fillRect(x + w * 0.4, top - 30, 4, 30); // antenna
      for (let y = top + 10; y < H - 8; y += 14 + layer * 2)
        for (let xx = x + 6; xx < x + w - 8; xx += 11 + layer * 2)
          if (rnd() < lit) {
            c.fillStyle = rnd() < 0.8 ? "#ffd98a" : "#8fd3ff";
            c.globalAlpha = 0.5 + rnd() * 0.5;
            c.fillRect(xx, y, 5 + layer, 7 + layer);
            c.globalAlpha = 1;
          }
      x += w + rnd() * 12;
    }
  }
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}
