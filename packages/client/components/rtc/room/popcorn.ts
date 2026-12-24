import {
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  Quaternion,
  Vector3,
} from "three";

/**
 * A bucket of popcorn: one arm hugs it, the other hand dips in and tosses a
 * piece into the mouth. The arms are too short to reach it, so it flies.
 * Everything here is in the character's own units, before it is scaled.
 */

/** Where the bucket sits in front of the belly, and how big it is */
const HUG = new Vector3(0.018, 0.225, 0.178);
const TALL = 0.128;
const MOUTH = new Vector3(0, 0.556, 0.236);
/** One helping, in seconds: reach, dip, throw, fly, chew, rest */
const BITE = 3.4;

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

let shapes: { bucket: BufferGeometry; corn: BufferGeometry; piece: BufferGeometry } | undefined;
let paint: MeshStandardMaterial | undefined;

/** Several shapes as one, each with its own colour */
function join(list: { g: BufferGeometry; colour: (face: number) => string }[]) {
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const c = new Color();
  for (const { g, colour } of list) {
    const flat = g.index ? g.toNonIndexed() : g;
    const [p, n] = [flat.getAttribute("position"), flat.getAttribute("normal")];
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      nor.push(n.getX(i), n.getY(i), n.getZ(i));
      c.set(colour(Math.floor(i / 3)));
      col.push(c.r, c.g, c.b);
    }
    if (flat !== g) flat.dispose();
    g.dispose();
  }
  const out = new BufferGeometry();
  out.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  out.setAttribute("normal", new BufferAttribute(new Float32Array(nor), 3));
  out.setAttribute("color", new BufferAttribute(new Float32Array(col), 3));
  return out;
}

/** One popped piece: a few round puffs around a golden middle */
function pop(x: number, y: number, z: number, s: number, seed: number) {
  const parts: { g: BufferGeometry; colour: () => string }[] = [];
  for (let i = 0; i < 4; i++) {
    const a = seed * 2.4 + i * 1.7;
    const g = new IcosahedronGeometry(s * (i === 3 ? 0.5 : 0.62), 1);
    // round, not faceted
    const p = g.getAttribute("position");
    const n = g.getAttribute("normal");
    const v = new Vector3();
    for (let k = 0; k < p.count; k++) {
      v.fromBufferAttribute(p, k).normalize();
      n.setXYZ(k, v.x, v.y, v.z);
    }
    g.translate(x + Math.cos(a) * s * 0.45, y + (i === 3 ? -0.2 : Math.sin(a * 1.3) * 0.35) * s, z + Math.sin(a) * s * 0.45);
    parts.push({ g, colour: () => (i === 3 ? "#f2b648" : i === 1 ? "#ffe9b0" : "#fff6dc") });
  }
  return parts;
}

function build() {
  if (shapes) return shapes;
  const side = new CylinderGeometry(0.069, 0.051, TALL, 24, 1, true);
  const rim = new CylinderGeometry(0.0725, 0.0725, 0.009, 24, 1, false);
  rim.translate(0, TALL / 2, 0);
  const base = new CylinderGeometry(0.051, 0.049, 0.004, 24);
  base.translate(0, -TALL / 2, 0);
  const pieces = [];
  for (let i = 0; i < 26; i++) {
    const r = 0.056 * Math.sqrt((i + 0.5) / 26);
    pieces.push(...pop(r * Math.cos(i * 2.4), TALL / 2 + 0.03 * (1 - (r / 0.06) ** 2), r * Math.sin(i * 2.4), 0.0165, i));
  }
  shapes = {
    bucket: join([
      // two triangles a side, three sides to a stripe
      { g: side, colour: (f) => (Math.floor(f / 4) % 2 ? "#fffaf0" : "#e02a45") },
      { g: rim, colour: () => "#fffaf0" },
      { g: base, colour: () => "#b81a34" },
    ]),
    corn: join(pieces),
    piece: join(pop(0, 0, 0, 0.0165, 3)),
  };
  return shapes;
}

type Bones = Record<string, Object3D>;

