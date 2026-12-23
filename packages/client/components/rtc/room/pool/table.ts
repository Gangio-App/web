import {
  CanvasTexture,
  CircleGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Quaternion,
  TorusGeometry,
  SphereGeometry,
  SRGBColorSpace,
  Vector3,
} from "three";

import { shadowMaterial } from "../character";
import { type Ball, H, type Hit, POCKETS, R, STEP, type Shot, W, aimLine, canPlace, step, strike } from "./physics";
import { type PoolPacket, type PoolState, SECONDS_PER_SHOT, accepts, freshState, join, judge, leave, newGame, placed, seatOf, timeUp, toBalls } from "./rules";

const COLORS = ["#fffaf0", "#ffd23f", "#3f7bff", "#ff5a5a", "#8a5cff", "#ff9440", "#2fbf7f", "#b0453f", "#26203a"];
/** Colour of a ball, for the screen and the score */
export const ballColor = (n: number) => (n > 8 ? COLORS[n - 8] : COLORS[n]);

/** Where the table stands in the room */
export interface TableSpot {
  x: number;
  y: number;
  z: number;
}

/** What the screen shows about the game */
export interface PoolView {
  state: PoolState;
  /** Our seat, if we play */
  me?: 0 | 1;
  /** It's our turn and nothing rolls */
  ready: boolean;
  /** Placing the cue ball */
  placing: boolean;
  power: number;
  spin: { x: number; y: number };
  /** When the turn runs out, performance.now() */
  until: number;
}

export interface PoolEvents {
  send(m: PoolPacket, fast?: boolean): void;
  changed(v: PoolView): void;
  sound?(h: Hit): void;
}

