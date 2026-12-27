import { GenesisWings } from "./genesisWings";
import {
  AnimationAction,
  AnimationClip,
  AnimationMixer,
  Bone,
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  LoopOnce,
  LoopRepeat,
  Matrix4,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Object3D,
  Quaternion,
  QuaternionKeyframeTrack,
  Skeleton,
  SkinnedMesh,
  type Texture,
  Vector3,
  Vector4,
  VectorKeyframeTrack,
} from "three";

import { Character, G, shadowMaterial } from "./character";
import { EmoteFx } from "./emotes";
import { FACE_BOX, faceTexture } from "./face";
import { COSTUMES } from "./outfit";
import { type Pack, loadPack } from "./pack";
import { Popcorn } from "./popcorn";
import type { Anim, Outfit } from "./types";

/**
 * The Gangio chibi (art/characters/v5). One file holds every outfit part, all
 * bound to the same bones. A character is put together from the chosen parts
 * into a single mesh: coloured, with the hair under a hat and the skin under
 * the clothes left out, so nothing can poke through.
 */

/** Clips the engine plays on top of what people pick */
export type Clip = Anim | "jump_sit" | "hop_off";

/** What the room engine needs from a character, procedural or modelled */
export interface RoomCharacter {
  readonly root: Object3D;
  outfit: Outfit;
  setOutfit(o: Outfit): void;
  /** `lift`: how much of the way up to the seat, 0 to 1, while hopping on or off */
  update(dt: number, anim: Clip, speaking: number, seatY?: number, lift?: number): void;
  /** Put away what they carry (while playing) */
  handsFree?(on: boolean): void;
  /** Carry a bucket of popcorn, and eat from it */
  snack?(on: boolean): void;
  readonly headTop: number;
  /** The face is drawn a moment after the rest */
  readonly ready?: Promise<unknown>;
  /** Eye height, for first person */
  readonly eye?: number;
  /** World position of the right hand */
  hand?(to: Vector3): Vector3;
  dispose(): void;
}

/** The model is 0.95 units tall; in the room a character is about 1.4 m */
export const SCALE = 1.5;
/** Seat height the "sit" clip was made for */
const SIT_SEAT = 0.24 * SCALE;
/** Length of the hops, in seconds, and when they leave and land */
export const HOPS = { jump_sit: { s: 1.12, from: 0.28, to: 0.72 }, hop_off: { s: 0.7, from: 0.16, to: 0.42 } } as const;

interface Meta {
  bones: { n: string; p: number; at: [number, number, number] }[];
  /** g: first vertex, count, colour, roughness, glow, opacity, [tint, how bright] */
  parts: { n: string; v: [number, number]; i: [number, number]; g: [number, number, string, number, number, number, string?, number?][] }[];
  clips: { n: string; s: number; f: [number, number] }[];
  fps: number;
  unit: number;
}

let pack: Pack<Meta> | undefined;
let clips: AnimationClip[] = [];
const HELD = new Map<string, Quaternion>();
/** These are long, so the arm leans them away from the hair */
export const LONG = ["balloon", "wand", "glowstick", "lollipop", "katana", "guitar"];
let loading: Promise<void> | undefined;

/** Load the model once; rooms wait for this before placing people */
export function loadChibi() {
  loading ??= loadPack<Meta>("/rooms/chibi2.bin")
    .then((p) => {
      const rot = p.array("rot");
      const hips = p.array("hips");
      const { bones, fps, unit } = p.meta;
      const n = bones.length;
      clips = p.meta.clips.map((c) => {
        const [first, count] = c.f;
        const times = Float32Array.from({ length: count }, (_, i) => Math.min(c.s, i / fps));
        const tracks = bones.map((b, j) => {
          const q = new Float32Array(count * 4);
          for (let f = 0; f < count; f++) for (let k = 0; k < 4; k++) q[f * 4 + k] = rot[((first + f) * n + j) * 4 + k] / 32767;
          if (c.n.startsWith("held")) HELD.set(`${c.n}.${b.n}`, new Quaternion(q[0], q[1], q[2], q[3]).normalize());
          return new QuaternionKeyframeTrack(`${b.n}.quaternion`, times as never, q as never);
        });
        const at = bones[0].at;
        const pos = new Float32Array(count * 3);
        for (let f = 0; f < count; f++) for (let k = 0; k < 3; k++) pos[f * 3 + k] = at[k] + hips[(first + f) * 3 + k] * unit;
        return new AnimationClip(c.n, c.s || -1, [...tracks, new VectorKeyframeTrack(`${bones[0].n}.position`, times as never, pos as never)]);
      });
      pack = p;
    })
    .catch((err) => console.warn("[room] character model failed, using simple characters", err));
  return loading;
}

