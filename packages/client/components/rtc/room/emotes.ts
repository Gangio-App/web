import {
  AdditiveBlending,
  CylinderGeometry,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  RingGeometry,
  DoubleSide,
  type Object3D,
} from "three";

/**
 * Signature 3D effects for costume emotes:
 * - samurai_slash: spawns a bamboo stalk in front of the character, slices it at 0.45s, and lets the top half slide & fall
 * - ninja_vanish: spawns expanding smoke puffs at 0.42s and briefly hides the character model until 0.88s
 */
export class EmoteFx {
  readonly kind: "samurai_slash" | "ninja_vanish";
  private root = new Group();
  private t = 0;
  private dur: number;
  private sliced = false;
  private smoked = false;
  private bottom?: Group;
  private top?: Group;
  private slash?: Mesh;
  private puffs: { m: Mesh; vx: number; vy: number; vz: number; s: number }[] = [];
  private disposables: { dispose(): void }[] = [];

  constructor(
    kind: "samurai_slash" | "ninja_vanish",
    private parent: Object3D,
    private model: Object3D,
  ) {
    this.kind = kind;
    this.dur = kind === "samurai_slash" ? 1.6 : 1.5;
    parent.add(this.root);
    if (kind === "samurai_slash") this.setupBamboo();
  }

  private track<T extends { dispose(): void }>(x: T) {
    this.disposables.push(x);
    return x;
  }

  private setupBamboo() {
    const stalkMat = this.track(new MeshStandardMaterial({ color: "#58b352", roughness: 0.45 }));
    const nodeMat = this.track(new MeshStandardMaterial({ color: "#3d8739", roughness: 0.55 }));
    const cutMat = this.track(new MeshStandardMaterial({ color: "#d9e8a8", roughness: 0.7 }));

    const makeSeg = (h: number, withCutTop: boolean, withCutBot: boolean) => {
      const g = new Group();
      const body = new Mesh(this.track(new CylinderGeometry(0.038, 0.042, h, 10)), stalkMat);
      body.position.y = h / 2;
      body.castShadow = true;
      g.add(body);
      const ring = new Mesh(this.track(new CylinderGeometry(0.045, 0.045, 0.018, 10)), nodeMat);
      ring.position.y = h * 0.5;
      g.add(ring);
      if (withCutTop) {
        const cap = new Mesh(this.track(new CylinderGeometry(0.037, 0.037, 0.008, 10)), cutMat);
        cap.position.y = h;
        g.add(cap);
      }
      if (withCutBot) {
        const cap = new Mesh(this.track(new CylinderGeometry(0.037, 0.037, 0.008, 10)), cutMat);
        cap.position.y = 0;
        g.add(cap);
      }
      return g;
    };

    const holder = new Group();
    // Placed in front of the character (+Z in Three.js model space, matching facing)
    holder.position.set(0, 0, 0.52);

    this.bottom = makeSeg(0.56, true, false);
    this.top = makeSeg(0.52, false, true);
    this.top.position.set(0, 0.56, 0);
    holder.add(this.bottom, this.top);
    this.root.add(holder);

    const arcGeo = this.track(new RingGeometry(0.32, 0.44, 24, 1, -0.9, 2.2));
    const arcMat = this.track(
      new MeshBasicMaterial({
        color: "#e6fbff",
        transparent: true,
        opacity: 0,
        side: DoubleSide,
        blending: AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.slash = new Mesh(arcGeo, arcMat);
    this.slash.position.set(0, 0.58, 0.36);
    this.slash.rotation.set(-0.35, 0.2, -0.55);
    this.root.add(this.slash);
  }

  private spawnSmoke() {
    const geo = this.track(new IcosahedronGeometry(0.16, 1));
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + Math.random() * 0.3;
      const mat = this.track(
        new MeshStandardMaterial({
          color: i % 2 === 0 ? "#e8e6f2" : "#c6c1db",
          roughness: 0.95,
          transparent: true,
          opacity: 0.9,
          depthWrite: false,
        }),
      );
      const m = new Mesh(geo, mat);
      const y = 0.2 + (i % 3) * 0.24;
      m.position.set(Math.cos(a) * 0.14, y, Math.sin(a) * 0.14);
      m.scale.setScalar(0.35);
      this.root.add(m);
      this.puffs.push({
        m,
        vx: Math.cos(a) * (0.9 + Math.random() * 0.6),
        vy: 0.45 + Math.random() * 0.6,
        vz: Math.sin(a) * (0.9 + Math.random() * 0.6),
        s: 0.8 + Math.random() * 0.6,
      });
    }
  }

  update(dt: number): boolean {
    this.t += dt;

    if (this.kind === "samurai_slash") {
      if (this.slash) {
        const mat = this.slash.material as MeshBasicMaterial;
        if (this.t >= 0.38 && this.t <= 0.62) {
          const u = (this.t - 0.38) / 0.24;
          mat.opacity = Math.sin(u * Math.PI) * 0.85;
          this.slash.scale.setScalar(0.9 + u * 0.35);
        } else {
          mat.opacity = 0;
        }
      }
      if (this.t >= 0.46 && this.top) {
        if (!this.sliced) this.sliced = true;
        const u = Math.min(1, (this.t - 0.46) / 0.65);
        // Slide along the diagonal cut, then drop & tip over
        this.top.position.set(0.18 * u, 0.56 - 0.54 * u * u, -0.05 * u);
        this.top.rotation.z = -1.25 * u;
      }
      if (this.t > 1.25) {
        const fade = Math.max(0, 1 - (this.t - 1.25) / 0.35);
        this.root.scale.setScalar(Math.max(0.001, fade));
      }
    } else {
      if (this.t >= 0.42 && !this.smoked) {
        this.smoked = true;
        this.spawnSmoke();
      }
      this.model.visible = this.t < 0.46 || this.t > 0.9;
      for (const p of this.puffs) {
        p.m.position.x += p.vx * dt;
        p.m.position.y += p.vy * dt;
        p.m.position.z += p.vz * dt;
        p.vx *= 0.93;
        p.vz *= 0.93;
        p.vy *= 0.95;
        const age = Math.max(0, this.t - 0.42);
        const u = Math.min(1, age / 0.85);
        p.m.scale.setScalar(p.s * (0.4 + Math.sin(u * Math.PI) * 1.1));
        (p.m.material as MeshStandardMaterial).opacity = Math.max(0, 0.9 * (1 - u));
      }
    }

    return this.t < this.dur;
  }

  dispose() {
    this.model.visible = true;
    this.root.removeFromParent();
    for (const d of this.disposables) d.dispose();
    this.disposables = [];
  }
}