/** Numbered ball picture: two poles with the number, a stripe for 9 to 15 */
function skin(n: number) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 128;
  const g = c.getContext("2d")!;
  g.fillStyle = n > 8 ? "#fffaf0" : ballColor(n);
  g.fillRect(0, 0, 256, 128);
  if (n > 8) {
    g.fillStyle = ballColor(n);
    g.fillRect(0, 34, 256, 60);
  }
  for (const x of n ? [64, 192] : []) {
    g.fillStyle = "#fffaf0";
    g.beginPath();
    g.arc(x, 64, 21, 0, 7);
    g.fill();
    g.fillStyle = "#2a2140";
    g.font = "800 26px system-ui, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(String(n), x, 66);
  }
  if (!n) {
    // a small dot, so its spin can be seen
    g.fillStyle = "#ff8fc0";
    for (const x of [64, 192]) {
      g.beginPath();
      g.arc(x, 64, 8, 0, 7);
      g.fill();
    }
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

/**
 * The 8-ball table in the clubhouse: draws balls, cue and aiming line, runs
 * the shots, and keeps the game the same for everyone in the room.
 */
export class PoolTable {
  readonly group = new Group();
  state = freshState();
  balls: Ball[] = toBalls(this.state);
  /** Direction of the shot, atan2(z, x) */
  angle = Math.PI;
  power = 0;
  spin = { x: 0, y: 0 };
  /** After the cue moves forward, seconds; the character plays its "shoot" move */
  shotAt = -10;
  private rolling?: { from: number; done: number; hits: Hit[]; mine: boolean; v: number };
  private waiting?: PoolState;
  private meshes: Mesh[] = [];
  private shadows: Mesh[] = [];
  private drops = new Map<number, number>();
  private cue = new Group();
  private line: Mesh;
  private ghost: Mesh;
  private to: Mesh;
  private until = 0;
  private lastAim = 0;
  private hold?: { x: number; z: number };
  private trash: { dispose(): void }[] = [];

  constructor(
    readonly at: TableSpot,
    readonly selfId: string,
    private events: PoolEvents,
  ) {
    const keep = <T extends { dispose(): void }>(x: T) => (this.trash.push(x), x);
    this.group.position.set(at.x, at.y, at.z);
    const geo = keep(new SphereGeometry(R, 24, 16));
    // the cloth is baked, so every ball brings its own little shadow
    const dot = keep(new CircleGeometry(R * 1.7, 20));
    const dark = keep(shadowMaterial());
    dark.toneMapped = false;
    for (let n = 0; n < 16; n++) {
      const map = keep(skin(n));
      const m = new Mesh(geo, keep(new MeshStandardMaterial({ map, roughness: 0.18, emissive: "#ffffff", emissiveMap: map, emissiveIntensity: 0 })));
      m.castShadow = true;
      m.quaternion.setFromAxisAngle(new Vector3(0.3, 1, 0.2).normalize(), n * 1.7);
      this.group.add(m);
      this.meshes.push(m);
      const s = new Mesh(dot, dark);
      s.rotation.x = -Math.PI / 2;
      this.group.add(s);
      this.shadows.push(s);
    }
    const wood = keep(new MeshStandardMaterial({ color: "#f0cf9c", roughness: 0.5 }));
    const grip = keep(new MeshStandardMaterial({ color: "#ff5fa8", roughness: 0.45 }));
    const tip = keep(new MeshStandardMaterial({ color: "#5b8cff", roughness: 0.8 }));
    // the cue points along -Y from its tip at 0
    for (const [r0, r1, len, from, mat] of [
      [0.009, 0.0125, 0.7, 0.012, wood],
      [0.0165, 0.019, 0.46, 0.712, grip],
      [0.0085, 0.0085, 0.012, 0, tip],
    ] as const) {
      const m = new Mesh(keep(new CylinderGeometry(r0, r1, len, 14)), mat);
      m.position.y = -from - len / 2;
      m.castShadow = true;
      this.cue.add(m);
    }
    const white = keep(new MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.92, depthWrite: false, toneMapped: false }));
    const bar = keep(new CylinderGeometry(0.0095, 0.0095, 1, 8));
    this.line = new Mesh(bar, white);
    this.to = new Mesh(bar, white);
    this.ghost = new Mesh(keep(new TorusGeometry(R * 0.86, 0.007, 6, 32)), white);
    this.ghost.rotation.x = -Math.PI / 2;
    this.group.add(this.cue, this.line, this.to, this.ghost);
    this.sync();
  }

  // ---------- for the screen ----------

  get me() {
    return seatOf(this.state, this.selfId);
  }
  get playing() {
    return this.me !== undefined;
  }
  get shooter() {
    return this.state.players[this.state.turn];
  }
  get busy() {
    return !!this.rolling;
  }
  get ready() {
    return this.shooter === this.selfId && this.state.phase === "aim" && !this.rolling;
  }
  get placing() {
    return this.shooter === this.selfId && this.state.phase === "place" && !this.rolling;
  }

  view(): PoolView {
    return { state: this.state, me: this.me, ready: this.ready, placing: this.placing, power: this.power, spin: this.spin, until: this.until };
  }

  private tell() {
    this.events.changed(this.view());
  }

  // ---------- what we do ----------

  /** Take a place; false when both are taken */
  join() {
    const s = join(this.state, this.selfId);
    if (s) this.publish(s);
    return !!s;
  }
  leave() {
    const s = leave(this.state, this.selfId, this.selfId);
    if (s) this.publish(s);
  }
  /** Someone left the call or walked away */
  drop(id: string) {
    if (this.state.players[1 - (this.me ?? 0)] !== id && this.playing) return;
    const s = this.playing || !this.state.players.some((p) => p && p !== id) ? leave(this.state, id, this.selfId) : undefined;
    if (s) this.publish(s);
  }
  again() {
    if (!this.playing || this.state.phase !== "over") return;
    const lost = this.state.winner === undefined ? this.state.turn : ((1 - this.state.winner) as 0 | 1);
    this.publish(newGame(this.state, this.selfId, this.state.players[lost] ? lost : ((1 - lost) as 0 | 1)));
  }
  setSpin(x: number, y: number) {
    const l = Math.max(1, Math.hypot(x, y));
    this.spin = { x: x / l, y: y / l };
    this.tell();
  }
  setPower(p: number) {
    this.power = Math.max(0, Math.min(1, p));
    this.tell();
  }

  /** Point at a place on the cloth (room coordinates) */
  pointAt(x: number, z: number) {
    const lx = x - this.at.x;
    const lz = z - this.at.z;
    if (this.placing) {
      const px = Math.max(-W / 2 + R, Math.min(W / 2 - R, lx));
      const pz = Math.max(-H / 2 + R, Math.min(H / 2 - R, lz));
      if (canPlace(this.balls, px, pz)) {
        this.hold = { x: px, z: pz };
        this.balls[0].x = px;
        this.balls[0].z = pz;
        this.balls[0].gone = undefined;
      }
      return;
    }
    if (!this.ready) return;
    const c = this.balls[0];
    if (Math.hypot(lx - c.x, lz - c.z) > R) this.angle = Math.atan2(lz - c.z, lx - c.x);
  }
  turn(by: number) {
    if (this.ready) this.angle += by;
  }

  /** Put the cue ball down where it is held */
  place() {
    if (!this.placing) return;
    const c = this.balls[0];
    this.hold = undefined;
    this.publish(placed(this.state, this.selfId, c.x, c.z));
  }

  shoot(power = this.power) {
    if (!this.ready || power < 0.03) return;
    const s: Shot = { a: this.angle, p: power, ex: this.spin.x, ey: this.spin.y };
    this.events.send({ k: "shot", v: this.state.v, s });
    this.roll(s, true);
    this.power = 0;
    this.spin = { x: 0, y: 0 };
    this.tell();
  }

  // ---------- sync ----------

  private publish(s: PoolState) {
    this.events.send({ k: "state", s });
    this.take(s);
  }

  private take(s: PoolState) {
    const fresh = s.turn !== this.state.turn || s.phase !== this.state.phase || s.v !== this.state.v;
    this.state = s;
    this.waiting = undefined;
    this.rolling = undefined;
    this.hold = undefined;
    this.sync();
    if (fresh) {
      this.until = performance.now() + SECONDS_PER_SHOT * 1000;
      this.power = 0;
      if (this.ready) {
        // start by pointing at the pack
        const c = this.balls[0];
        const b = this.balls.filter((q) => q.n && q.gone === undefined).sort((p, q) => Math.hypot(p.x - c.x, p.z - c.z) - Math.hypot(q.x - c.x, q.z - c.z))[0];
        if (b) this.angle = Math.atan2(b.z - c.z, b.x - c.x);
      }
    }
    this.tell();
  }

  private sync() {
    this.balls = toBalls(this.state);
    this.drops.clear();
  }

  receive(from: string, m: PoolPacket) {
    switch (m.k) {
      case "state":
        if (!accepts(this.state, m.s, from)) return;
        // let the balls finish rolling first, unless the game itself changed
        if (this.rolling && m.s.players[0] === this.state.players[0] && m.s.players[1] === this.state.players[1]) this.waiting = m.s;
        else this.take(m.s);
        return;
      case "shot":
        if (from !== this.shooter || m.v !== this.state.v || this.rolling) return;
        this.angle = m.s.a;
        this.roll(m.s, false);
        this.tell();
        return;
      case "aim":
        if (from !== this.shooter || this.rolling) return;
        this.angle = m.a;
        this.power = m.p;
        return;
      case "hold":
        if (from !== this.shooter || this.state.phase !== "place") return;
        this.balls[0].x = m.x;
        this.balls[0].z = m.z;
        this.balls[0].gone = undefined;
    }
  }

  /** For someone who just came in */
  hello(send: (m: PoolPacket) => void) {
    if (this.state.v) send({ k: "state", s: this.state });
  }

  private roll(s: Shot, mine: boolean) {
    this.shotAt = performance.now();
    // the cue needs a moment to reach the ball
    this.rolling = { from: performance.now() + 240, done: 0, hits: [], mine, v: this.state.v };
    strike(this.balls[0], s);
  }

  private last = new Map<number, { x: number; z: number }>();
  private q = new Quaternion();
  private v = new Vector3();

  /** `hand`: where the shooter's right hand is, in the room */
  update(now: number, hand?: Vector3) {
    const r = this.rolling;
    if (r && now > r.from) {
      // by the clock, so a tab in the background ends in the same place
      const want = Math.min(40, (now - r.from) / 1000);
      let moving = true;
      while (r.done < want && moving) {
        const n = r.hits.length;
        moving = step(this.balls, r.hits);
        r.done += STEP;
        for (let i = n; i < r.hits.length; i++) {
          const h = r.hits[i];
          if (h.k === "pocket") this.drops.set(h.a, now);
          if (want - r.done < 0.1) this.events.sound?.(h);
        }
      }
      if (!moving || want >= 40) {
        if (r.mine) this.publish(judge(this.state, this.selfId, this.balls, r.hits));
        else if (this.waiting) this.take(this.waiting);
        else if (want > r.done + 6) this.rolling = undefined; // the shooter vanished; the timer sorts it out
      }
    }

    // turns run out: the shooter's own clock first, the other player as a backup
    const live = (this.state.phase === "aim" || this.state.phase === "place") && !this.rolling && this.state.players[0] && this.state.players[1];
    if (live && this.playing && now > this.until + (this.shooter === this.selfId ? 0 : 6000)) this.publish(timeUp(this.state, this.selfId));

    for (const b of this.balls) {
      const m = this.meshes[b.n];
      const p = this.last.get(b.n);
      if (b.gone !== undefined) {
        // roll into the pocket and fall
        const t = this.drops.has(b.n) ? (now - this.drops.get(b.n)!) / 260 : 2;
        m.visible = t < 1;
        const to = POCKETS[b.gone];
        m.position.set(b.x + (to.x - b.x) * Math.min(1, t * 1.6), R - t * t * 0.16, b.z + (to.z - b.z) * Math.min(1, t * 1.6));
        this.last.delete(b.n);
        this.shadows[b.n].visible = false;
        continue;
      }
      m.visible = true;
      const lifted = b.n === 0 && this.state.phase === "place" && !this.rolling;
      m.position.set(b.x, R + (lifted ? 0.05 + Math.sin(now / 240) * 0.008 : 0), b.z);
      // away from the lamp, and further when the ball is held up
      const s = this.shadows[b.n];
      s.visible = true;
      s.position.set(b.x - R * (lifted ? 0.9 : 0.25), 0.003, b.z - R * (lifted ? 1.4 : 0.4));
      if (p) {
        const dx = b.x - p.x;
        const dz = b.z - p.z;
        const d = Math.hypot(dx, dz);
        if (d > 1e-5 && d < 0.3) m.quaternion.premultiply(this.q.setFromAxisAngle(this.v.set(dz / d, 0, -dx / d), d / R));
      }
      this.last.set(b.n, { x: b.x, z: b.z });
    }

    // cue, aiming line and where the first ball goes
    const c = this.balls[0];
    const since = (now - this.shotAt) / 1000;
    const aiming = this.state.phase === "aim" && !this.rolling && !!this.shooter;
    const swing = !!r && since < 0.5;
    this.cue.visible = aiming || swing;
    if (this.cue.visible) {
      const start = swing ? this.shotFrom : { x: c.x, z: c.z };
      if (!swing) this.shotFrom = { x: c.x, z: c.z };
      const pull = swing ? (since < 0.24 ? 0.12 * (1 - (since / 0.24) ** 3) - 0.0 : 0) : 0.03 + this.power * 0.24;
      const dx = Math.cos(this.angle);
      const dz = Math.sin(this.angle);
      const back = this.v.set(-dx, 0.13, -dz);
      if (this.playing) back.y = 0.24; // seen from above: over the rail, not through it
      else if (hand) {
        // along the arm, so it really is in the hand
        back.set(hand.x - this.at.x - start.x, hand.y - this.at.y - R, hand.z - this.at.z - start.z);
        const l = Math.hypot(back.x, back.z) || 1;
        back.set(-dx, Math.max(0.09, Math.min(0.5, back.y / l)), -dz);
      }
      back.normalize();
      this.cue.position.set(start.x + back.x * (R + pull), R + 0.006 + back.y * (R + pull), start.z + back.z * (R + pull));
      this.cue.quaternion.setFromUnitVectors(new Vector3(0, -1, 0), back);
    }
    const show = aiming && this.shooter === this.selfId;
    this.line.visible = this.ghost.visible = show;
    this.to.visible = false;
    if (show) {
      const a = aimLine(this.balls, this.angle);
      bar(this.line, c.x + Math.cos(this.angle) * R, c.z + Math.sin(this.angle) * R, a.x, a.z);
      this.ghost.position.set(a.x, R, a.z);
      if (a.to && a.hit) {
        this.to.visible = true;
        bar(this.to, a.hit.x + a.to.x * R, a.hit.z + a.to.z * R, a.hit.x + a.to.x * (R + 0.2), a.hit.z + a.to.z * (R + 0.2));
      }
    }
    // tell the others where we point
    if (this.shooter === this.selfId && !this.rolling && now - this.lastAim > 100) {
      this.lastAim = now;
      if (this.placing && this.hold) this.events.send({ k: "hold", x: this.hold.x, z: this.hold.z }, true);
      else if (this.ready && this.state.players[0] !== null) this.events.send({ k: "aim", a: Math.round(this.angle * 1e4) / 1e4, p: Math.round(this.power * 100) / 100 }, true);
    }
  }
  private shotFrom = { x: 0, z: 0 };

  /** Where the shooter stands: behind the cue ball, outside the rails */
  stand(from = this.balls[0]): { x: number; z: number; yaw: number } {
    const dx = -Math.cos(this.angle);
    const dz = -Math.sin(this.angle);
    const mx = W / 2 + 0.44;
    const mz = H / 2 + 0.44;
    const t = Math.min(dx > 0 ? (mx - from.x) / dx : dx < 0 ? (-mx - from.x) / dx : 9, dz > 0 ? (mz - from.z) / dz : dz < 0 ? (-mz - from.z) / dz : 9);
    // beside the cue line, on the side of the arm that holds it
    const side = 0.12;
    return { x: this.at.x + from.x + dx * t + dz * side, z: this.at.z + from.z + dz * t - dx * side, yaw: Math.atan2(-dx, -dz) };
  }

  /** Balls light up with the room */
  setLight(k: number) {
    for (const m of this.meshes) {
      const mat = m.material as MeshStandardMaterial;
      mat.emissiveIntensity = k;
    }
  }

  dispose() {
    this.group.removeFromParent();
    this.trash.forEach((x) => x.dispose());
  }
}

/** Lay a thin bar from one point to another, at ball height */
function bar(m: Mesh, x0: number, z0: number, x1: number, z1: number) {
  const l = Math.max(0.001, Math.hypot(x1 - x0, z1 - z0));
  m.position.set((x0 + x1) / 2, R, (z0 + z1) / 2);
  m.scale.set(1, l, 1);
  m.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), new Vector3((x1 - x0) / l, 0, (z1 - z0) / l));
}