/** The modelled character when it has loaded, otherwise the simple one */
export function makeCharacter(outfit: Outfit): RoomCharacter {
  return pack ? new ChibiCharacter(outfit) : new Character(outfit);
}

/** Just the head, standing still, for a portrait. Nothing when the model didn't load */
export function makeHead(outfit: Outfit) {
  return pack ? new ChibiCharacter(outfit, true) : undefined;
}

// ---------- which skin and hair stays hidden ----------

type Test = (x: number, y: number, z: number) => boolean;
const SHOULDER = [0.096, 0.374];
const ARM = [0.16, -0.112];
const ARM2 = ARM[0] ** 2 + ARM[1] ** 2;

/** Costumes with gloves: no skin on the arms at all */
const GLOVES = ["astro", "knight", "samurai", "racer", "ninja"];
/** Costumes with something on the back already */
const BACK = ["samurai", "ninja", "viking"];
/** Hats that cover the whole head: no hair or beard comes out, some bring a little of their own */
export const FULL = ["racer", "ninja"];
/** Hair that is only on top. A fedora would hide all but a stray patch of it, so neatly combed hair shows instead */
const TOP_HAIR = ["short", "fade", "slick", "manbun", "mohawk"];
/** How far a chain moves out to lie on this top; on other costumes there is no room for one */
export const NECK: Record<string, number> = { tee: 0, tank: -0.004, sweater: 0.003, hoodie: 0.008, jacket: 0.021, suit: 0.007, sailor: 0.016, bunny: 0.004, frog: 0.007, witch: 0.026 };

/** Skin under the clothes. Sleeve and leg lengths follow the models */
function covered(o: Outfit): Test {
  const costume = COSTUMES.includes(o.top);
  const sleeve = o.top === "tank" ? -1 : ["tee", "bunny", "viking"].includes(o.top) ? 0.42 : GLOVES.includes(o.top) ? 9 : 0.8;
  const bare = costume ? ["sailor", "bunny", "witch"].includes(o.top) : o.bottom === "skirt";
  const cuff = costume ? 0.09 : o.bottom === "shorts" ? 0.155 : 0.1;
  return (x, y) => {
    const ax = Math.abs(x);
    if (y < 0.055) return true;
    const t = ((ax - SHOULDER[0]) * ARM[0] + (y - SHOULDER[1]) * ARM[1]) / ARM2;
    if (ax > 0.1 && y > 0.17) return t < sleeve;
    if (y > 0.225) return y < 0.41 && (o.top !== "tank" || ax < 0.07);
    return !bare && y > cuff;
  };
}

/** Hair under a hat */
function underHat(hat: string): { test: Test; any: boolean } | undefined {
  if (hat === "cap" || hat === "beanie") return { test: (_x, y, z) => y - 0.8 + (0.22 - z) * 0.32 > 0.005, any: false };
  if (hat === "witch") return { test: (_x, y) => y > 0.885, any: false };
  /** Further than g from the head */
  const out = (g: number, x: number, y: number, z: number) => (x / (0.282 + g)) ** 2 + (z / (0.246 + g)) ** 2 + ((y - 0.655) / (0.25 + g)) ** 2 > 1;
  if (hat === "frog" || hat === "astro") return { test: (x, y, z) => out(0.05, x, y, z) && y > 0.45, any: true };
  if (hat === "samurai") return { test: (x, y, z) => y > 0.8 || (y > (z < 0.1 ? 0.54 : 0.74) && out(0.045, x, y, z)), any: true };
  if (hat === "viking") return { test: (x, y, z) => y > 0.8 || (y > 0.765 && out(0.055, x, y, z)), any: true };
  if (hat === "mafia") return { test: (x, y) => y > 0.785 - x * 0.12, any: true };
  if (FULL.includes(hat)) return { test: () => true, any: true };
  return undefined;
}

// ---------- the character ----------

