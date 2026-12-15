import {
  CanvasTexture,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DataTexture,
  DoubleSide,
  Group,
  Material,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  NearestFilter,
  Object3D,
  RedFormat,
  SphereGeometry,
  TorusGeometry,
  BoxGeometry,
  CapsuleGeometry,
} from "three";

import type { Anim, Outfit } from "./types";

/**
 * A chibi character built from simple shapes: big head, small body, toon
 * shading. Everything an outfit can change is a separate piece so the editor
 * can swap them live.
 *
 *   root (position, facing)
 *    └ body (bob, sway)
 *       ├ torso, head (+ face, hair, hat, extras), arms, legs
 */

// ---------- shared resources ----------

let toonRamp: DataTexture | undefined;
/** Three-step light ramp: the flat cartoon look */
function ramp() {
  if (!toonRamp) {
    toonRamp = new DataTexture(new Uint8Array([90, 170, 255]), 3, 1, RedFormat);
    toonRamp.minFilter = NearestFilter;
    toonRamp.magFilter = NearestFilter;
    toonRamp.needsUpdate = true;
  }
  return toonRamp;
}

export function toon(color: string | number, extra: Partial<{ emissive: string; emissiveIntensity: number; transparent: boolean; opacity: number }> = {}) {
  return new MeshToonMaterial({ color: new Color(color), gradientMap: ramp(), ...extra });
}

export const G = {
  head: new SphereGeometry(0.3, 28, 20),
  torso: new CapsuleGeometry(0.2, 0.22, 6, 16),
  limb: new CapsuleGeometry(0.065, 0.24, 4, 10),
  leg: new CapsuleGeometry(0.08, 0.2, 4, 10),
  hand: new SphereGeometry(0.075, 12, 10),
  shoe: new BoxGeometry(0.15, 0.09, 0.24),
  eye: new SphereGeometry(0.042, 12, 10),
  ball: new SphereGeometry(1, 16, 12),
  cone: new ConeGeometry(1, 1, 16),
  cyl: new CylinderGeometry(1, 1, 1, 20),
  box: new BoxGeometry(1, 1, 1),
  torus: new TorusGeometry(1, 0.12, 10, 32),
  shadow: new CircleGeometry(0.42, 24),
};

let shadowTex: CanvasTexture | undefined;
export function shadowMaterial() {
  if (!shadowTex) {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const g = c.getContext("2d")!;
    const grad = g.createRadialGradient(32, 32, 4, 32, 32, 32);
    grad.addColorStop(0, "rgba(0,0,0,0.45)");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    shadowTex = new CanvasTexture(c);
  }
  return new MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false });
}

function mesh(geo: Mesh["geometry"], mat: Material, x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx) {
  const m = new Mesh(geo, mat);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  m.castShadow = true;
  return m;
}

// ---------- character ----------

const HIP_Y = 0.42;
const SHOULDER_Y = 0.36; // above the hips

export class Character {
  readonly root = new Group();
  private body = new Group();
  private torso = new Group();
  private head = new Group();
  private armL = new Group();
  private armR = new Group();
  private legL = new Group();
  private legR = new Group();
  private parts = new Group(); // outfit-dependent pieces, rebuilt on change
  private mouth!: Mesh;
  private eyes: Mesh[] = [];
  private mats: Material[] = [];
  private t = Math.random() * 10;
  private blink = 2 + Math.random() * 3;
  /** Speaking level 0..1, eased */
  private talk = 0;
  outfit!: Outfit;

  constructor(outfit: Outfit) {
    const shadow = new Mesh(G.shadow, shadowMaterial());
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.01;
    shadow.renderOrder = -1;
    this.root.add(shadow, this.body);
    this.body.position.y = HIP_Y;
    this.body.add(this.torso, this.legL, this.legR);
    this.torso.add(this.head, this.armL, this.armR);
    this.head.position.y = SHOULDER_Y + 0.3;
    this.armL.position.set(0.25, SHOULDER_Y - 0.02, 0);
    this.armR.position.set(-0.25, SHOULDER_Y - 0.02, 0);
    this.legL.position.set(0.1, 0, 0);
    this.legR.position.set(-0.1, 0, 0);
    this.root.add(this.parts);
    this.setOutfit(outfit);
  }

