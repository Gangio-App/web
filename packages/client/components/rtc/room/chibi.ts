import {
  AnimationAction,
  AnimationClip,
  AnimationMixer,
  Box3,
  LoopRepeat,
  Material,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  Group,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";

import { Character, G, shadowMaterial } from "./character";
import type { Anim, Outfit } from "./types";

/**
 * The Blender-made chibi (art/characters/build_chibi.py): one rigged body
 * with every outfit part bound to the same skeleton. Each person gets a
 * clone that shows only their parts, recoloured, playing the shared clips.
 */

/** What the room engine needs from a character, procedural or modelled */
export interface RoomCharacter {
  readonly root: Object3D;
  outfit: Outfit;
  setOutfit(o: Outfit): void;
  update(dt: number, anim: Anim, speaking: number, seatY?: number): void;
  readonly headTop: number;
  dispose(): void;
}

/** Height of the model, feet to the top of the head (metres in the room) */
const HEIGHT = 1.6;
/** The body+head box misses the hair and the feet's rest pose; checked against the 1.6 m floor lamp */
const BOX_TO_HEIGHT = 0.64;
/** Hip height the "sit" clip was keyed for, before scaling */
const SIT_SEAT = 0.45;

// part ids the model doesn't have yet, mapped to the closest one
const ALIAS: Record<string, string> = { "top.suit": "top.jacket", "shoes.slides": "shoes.sneakers" };

/** Recolourable materials and the outfit field that colours them */
const TINT: Record<string, (o: Outfit) => string> = {
  skin: (o) => o.skin,
  hair: (o) => o.hairColor,
  top: (o) => o.topColor,
  bottom: (o) => o.bottomColor,
};

let template: { scene: Object3D; clips: AnimationClip[]; scale: number } | undefined;
let loading: Promise<void> | undefined;

/** Load the model once; rooms wait for this before placing people */
export function loadChibi() {
  loading ??= new GLTFLoader()
    .loadAsync("/rooms/chibi.glb")
    .then((gltf) => {
      // measure the bare body: hats, halos and wings would shrink everyone
      const box = new Box3();
      gltf.scene.updateMatrixWorld(true);
      gltf.scene.traverse((o) => {
        if (o.name === "body" || o.name === "head") box.expandByObject(o);
      });
      if (box.isEmpty()) box.setFromObject(gltf.scene);
      const h = box.max.y - box.min.y;
      template = { scene: gltf.scene, clips: gltf.animations, scale: h > 0 ? (HEIGHT * BOX_TO_HEIGHT) / h : 1 };
    })
    .catch((err) => console.warn("[room] character model failed, using simple characters", err));
  return loading;
}

/** The modelled character when it has loaded, otherwise the simple one */
export function makeCharacter(outfit: Outfit): RoomCharacter {
  return template ? new ChibiCharacter(outfit) : new Character(outfit);
}

/** glTF names lose their dots in three.js: "hair.bob" arrives as "hairbob" */
const SLOTS = ["hair", "top", "bottom", "shoes", "hat", "extra"];
function slotOf(name: string) {
  return SLOTS.find((s) => name.startsWith(s) && name.length > s.length && !name.startsWith("face"));
}

class ChibiCharacter implements RoomCharacter {
  readonly root = new Group();
  private model: Object3D;
  private mixer: AnimationMixer;
  private actions = new Map<string, AnimationAction>();
  private current?: AnimationAction;
  private currentName = "";
  private parts: { mesh: Mesh; key: string }[] = [];
  private mats: Material[] = [];
  private eyes?: Mesh;
  private mouth?: Mesh;
  private talk = 0;
  private blink = 2 + Math.random() * 3;
  outfit!: Outfit;

  constructor(outfit: Outfit) {
    const t = template!;
    this.model = cloneSkinned(t.scene);
    this.model.scale.setScalar(t.scale);
    const shadow = new Mesh(G.shadow, shadowMaterial());
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.01;
    shadow.renderOrder = -1;
    this.root.add(shadow, this.model);

    this.model.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      o.frustumCulled = false; // skinned bounds don't follow the animation
      if (o.name === "face_eyes") this.eyes = o;
      if (o.name === "face_mouth") this.mouth = o;
      const slot = slotOf(o.name);
      // a part with several materials loads as one mesh per material ("tophoodie_1", "tophoodie_2", ...)
      if (slot) this.parts.push({ mesh: o, key: `${slot}.${o.name.slice(slot.length).replace(/^\./, "").replace(/_\d+$/, "")}` });
    });

    this.mixer = new AnimationMixer(this.model);
    for (const clip of t.clips) {
      const a = this.mixer.clipAction(clip);
      if (["wave", "clap", "cheer"].includes(clip.name)) a.setLoop(LoopRepeat, Infinity);
      this.actions.set(clip.name, a);
    }
    this.mixer.timeScale = 1;
    this.mixer.update(Math.random() * 2);
    this.setOutfit(outfit);
  }

  setOutfit(o: Outfit) {
    this.outfit = o;
    const want = new Set(
      [`hair.${o.hair}`, `top.${o.top}`, "bottom.pants", `shoes.${o.shoes}`, `hat.${o.hat}`, `extra.${o.extra}`].map((k) => ALIAS[k] ?? k),
    );
    for (const p of this.parts) p.mesh.visible = want.has(p.key);

    // fresh tinted materials per character; shared ones stay shared
    this.mats.forEach((m) => m.dispose());
    this.mats = [];
    const made = new Map<string, Material>();
    this.model.traverse((m) => {
      if (!(m instanceof Mesh)) return;
      const swap = (mat: Material) => {
        const base = (mat.userData.base as string | undefined) ?? mat.name;
        const tint = TINT[base];
        if (!tint) return mat;
        let next = made.get(base);
        if (!next) {
          // keep the modelled PBR look (fabric roughness, sheen); only the colour changes
          const std = (mat as MeshStandardMaterial).clone();
          std.color.set(tint(o));
          next = std;
          next.userData.base = base;
          made.set(base, next);
          this.mats.push(next);
        }
        return next;
      };
      m.material = Array.isArray(m.material) ? m.material.map(swap) : swap(m.material);
    });
  }

  private play(name: string) {
    if (name === this.currentName) return;
    const next = this.actions.get(name) ?? this.actions.get("idle");
    if (!next) return;
    this.currentName = name;
    next.reset().setEffectiveWeight(1).fadeIn(0.2).play();
    if (next.loop !== LoopRepeat) next.setLoop(LoopRepeat, Infinity);
    this.current?.fadeOut(0.2);
    this.current = next;
  }

  update(dt: number, anim: Anim, speaking: number, seatY = SIT_SEAT) {
    this.play(anim);
    this.mixer.update(dt);
    // the sit clip is keyed for a standard chair; lift or drop to the real seat
    this.model.position.y = anim === "sit" ? seatY - SIT_SEAT : 0;

    this.talk += (speaking - this.talk) * Math.min(1, dt * 14);
    const mouth = this.mouth?.morphTargetInfluences;
    if (mouth) mouth[0] = Math.min(1, this.talk * 1.6);

    this.blink -= dt;
    const eyes = this.eyes?.morphTargetInfluences;
    if (eyes) eyes[0] = this.blink < 0.12 ? 1 : 0;
    if (this.blink < 0) this.blink = 2.5 + Math.random() * 3.5;
  }

  get headTop() {
    return this.model.position.y + HEIGHT + 0.08;
  }

  dispose() {
    this.mixer.stopAllAction();
    this.root.removeFromParent();
    this.mats.forEach((m) => m.dispose());
  }
}