/** Adds per-vertex roughness and glow, the drawn face with its stubble, and cloth that waves */
const NOISE = `float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = smoothstep(0.0, 1.0, fract(p));
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}`;

function surface(mat: MeshStandardMaterial, u: Record<string, { value: unknown }>, face: boolean) {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 surf;\nvarying vec3 vSurf;\nvarying vec3 vRest;\nuniform float uTime;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
vSurf = surf;
vRest = position;
${
  face
    ? `float flow = max(0.0, -surf.z);
transformed += flow * vec3(0.0, sin(uTime * 5.2 - position.x * 13.0) * 0.042, cos(uTime * 4.1 - position.x * 10.0) * 0.034);`
    : ""
}`);
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vSurf;\nvarying vec3 vRest;\n${face ? "uniform sampler2D uFace;\nuniform float uBlink;\nuniform float uTalk;\nuniform vec4 uStubble;\n" + NOISE : ""}`)
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
${
  face
    ? `if (vSurf.z > 0.5 && vRest.z > 0.02) {
  vec2 px = vec2((vRest.x + 0.3) / 0.6, 1.0 - (vRest.y - 0.36) / 0.6) * 2048.0;
  vec2 c = (px - vec2(${FACE_BOX.x}.0, ${FACE_BOX.y}.0)) / vec2(${FACE_BOX.w}.0, ${FACE_BOX.h}.0);
  if (c.x > 0.0 && c.x < 1.0 && c.y > 0.003 && c.y < 0.997) {
    float row = px.y > 1368.0 && abs(px.x - 1024.0) < 120.0 ? 2.0 * step(0.5, uTalk) : uBlink;
    diffuseColor.rgb = texture2D(uFace, vec2(c.x, (row + c.y) / 3.0)).rgb;
  }
  if (uStubble.a > 0.0) {
    float ax = abs(vRest.x);
    float line = 0.541 + 0.124 * pow(clamp((ax - 0.15) / 0.15, 0.0, 1.0), 1.7);
    float a = smoothstep(0.0, 0.03, line - vRest.y);
    a *= smoothstep(0.75, 1.35, length(vec2(vRest.x / 0.05, (vRest.y - 0.548) / 0.018)));
    a = max(a, 0.9 * smoothstep(1.35, 0.35, length(vec2(vRest.x / 0.062, (vRest.y - 0.5685 + ax * 0.12) / 0.0085))));
    // dots up close, an even shade from further away
    float dots = smoothstep(0.38, 0.68, mix(noise(vRest.xy * 640.0), 0.5, clamp(fwidth(vRest.y) * 700.0, 0.0, 1.0)));
    diffuseColor.rgb = mix(diffuseColor.rgb, uStubble.rgb, a * smoothstep(-0.02, 0.07, vRest.z) * uStubble.a * (0.24 + 0.36 * dots));
  }
}`
    : ""
}`,
      )
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = vSurf.x;")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += diffuseColor.rgb * vSurf.y;");
  };
  mat.customProgramCacheKey = () => (face ? "chibi" : "chibi-glass");
}

class ChibiCharacter implements RoomCharacter {
  private wings?: GenesisWings;
  readonly root = new Group();
  private model = new Group();
  private bones: Bone[];
  private skeleton: Skeleton;
  private mixer: AnimationMixer;
  private actions = new Map<string, AnimationAction>();
  private current?: AnimationAction;
  private currentName = "";
  private uniforms = { uFace: { value: undefined as unknown as Texture }, uBlink: { value: 0 }, uTalk: { value: 0 }, uTime: { value: 0 }, uStubble: { value: new Vector4() } };
  private skin = new MeshStandardMaterial({ vertexColors: true });
  private glass = new MeshPhysicalMaterial({ vertexColors: true, transparent: true, depthWrite: false });
  private meshes: SkinnedMesh[] = [];
  private talk = 0;
  private blink = 2 + Math.random() * 3;
  private carry = 0;
  private free = false;
  private popcorn?: Popcorn;
  private emoteFx?: EmoteFx;
  private hatTop = 0;
  outfit!: Outfit;

  constructor(
    outfit: Outfit,
    private headOnly = false,
  ) {
    const { bones } = pack!.meta;
    this.bones = bones.map((b) => {
      const o = new Bone();
      o.name = b.n;
      const p = b.p >= 0 ? bones[b.p].at : [0, 0, 0];
      o.position.set(b.at[0] - p[0], b.at[1] - p[1], b.at[2] - p[2]);
      return o;
    });
    bones.forEach((b, i) => (b.p >= 0 ? this.bones[b.p] : this.model).add(this.bones[i]));
    this.skeleton = new Skeleton(
      this.bones,
      bones.map((b) => new Matrix4().makeTranslation(-b.at[0], -b.at[1], -b.at[2])),
    );
    this.model.scale.setScalar(SCALE);
    const shadow = new Mesh(G.shadow, shadowMaterial());
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.042;
    shadow.renderOrder = -1;
    this.root.add(this.model);
    if (!headOnly) this.root.add(shadow);
    surface(this.skin, this.uniforms, true);
    surface(this.glass, {}, false);

    this.mixer = new AnimationMixer(this.model);
    for (const clip of clips) {
      const a = this.mixer.clipAction(clip);
      if (clip.name in HOPS || clip.name === "shoot" || clip.name === "samurai_slash" || clip.name === "ninja_vanish" || clip.name === "ottoman_salute") {
        a.setLoop(LoopOnce, 1);
        a.clampWhenFinished = true;
      } else a.setLoop(LoopRepeat, Infinity);
      this.actions.set(clip.name, a);
    }
    if (!headOnly) {
      this.play("idle");
      this.mixer.update(Math.random() * 3);
    }
    this.setOutfit(outfit);
  }

  setOutfit(o: Outfit) {
    if (!this.headOnly && o.extra === "genesis_wings") {
      this.wings ??= new GenesisWings(this.bones.find(b => b.name === "chest")!);
    } else {
      this.wings?.dispose();
      this.wings = undefined;
    }
    this.outfit = o;
    this.build();
    this.uniforms.uFace.value?.dispose();
    this.uniforms.uFace.value = faceTexture(o);
    const { r, g, b } = new Color(o.hairColor).lerp(new Color("#241815"), 0.65);
    this.uniforms.uStubble.value.set(r, g, b, o.beard === "stubble" ? 1 : 0);
  }

  get ready() {
    const face = this.uniforms.uFace.value.userData.ready as Promise<unknown>;
    return this.wings ? Promise.all([face, this.wings.ready]) : face;
  }

  handsFree(on: boolean) {
    if (on === this.free) return;
    this.free = on;
    if (this.outfit.hand !== "none") this.build();
  }

  snack(on: boolean) {
    if (on && !this.popcorn) this.popcorn = new Popcorn(Object.fromEntries(this.bones.map((b) => [b.name, b])), this.model);
    else if (!on) this.popcorn?.drop();
  }

  /** Put the chosen parts together */
  private build() {
    const o = this.outfit;
    const costume = COSTUMES.includes(o.top);
    const combed = o.hat === "mafia" && TOP_HAIR.includes(o.hair);
    const onHead = [
      "head",
      !combed && `hair_${o.hair}`,
      `hat_${o.hat}`,
      `tails_${o.hat}`,
      `eyes_${o.eyewear}`,
      (combed || (o.hat !== "mafia" && o.hair !== "none")) && `under_${o.hat}`,
      !FULL.includes(o.hat) && `beard_${o.beard}`,
    ];
    const want = this.headOnly
      ? onHead
      : [
          ...onHead,
          "body",
          `top_${o.top}`,
          !costume && `bottom_${o.bottom}`,
          !costume && `shoes_${o.shoes}`,
          !(BACK.includes(o.top) && o.extra !== "scarf") && `extra_${o.extra}`,
          o.top in NECK && `neck_${o.neck}`,
          !this.free && `hand_${o.hand}`,
        ];
    const { parts, unit } = pack!.meta;
    const chosen = parts.filter((p) => want.includes(p.n));
    const verts = chosen.reduce((n, p) => n + p.v[1], 0);
    const pos = new Float32Array(verts * 3);
    const nor = new Int8Array(verts * 3);
    const col = new Float32Array(verts * 3);
    const surf = new Float32Array(verts * 3);
    const bone = new Uint8Array(verts * 4);
    const wei = new Uint8Array(verts * 4);
    const solid: number[] = [];
    const clear: number[] = [];
    const A = pack!;
    const P = A.array("pos");
    const N = A.array("nor");
    const I = A.array("index");
    const tint: Record<string, string> = { skin: o.skin, hair: o.hairColor, top: o.topColor, bottom: o.bottomColor };
    const c = new Color();
    const hidden = covered(o);
    const hat = underHat(o.hat);
    let at = 0;
    let alpha = 1;
    this.hatTop = 0;
    for (const p of chosen) {
      const [v0, n] = p.v;
      for (let i = 0; i < n * 3; i++) pos[at * 3 + i] = P[v0 * 3 + i] * unit;
      const push = p.n.startsWith("neck_") ? NECK[o.top] : 0;
      if (push)
        for (let v = at; v < at + n; v++) {
          const [x, z] = [pos[v * 3], pos[v * 3 + 2] + 0.004];
          const r = Math.hypot(x, z) || 1;
          pos[v * 3] += (x / r) * push;
          pos[v * 3 + 2] += (z / r) * push;
        }
      nor.set(N.subarray(v0 * 3, (v0 + n) * 3) as Int8Array, at * 3);
      bone.set(A.array("skin").subarray(v0 * 4, (v0 + n) * 4) as Uint8Array, at * 4);
      wei.set(A.array("weight").subarray(v0 * 4, (v0 + n) * 4) as Uint8Array, at * 4);
      const glassy = new Set<number>();
      p.g.forEach(([first, count, hex, rough, glow, opacity, tinted, bright], gi) => {
        c.set(tinted ? tint[tinted] : hex);
        if (bright) c.multiplyScalar(bright);
        const face = p.n === "head" && gi === 0 ? 1 : 0;
        const waves = p.n.startsWith("tails_");
        for (let v = at + first; v < at + first + count; v++) {
          col.set([c.r, c.g, c.b], v * 3);
          // below zero: how much it waves, more towards the end
          surf.set([rough, glow, waves ? -Math.min(1, Math.max(0, (pos[v * 3] - 0.12) / 0.36)) : face], v * 3);
        }
        if (opacity < 1) {
          alpha = opacity;
          for (let v = first; v < first + count; v++) glassy.add(v);
        }
      });
      if (/^(hair|hat)_/.test(p.n)) for (let v = at; v < at + n; v++) this.hatTop = Math.max(this.hatTop, pos[v * 3 + 1]);
      const test = p.n === "body" ? { test: hidden, any: false } : p.n.startsWith("hair_") ? hat : undefined;
      const [i0, ni] = p.i;
      for (let i = i0; i < i0 + ni; i += 3) {
        const t = [I[i], I[i + 1], I[i + 2]];
        if (test) {
          const hit = t.filter((v) => test.test(pos[(at + v) * 3], pos[(at + v) * 3 + 1], pos[(at + v) * 3 + 2])).length;
          if (hit === 3 || (test.any && hit)) continue;
        }
        (glassy.has(t[0]) ? clear : solid).push(at + t[0], at + t[1], at + t[2]);
      }
      at += n;
    }
    this.drop();
    const add = (index: number[], mat: MeshStandardMaterial) => {
      const g = new BufferGeometry();
      g.setAttribute("position", new BufferAttribute(pos, 3));
      g.setAttribute("normal", new BufferAttribute(nor, 3, true));
      g.setAttribute("color", new BufferAttribute(col, 3));
      g.setAttribute("surf", new BufferAttribute(surf, 3));
      g.setAttribute("skinIndex", new BufferAttribute(bone, 4));
      g.setAttribute("skinWeight", new BufferAttribute(wei, 4, true));
      g.setIndex(index);
      const m = new SkinnedMesh(g, mat);
      m.frustumCulled = false; // skinned bounds don't follow the animation
      m.castShadow = mat === this.skin;
      this.model.add(m);
      m.bind(this.skeleton, new Matrix4());
      m.bindMode = "attached";
      this.meshes.push(m);
    };
    add(solid, this.skin);
    if (clear.length) {
      this.glass.opacity = Math.max(0.12, alpha);
      add(clear, this.glass);
    }
  }

  private drop() {
    for (const m of this.meshes) {
      m.removeFromParent();
      m.geometry.dispose();
    }
    this.meshes = [];
  }

  private play(name: string) {
    if (name === this.currentName) return;
    const next = this.actions.get(name) ?? this.actions.get("idle");
    if (!next) return;
    const fade = name in HOPS || this.currentName in HOPS ? 0.07 : 0.2;
    this.currentName = name;
    next.reset().setEffectiveWeight(1).fadeIn(this.current ? fade : 0).play();
    this.current?.fadeOut(fade);
    this.current = next;
  }

  update(dt: number, anim: Clip, speaking: number, seatY = SIT_SEAT, lift = 1) {
    this.play(anim);
    this.mixer.update(dt);
    this.wings?.update(dt);
    // the clips are made for one seat height; the rest is lifted or lowered
    const up = anim === "sit" || anim in HOPS ? (seatY - SIT_SEAT) * lift : 0;
    this.model.position.y = up;

    // the right arm carries what they hold
    const carrying = this.outfit.hand !== "none" && !this.free && ["idle", "walk", "run", "sit", "jump_sit", "hop_off"].includes(anim);
    this.carry += ((carrying ? 1 : 0) - this.carry) * Math.min(1, dt * 10);
    if (this.carry > 0.01)
      for (const b of this.bones) {
        const q = /^(upper_arm|lower_arm|hand)_R$/.test(b.name) ? HELD.get(`${LONG.includes(this.outfit.hand) ? "held_out" : "held"}.${b.name}`) : undefined;
        if (q) b.quaternion.slerp(q, this.carry);
      }

    const corn = this.popcorn;
    if (corn) {
      const calm = ["idle", "walk", "run", "sit", "jump_sit", "hop_off"].includes(anim);
      corn.update(dt, calm, calm && anim !== "run" && !(anim in HOPS));
      if (corn.gone) {
        corn.dispose();
        this.popcorn = undefined;
      }
    }

    const isFx = anim === "samurai_slash" || anim === "ninja_vanish";
    if (isFx) {
      if (!this.emoteFx || this.emoteFx.kind !== anim) {
        this.emoteFx?.dispose();
        this.emoteFx = new EmoteFx(anim, this.root, this.model);
      }
      if (!this.emoteFx.update(dt)) {
        this.emoteFx.dispose();
        this.emoteFx = undefined;
      }
    } else if (this.emoteFx) {
      this.emoteFx.dispose();
      this.emoteFx = undefined;
    }

    this.uniforms.uTime.value += dt * (anim === "run" ? 2 : anim === "walk" ? 1.4 : 1);
    // lips move while they talk, a few times a second
    this.talk += dt * (speaking > 0.05 ? 1 : 0);
    this.uniforms.uTalk.value = speaking > 0.05 && Math.sin(this.talk * 21) + Math.sin(this.talk * 13) > -0.2 ? 1 : (corn?.mouth ?? 0);
    this.blink -= dt;
    this.uniforms.uBlink.value = this.blink < 0.12 ? 1 : 0;
    if (this.blink < 0) this.blink = 2.5 + Math.random() * 3.5;
  }

  private headBone() {
    return this.bones.find((b) => b.name === "head")!;
  }

  /** What is drawn, at rest: from the lowest to the highest point, and how far out it reaches */
  get size() {
    let low = Infinity;
    let high = -Infinity;
    let out = 0;
    const at = this.meshes[0]?.geometry.getAttribute("position");
    for (let i = 0; i < (at?.count ?? 0); i++) {
      low = Math.min(low, at.getY(i));
      high = Math.max(high, at.getY(i));
      out = Math.max(out, Math.hypot(at.getX(i), at.getZ(i)));
    }
    return { low: low * SCALE, high: high * SCALE, out: out * SCALE };
  }

  private v = new Vector3();

  get headTop() {
    const y = this.headBone().getWorldPosition(this.v).y - this.root.position.y;
    return y + (Math.max(0.95, this.hatTop) - 0.425) * SCALE + 0.06;
  }

  get eye() {
    return this.headBone().getWorldPosition(this.v).y - this.root.position.y + (0.63 - 0.425) * SCALE;
  }

  hand(to: Vector3) {
    return this.bones.find((b) => b.name === "hand_R")!.getWorldPosition(to);
  }

  dispose() {
    this.wings?.dispose();
    this.popcorn?.dispose();
    this.emoteFx?.dispose();
    this.mixer.stopAllAction();
    this.root.removeFromParent();
    this.drop();
    this.skeleton.dispose();
    this.skin.dispose();
    this.glass.dispose();
    this.uniforms.uFace.value?.dispose();
  }
}