  /** Rebuild every piece for a new outfit */
  setOutfit(o: Outfit) {
    this.outfit = o;
    for (const g of [this.torso, this.head, this.armL, this.armR, this.legL, this.legR]) {
      for (const child of [...g.children]) if (!(child instanceof Group && [this.head, this.armL, this.armR].includes(child))) g.remove(child);
    }
    this.mats.forEach((m) => m.dispose());
    this.mats = [];
    const mat = (c: string, extra?: Parameters<typeof toon>[1]) => {
      const m = toon(c, extra);
      this.mats.push(m);
      return m;
    };

    const skin = mat(o.skin);
    const top = mat(o.topColor);
    const topDark = mat(`#${new Color(o.topColor).multiplyScalar(0.72).getHexString()}`);
    const bottom = mat(o.bottomColor);
    const hair = mat(o.hairColor);
    const ink = mat("#1d1b22");
    const white = mat("#ffffff");

    // torso
    const torsoMat = o.top === "suit" ? mat("#2a2a33") : top;
    this.torso.add(mesh(G.torso, torsoMat, 0, 0.18, 0, 1, 1, 0.82));
    if (o.top === "hoodie") {
      const hood = mesh(G.torus, topDark, 0, SHOULDER_Y + 0.04, -0.06, 0.2, 0.2, 0.32);
      hood.rotation.x = Math.PI / 2.4;
      this.torso.add(hood);
      this.torso.add(mesh(G.box, topDark, 0, 0.08, 0.165, 0.22, 0.1, 0.02)); // pocket
    } else if (o.top === "jacket") {
      this.torso.add(mesh(G.box, mat("#f4f4f5"), 0, 0.2, 0.17, 0.09, 0.4, 0.02));
      this.torso.add(mesh(G.box, topDark, 0.075, 0.2, 0.172, 0.025, 0.42, 0.02));
      this.torso.add(mesh(G.box, topDark, -0.075, 0.2, 0.172, 0.025, 0.42, 0.02));
    } else if (o.top === "sweater") {
      const collar = mesh(G.torus, topDark, 0, SHOULDER_Y - 0.02, 0, 0.12, 0.12, 0.6);
      collar.rotation.x = Math.PI / 2;
      this.torso.add(collar);
      for (const y of [0.05, 0.14, 0.23]) this.torso.add(mesh(G.box, topDark, 0, y, 0.168, 0.3, 0.018, 0.01));
    } else if (o.top === "suit") {
      this.torso.add(mesh(G.box, white, 0, 0.24, 0.165, 0.11, 0.3, 0.02));
      this.torso.add(mesh(G.box, mat(o.topColor), 0, 0.22, 0.178, 0.04, 0.24, 0.02)); // tie
    } else if (o.top === "tee") {
      this.torso.add(mesh(G.box, topDark, 0, SHOULDER_Y - 0.03, 0.12, 0.12, 0.02, 0.03));
    }
    // waist
    this.torso.add(mesh(G.cyl, bottom, 0, -0.03, 0, 0.195, 0.08, 0.16));

    // arms: sleeves follow the top
    const sleeve = o.top === "tank" ? skin : o.top === "suit" ? torsoMat : top;
    const short = o.top === "tee" || o.top === "tank";
    for (const [arm, side] of [
      [this.armL, 1],
      [this.armR, -1],
    ] as const) {
      const upper = mesh(G.limb, sleeve, 0, -0.16, 0);
      arm.add(upper);
      if (short) arm.add(mesh(G.limb, skin, 0, -0.2, 0, 0.92, 0.7, 0.92));
      arm.add(mesh(G.hand, skin, 0, -0.34, 0.01));
      arm.rotation.z = side * 0.18;
    }

    // legs and shoes
    const shoeMat = mat(o.shoes === "boots" ? "#3b2a20" : o.shoes === "slides" ? o.topColor : "#f4f4f5");
    for (const leg of [this.legL, this.legR]) {
      leg.add(mesh(G.leg, bottom, 0, -0.17, 0));
      const shoe = mesh(G.shoe, shoeMat, 0, -0.38, 0.03);
      if (o.shoes === "boots") shoe.scale.set(1.05, 1.5, 1);
      if (o.shoes === "slides") shoe.scale.set(1, 0.55, 1);
      leg.add(shoe);
      if (o.shoes === "sneakers") leg.add(mesh(G.box, mat("#7c5cff"), 0, -0.4, 0.03, 0.155, 0.02, 0.245));
    }

    // head
    this.head.add(mesh(G.head, skin, 0, 0, 0, 1, 0.94, 0.96));
    this.head.add(mesh(G.ball, skin, 0.29, -0.02, 0, 0.05, 0.07, 0.05)); // ears
    this.head.add(mesh(G.ball, skin, -0.29, -0.02, 0, 0.05, 0.07, 0.05));
    this.buildFace(o, ink, white, mat);
    this.buildHair(o, hair, mat);
    this.buildHat(o, mat);
    this.buildExtra(o, mat, ink);
  }