/** Turns an arm so its hand ends up at a point next to the chest */
class Arm {
  private a: Vector3;
  private b: Vector3;
  private shoulder: Vector3;
  private elbow = new Vector3();
  private d = new Vector3();
  private q1 = new Quaternion();
  private q2 = new Quaternion();
  constructor(
    private bones: Bones,
    private side: "L" | "R",
  ) {
    this.shoulder = bones[`upper_arm_${side}`].position.clone();
    this.a = bones[`lower_arm_${side}`].position.clone();
    this.b = bones[`hand_${side}`].position.clone();
  }
  /** `to`: seen from the chest bone */
  reach(to: Vector3, weight: number) {
    const [la, lb] = [this.a.length(), this.b.length()];
    this.d.copy(to).sub(this.shoulder);
    const len = Math.min(this.d.length(), (la + lb) * 0.995);
    this.d.normalize();
    // the elbow points down and out
    const out = this.elbow.set(this.side === "L" ? 0.8 : -0.8, -0.7, -0.25);
    out.addScaledVector(this.d, -out.dot(this.d)).normalize();
    const along = (la * la - lb * lb + len * len) / (2 * len);
    const off = Math.sqrt(Math.max(0, la * la - along * along));
    const e = out.multiplyScalar(off).addScaledVector(this.d, along);
    const lower = this.d.multiplyScalar(len).sub(e).normalize();
    this.q1.setFromUnitVectors(this.a.clone().normalize(), e.normalize());
    this.q2.setFromUnitVectors(this.b.clone().normalize(), lower.applyQuaternion(this.q1.clone().invert()));
    this.bones[`upper_arm_${this.side}`].quaternion.slerp(this.q1, weight);
    this.bones[`lower_arm_${this.side}`].quaternion.slerp(this.q2, weight);
    this.bones[`hand_${this.side}`].quaternion.slerp(REST, weight);
  }
}
const REST = new Quaternion();

export class Popcorn {
  readonly group = new Group();
  private bucket = new Group();
  private corn: Mesh;
  private flying: { mesh: Mesh; from: Vector3; to: Vector3; t: number; s: number; high: number }[] = [];
  private t = 0;
  private bite = BITE - 0.5;
  private out = false;
  private grip = 0;
  private left: Arm;
  private right: Arm;
  private v = new Vector3();
  /** 1 while the mouth is open for a piece or chewing on one */
  mouth = 0;

  constructor(
    private bones: Bones,
    model: Object3D,
  ) {
    const g = build();
    paint ??= new MeshStandardMaterial({ vertexColors: true, roughness: 0.72 });
    const pail = new Mesh(g.bucket, paint);
    this.corn = new Mesh(g.corn, paint);
    pail.castShadow = this.corn.castShadow = true;
    this.bucket.add(pail, this.corn);
    this.group.add(this.bucket);
    // held against the chest, so it comes along when the body moves
    bones.chest.add(this.group);
    this.model = model;
    this.left = new Arm(bones, "L");
    this.right = new Arm(bones, "R");
    // fresh from the machine
    for (let i = 0; i < 12; i++) {
      const a = i * 2.4;
      const from = HUG.clone().add(new Vector3(Math.cos(a) * 0.03, TALL / 2, Math.sin(a) * 0.03));
      this.toss(from, from.clone().add(new Vector3(Math.cos(a) * 0.14, -0.2, Math.sin(a) * 0.14 + 0.03)), 0.55 + (i % 4) * 0.09, 0.16 + (i % 3) * 0.06, -0.38 - (i % 5) * 0.04);
    }
  }
  private model: Object3D;

  /** Give it back; it is gone once this has played */
  drop() {
    this.out = true;
  }
  get gone() {
    return this.out && this.grip < 0.02;
  }

  /** A piece flies from here to there, in the character's units */
  private toss(from: Vector3, to: Vector3, s: number, high: number, t = 0) {
    const mesh = new Mesh(build().piece, paint!);
    mesh.visible = false;
    this.model.add(mesh);
    this.flying.push({ mesh, from, to, t, s, high });
  }