  private buildFace(o: Outfit, ink: Material, white: Material, mat: (c: string, e?: Parameters<typeof toon>[1]) => Material) {
    this.eyes = [];
    const eyeY = 0.0;
    const z = 0.265;
    for (const side of [1, -1]) {
      const wink = o.face === "wink" && side === -1;
      const sleepy = o.face === "sleepy";
      const eye =
        wink || sleepy
          ? mesh(G.box, ink, side * 0.1, eyeY, z, 0.08, 0.018, 0.02)
          : mesh(G.eye, ink, side * 0.1, eyeY, z - 0.012, o.face === "surprised" ? 1.25 : 1, o.face === "surprised" ? 1.4 : 1.25, 0.6);
      if (o.face === "happy" && !wink) {
        // a shine in each eye
        eye.add(mesh(G.ball, white, 0.3, 0.35, 0.8, 0.28, 0.28, 0.28));
      }
      this.eyes.push(eye);
      this.head.add(eye);
      // blush
      this.head.add(mesh(G.ball, mat("#ff8a8a", { transparent: true, opacity: 0.55 }), side * 0.17, -0.08, 0.235, 0.045, 0.025, 0.01));
    }
    if (o.face === "cool") {
      const glasses = mat("#111114");
      this.head.add(mesh(G.box, glasses, 0, 0.01, 0.285, 0.36, 0.07, 0.02));
    }
    this.mouth = mesh(G.ball, mat("#6b2430"), 0, -0.1, 0.27, 0.05, o.face === "surprised" ? 0.04 : 0.018, 0.02);
    this.head.add(this.mouth);
  }

  private buildHair(o: Outfit, hair: Material, mat: (c: string) => Material) {
    const h = this.head;
    const cap = () => mesh(G.ball, hair, 0, 0.06, -0.02, 0.315, 0.29, 0.31);
    switch (o.hair) {
      case "none":
        return;
      case "short": {
        h.add(cap());
        h.add(mesh(G.ball, hair, 0, 0.18, 0.12, 0.2, 0.08, 0.16)); // fringe
        return;
      }
      case "spiky": {
        h.add(cap());
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * Math.PI * 2;
          const spike = mesh(G.cone, hair, Math.cos(a) * 0.15, 0.26, Math.sin(a) * 0.12 - 0.02, 0.07, 0.2, 0.07);
          spike.rotation.set(Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6);
          h.add(spike);
        }
        return;
      }
      case "bob": {
        h.add(mesh(G.ball, hair, 0, 0.02, -0.03, 0.34, 0.32, 0.33));
        h.add(mesh(G.ball, hair, 0, 0.17, 0.15, 0.22, 0.09, 0.14));
        return;
      }
      case "long": {
        h.add(cap());
        h.add(mesh(G.box, hair, 0, -0.18, -0.16, 0.5, 0.5, 0.18));
        h.add(mesh(G.ball, hair, 0, 0.17, 0.14, 0.2, 0.08, 0.15));
        return;
      }
      case "bun": {
        h.add(cap());
        h.add(mesh(G.ball, hair, 0, 0.34, -0.08, 0.12));
        return;
      }
      case "mohawk": {
        for (let i = 0; i < 5; i++) h.add(mesh(G.box, hair, 0, 0.27 - Math.abs(i - 2) * 0.02, 0.16 - i * 0.09, 0.07, 0.16, 0.08));
        return;
      }
      case "curly": {
        for (let i = 0; i < 11; i++) {
          const a = (i / 11) * Math.PI * 2;
          h.add(mesh(G.ball, hair, Math.cos(a) * 0.22, 0.16 + Math.sin(i * 1.7) * 0.04, Math.sin(a) * 0.2 - 0.04, 0.12));
        }
        h.add(mesh(G.ball, hair, 0, 0.27, -0.02, 0.17));
        return;
      }
    }
    void mat;
  }

  private buildHat(o: Outfit, mat: (c: string, e?: Parameters<typeof toon>[1]) => Material) {
    const h = this.head;
    switch (o.hat) {
      case "cap": {
        const c = mat(o.topColor);
        h.add(mesh(G.ball, c, 0, 0.12, -0.01, 0.32, 0.22, 0.32));
        h.add(mesh(G.box, c, 0, 0.13, 0.3, 0.3, 0.025, 0.2));
        return;
      }
      case "beanie": {
        const c = mat(o.topColor);
        h.add(mesh(G.ball, c, 0, 0.14, -0.01, 0.33, 0.25, 0.33));
        const rim = mesh(G.torus, mat("#f4f4f5"), 0, 0.06, 0, 0.3, 0.3, 0.5);
        rim.rotation.x = Math.PI / 2;
        h.add(rim);
        h.add(mesh(G.ball, mat("#f4f4f5"), 0, 0.4, -0.01, 0.07));
        return;
      }
      case "crown": {
        const gold = mat("#f5c542", { emissive: "#7a5500", emissiveIntensity: 0.4 });
        h.add(mesh(G.cyl, gold, 0, 0.3, 0, 0.17, 0.08, 0.17));
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2;
          h.add(mesh(G.cone, gold, Math.cos(a) * 0.15, 0.39, Math.sin(a) * 0.15, 0.04, 0.11, 0.04));
        }
        h.add(mesh(G.ball, mat("#e5484d"), 0, 0.3, 0.17, 0.03));
        return;
      }
      case "headphones": {
        const c = mat("#27272a");
        const band = mesh(G.torus, c, 0, 0.04, 0, 0.31, 0.31, 0.5);
        band.scale.set(0.31, 0.31, 0.31);
        h.add(band);
        for (const s of [1, -1]) {
          const cup = mesh(G.cyl, mat(o.topColor), s * 0.3, -0.02, 0, 0.09, 0.06, 0.09);
          cup.rotation.z = Math.PI / 2;
          h.add(cup);
        }
        return;
      }
      case "cat_ears": {
        const c = mat(o.hairColor);
        for (const s of [1, -1]) {
          const ear = mesh(G.cone, c, s * 0.17, 0.3, 0, 0.09, 0.17, 0.05);
          ear.rotation.z = -s * 0.35;
          h.add(ear);
          const inner = mesh(G.cone, mat("#ff9ec7"), s * 0.17, 0.3, 0.025, 0.05, 0.11, 0.02);
          inner.rotation.z = -s * 0.35;
          h.add(inner);
        }
        return;
      }
      case "halo": {
        const ring = mesh(G.torus, mat("#ffe27a", { emissive: "#ffcf33", emissiveIntensity: 0.9 }), 0, 0.46, 0, 0.17, 0.17, 0.3);
        ring.rotation.x = Math.PI / 2;
        ring.castShadow = false;
        h.add(ring);
        return;
      }
      case "party": {
        const hat = mesh(G.cone, mat("#ec4899"), 0.06, 0.42, 0, 0.13, 0.32, 0.13);
        hat.rotation.z = -0.25;
        h.add(hat);
        h.add(mesh(G.ball, mat("#f5c542"), 0.1, 0.59, 0, 0.045));
        return;
      }
    }
  }

  private buildExtra(o: Outfit, mat: (c: string, e?: Parameters<typeof toon>[1]) => Material, ink: Material) {
    switch (o.extra) {
      case "glasses": {
        for (const s of [1, -1]) {
          const lens = mesh(G.torus, ink, s * 0.1, 0.0, 0.28, 0.06, 0.06, 0.3);
          this.head.add(lens);
        }
        this.head.add(mesh(G.box, ink, 0, 0.0, 0.29, 0.06, 0.012, 0.01));
        return;
      }
      case "sunglasses": {
        const dark = mat("#111114");
        for (const s of [1, -1]) this.head.add(mesh(G.box, dark, s * 0.1, 0.0, 0.285, 0.13, 0.08, 0.02));
        this.head.add(mesh(G.box, dark, 0, 0.02, 0.285, 0.3, 0.015, 0.02));
        return;
      }
      case "scarf": {
        const c = mat("#e5484d");
        const s = mesh(G.torus, c, 0, SHOULDER_Y + 0.02, 0, 0.15, 0.15, 0.5);
        s.rotation.x = Math.PI / 2;
        this.torso.add(s);
        this.torso.add(mesh(G.box, c, 0.08, SHOULDER_Y - 0.12, 0.15, 0.07, 0.2, 0.03));
        return;
      }
      case "backpack": {
        const c = mat("#f59e0b");
        this.torso.add(mesh(G.box, c, 0, 0.2, -0.22, 0.3, 0.32, 0.14));
        this.torso.add(mesh(G.box, mat("#b45309"), 0, 0.12, -0.3, 0.2, 0.12, 0.04));
        return;
      }
      case "wings": {
        const c = mat("#ffffff", { transparent: true, opacity: 0.92 });
        for (const s of [1, -1]) {
          const w = mesh(G.ball, c, s * 0.2, 0.3, -0.22, 0.24, 0.13, 0.03);
          w.rotation.z = s * 0.5;
          w.rotation.y = s * 0.4;
          this.torso.add(w);
        }
        return;
      }
      case "cape": {
        // half a cone hanging from the shoulders: narrow at the neck, flaring out
        const c = mat(`#${new Color(o.topColor).multiplyScalar(0.8).getHexString()}`);
        (c as MeshToonMaterial).side = DoubleSide;
        const cape = new Mesh(new CylinderGeometry(0.17, 0.32, 0.62, 20, 1, true, Math.PI / 2, Math.PI), c);
        cape.position.set(0, 0.06, -0.02);
        cape.castShadow = true;
        this.torso.add(cape);
        this.torso.add(mesh(G.ball, mat("#f5c542"), 0.13, SHOULDER_Y - 0.04, 0.1, 0.035)); // clasp
        this.torso.add(mesh(G.ball, mat("#f5c542"), -0.13, SHOULDER_Y - 0.04, 0.1, 0.035));
        return;
      }
    }
  }

  /**
   * Advance the animation
   * @param speaking 0..1 voice level, moves the mouth
   */
  update(dt: number, anim: Anim, speaking: number, seatY = 0.45) {
    this.t += dt;
    const t = this.t;
    this.talk += (speaking - this.talk) * Math.min(1, dt * 14);
    const reset = (o: Object3D) => o.rotation.set(0, 0, 0);
    [this.legL, this.legR, this.torso].forEach(reset);
    this.armL.rotation.set(0, 0, 0.18);
    this.armR.rotation.set(0, 0, -0.18);
    this.head.rotation.set(0, 0, 0);
    this.body.position.y = HIP_Y;
    this.body.rotation.set(0, 0, 0);

    switch (anim) {
      case "walk":
      case "run": {
        const f = anim === "run" ? 13 : 9;
        const a = anim === "run" ? 0.9 : 0.6;
        const s = Math.sin(t * f);
        this.legL.rotation.x = s * a;
        this.legR.rotation.x = -s * a;
        this.armL.rotation.x = -s * a * 0.9;
        this.armR.rotation.x = s * a * 0.9;
        this.body.position.y = HIP_Y + Math.abs(Math.cos(t * f)) * 0.05;
        this.torso.rotation.x = anim === "run" ? 0.15 : 0.04;
        break;
      }
      case "sit": {
        this.body.position.y = seatY;
        this.legL.rotation.x = -Math.PI / 2.1;
        this.legR.rotation.x = -Math.PI / 2.1;
        this.armL.rotation.x = -0.5;
        this.armR.rotation.x = -0.5;
        this.torso.rotation.x = -0.05 + Math.sin(t * 1.6) * 0.015;
        break;
      }
      case "wave": {
        this.armR.rotation.z = -2.6;
        this.armR.rotation.x = Math.sin(t * 9) * 0.35;
        this.head.rotation.z = Math.sin(t * 4.5) * 0.08;
        break;
      }
      case "dance": {
        const s = Math.sin(t * 7);
        this.body.position.y = HIP_Y + Math.abs(s) * 0.07;
        this.body.rotation.z = s * 0.12;
        this.armL.rotation.z = 1.2 + Math.sin(t * 7 + 1) * 0.8;
        this.armR.rotation.z = -1.2 - Math.sin(t * 7) * 0.8;
        this.legL.rotation.x = Math.max(0, s) * 0.5;
        this.legR.rotation.x = Math.max(0, -s) * 0.5;
        this.head.rotation.z = -s * 0.15;
        break;
      }
      case "clap": {
        const s = Math.abs(Math.sin(t * 10));
        this.armL.rotation.x = -1.2;
        this.armR.rotation.x = -1.2;
        this.armL.rotation.z = 0.15 + s * 0.5;
        this.armR.rotation.z = -0.15 - s * 0.5;
        break;
      }
      case "cheer": {
        const s = Math.abs(Math.sin(t * 6));
        this.body.position.y = HIP_Y + s * 0.12;
        this.armL.rotation.z = 2.6 + Math.sin(t * 6) * 0.2;
        this.armR.rotation.z = -2.6 - Math.sin(t * 6) * 0.2;
        break;
      }
      default: {
        // idle: breathing and a little look around
        const s = Math.sin(t * 2);
        this.torso.scale.set(1, 1 + s * 0.012, 1);
        this.head.rotation.y = Math.sin(t * 0.4) * 0.25;
        this.head.rotation.x = Math.sin(t * 0.7) * 0.04;
        this.armL.rotation.z = 0.18 + s * 0.03;
        this.armR.rotation.z = -0.18 - s * 0.03;
      }
    }

    // talking: mouth opens, a small nod
    if (this.mouth) this.mouth.scale.y = (this.outfit.face === "surprised" ? 0.04 : 0.018) + this.talk * 0.06;
    this.head.rotation.x += this.talk * Math.sin(t * 11) * 0.05;

    // blink
    this.blink -= dt;
    const closed = this.blink < 0.12;
    if (this.blink < 0) this.blink = 2.5 + Math.random() * 3.5;
    for (const e of this.eyes) {
      if (e.geometry === G.eye) e.scale.y = closed ? 0.12 : this.outfit.face === "surprised" ? 1.4 : 1.25;
    }
  }

  /** Height of the name tag above the feet */
  get headTop() {
    return this.body.position.y + SHOULDER_Y + 0.72;
  }

  dispose() {
    this.root.removeFromParent();
    this.mats.forEach((m) => m.dispose());
  }
}