  /** After the walk or sit clip has posed the bones. `arms`: false while they are busy with an emote */
  update(dt: number, arms: boolean, mayEat: boolean) {
    this.t += dt;
    this.grip += ((this.out ? 0 : 1) - this.grip) * Math.min(1, dt * (this.out ? 14 : 9));
    // it comes up from the counter with a little bounce
    const k = Math.min(1, this.t / 0.75);
    const back = 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2;
    const chest = CHEST;
    this.bucket.position.set(HUG.x, HUG.y - chest.y + (1 - k) * 0.03, HUG.z + (1 - back) * 0.17);
    this.bucket.scale.setScalar(Math.max(0.001, this.out ? this.grip : Math.min(1, back)) * (arms ? 1 : 0.001));
    this.bucket.rotation.set(0.1, 0, -0.06 + Math.sin(this.t * 1.7) * 0.012);

    const w = arms ? this.grip : 0;
    // both hands bring it in, then one is enough
    this.left.reach(this.v.set(HUG.x + 0.07, HUG.y - 0.02 - chest.y, this.bucket.position.z + 0.012), w);
    this.mouth = 0;
    const b = this.bite;
    if (this.t > 0.9 && mayEat && !this.out) this.bite += dt;
    const top = this.v.set(HUG.x - 0.03, HUG.y + TALL * 0.62 - chest.y, HUG.z - 0.006);
    const dip = smooth(0.25, 0.5, b) - smooth(0.6, 0.78, b);
    const up = smooth(0.66, 0.92, b) - smooth(1.25, 1.75, b);
    top.y += 0.028 - dip * 0.036;
    top.lerp(UP, up);
    this.right.reach(top, w);
    if (b < 0.9 && this.bite >= 0.9 && arms) {
      this.model.updateWorldMatrix(true, true);
      const from = this.model.worldToLocal(this.bones.hand_R.getWorldPosition(new Vector3())).add(new Vector3(0.02, 0.03, 0.03));
      this.toss(from, new Vector3(), 0.4, 0.075);
      this.eaten = this.flying[this.flying.length - 1];
    }
    if (b > 0.95 && b < 1.36) this.mouth = 1;
    else if (b >= 1.45 && b < 2.6) this.mouth = Math.sin((b - 1.45) * 19) > 0.1 ? 1 : 0;
    if (this.bite > BITE) this.bite = -Math.random() * 1.6;
    // a little look up to catch it
    const nod = (smooth(0.85, 1.05, b) - smooth(1.3, 1.6, b)) * w;
    if (nod > 0) this.bones.head.rotateX(-0.16 * nod);
    this.corn.rotation.y = Math.floor(Math.max(0, b) / 0.55) * 0.02;

    for (const f of [...this.flying]) {
      f.t += dt;
      const p = f.t / f.s;
      if (p >= 1) {
        f.mesh.removeFromParent();
        this.flying.splice(this.flying.indexOf(f), 1);
        continue;
      }
      if (p < 0) continue;
      f.mesh.visible = arms;
      // the mouth moves with the head
      if (f === this.eaten) this.model.worldToLocal(this.bones.head.localToWorld(f.to.copy(MOUTH).sub(HEAD)));
      f.mesh.position.lerpVectors(f.from, f.to, p);
      f.mesh.position.y += 4 * f.high * p * (1 - p);
      f.mesh.rotation.set(p * 7, p * 5, 0);
      f.mesh.scale.setScalar(p > 0.86 ? Math.max(0.05, (1 - p) / 0.14) : 1.15);
    }
  }
  private eaten?: { mesh: Mesh };

  dispose() {
    for (const f of this.flying) f.mesh.removeFromParent();
    this.flying = [];
    this.group.removeFromParent();
  }
}

/** Where these bones are at rest */
const CHEST = new Vector3(0, 0.285, 0);
const HEAD = new Vector3(0, 0.425, -0.004);
/** The hand after the throw, seen from the chest */
const UP = new Vector3(-0.115, 0.215, 0.135);

let audio: AudioContext | undefined;
/** Soft pops, made here so there's nothing to download */
export function popSound() {
  audio ??= new AudioContext();
  if (audio.state !== "running") void audio.resume().catch(() => void 0);
  const now = audio.currentTime;
  for (let i = 0; i < 9; i++) {
    const t = now + 0.04 + i * 0.06 + Math.random() * 0.05;
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(260 + Math.random() * 240, t);
    o.frequency.exponentialRampToValueAtTime(900 + Math.random() * 500, t + 0.035);
    g.gain.setValueAtTime(0.05 + Math.random() * 0.04, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
    o.connect(g).connect(audio.destination);
    o.start(t);
    o.stop(t + 0.09);
  }
}
