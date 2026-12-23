/**
 * 8-ball physics on a flat table: rolling with real slip (so stun, follow and
 * draw come by themselves), cushions with open pocket mouths, and drops.
 * Everything is plain arithmetic in fixed steps, so both players get the same
 * shot from the same start.
 *
 * Coordinates are metres from the middle of the cloth: x along the table.
 */
export const W = 2.1;
export const H = 1.05;
export const R = 0.042;
export const STEP = 1 / 400;
/** Speed of the hardest shot, m/s */
export const MAX_SPEED = 9;

const SLIDE = 1.5; // friction while the ball slips, m/s²
const ROLL = 0.22; // and while it rolls
const BALLS_E = 0.985;
const CUSHION_E = 0.78;

export const POCKETS = [-1, 0, 1].flatMap((sx) =>
  [-1, 1].map((sz) => ({ x: sx * (W / 2 + 0.035), z: sz * (H / 2 + (sx ? 0.035 : 0.06)) })),
);
const CATCH = 0.074;

/** Cushions: straight pieces between the pocket mouths */
const RAILS = (() => {
  const a = 0.088;
  const b = W / 2 - 0.1;
  const c = H / 2 - 0.1;
  const out: [number, number, number, number][] = [];
  for (const s of [-1, 1]) {
    out.push([-b, (s * H) / 2, -a, (s * H) / 2], [a, (s * H) / 2, b, (s * H) / 2]);
    out.push([(s * W) / 2, -c, (s * W) / 2, c]);
  }
  return out;
})();

export interface Ball {
  n: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  /** Speed of the rolling surface; equal to the ball's speed once it rolls */
  sx: number;
  sz: number;
  /** Side spin, only given by the cue */
  e: number;
  /** Pocket it fell into */
  gone?: number;
}

export interface Shot {
  /** Direction in radians, atan2(z, x) */
  a: number;
  /** 0 to 1 */
  p: number;
  /** Where the cue hits the ball, -1 to 1: right, up */
  ex: number;
  ey: number;
}

export type Hit = { k: "ball" | "rail" | "pocket"; v: number; a: number; b?: number };

export const ball = (n: number, x: number, z: number): Ball => ({ n, x, z, vx: 0, vz: 0, sx: 0, sz: 0, e: 0 });

/** The triangle, with the balls in a legal order. `mix` picks one of a few */
export function rack(mix = 0): Ball[] {
  const orders = [
    [1, 9, 2, 10, 8, 3, 11, 4, 12, 5, 13, 6, 14, 7, 15],
    [9, 1, 10, 2, 8, 11, 3, 12, 4, 13, 5, 14, 6, 15, 7],
    [3, 12, 5, 6, 8, 14, 9, 2, 15, 1, 10, 7, 13, 4, 11],
    [14, 4, 11, 13, 8, 2, 7, 15, 5, 10, 12, 1, 9, 3, 6],
  ];
  const order = orders[Math.abs(Math.floor(mix)) % orders.length];
  const out = [ball(0, W * 0.27, 0)];
  let i = 0;
  for (let row = 0; row < 5; row++)
    for (let j = 0; j <= row; j++) out.push(ball(order[i++], -W * 0.2 - row * R * 1.76, (j - row / 2) * R * 2.03));
  return out;
}

export function strike(b: Ball, s: Shot) {
  const v = Math.pow(s.p, 1.5) * MAX_SPEED; // finer control on soft shots
  b.vx = Math.cos(s.a) * v;
  b.vz = Math.sin(s.a) * v;
  // hit above the middle and it rolls ahead, below and it spins back
  const roll = s.ey * 0.9 * v + 0.25 * v;
  b.sx = Math.cos(s.a) * roll;
  b.sz = Math.sin(s.a) * roll;
  b.e = s.ex * v * 0.55;
}

/** One fixed step. Returns whether anything still moves */
export function step(balls: Ball[], hits?: Hit[]): boolean {
  const dt = STEP;
  let moving = false;
  for (const b of balls) {
    if (b.gone !== undefined) continue;
    let sp = Math.hypot(b.vx, b.vz);
    const ux = b.vx - b.sx;
    const uz = b.vz - b.sz;
    const slip = Math.hypot(ux, uz);
    if (sp < 0.004 && slip < 0.02) {
      b.vx = b.vz = b.sx = b.sz = b.e = 0;
      continue;
    }
    moving = true;
    if (slip > SLIDE * dt * 3.6) {
      // slipping: friction works on both the ball and its spin
      const f = (SLIDE * dt) / slip;
      b.vx -= ux * f;
      b.vz -= uz * f;
      b.sx += ux * f * 2.5;
      b.sz += uz * f * 2.5;
    } else {
      const f = sp > 0 ? Math.max(0, sp - ROLL * dt) / sp : 0;
      b.vx *= f;
      b.vz *= f;
      b.sx = b.vx;
      b.sz = b.vz;
    }
    b.e *= 1 - 0.9 * dt;
    b.x += b.vx * dt;
    b.z += b.vz * dt;

    // pockets
    for (let i = 0; i < 6; i++) {
      const q = POCKETS[i];
      const out = Math.abs(b.x) > W / 2 + 0.03 || Math.abs(b.z) > H / 2 + 0.03;
      const d = Math.hypot(b.x - q.x, b.z - q.z);
      if (d < CATCH || (out && d < 0.2)) {
        b.gone = i;
        sp = Math.hypot(b.vx, b.vz);
        b.vx = b.vz = b.sx = b.sz = b.e = 0;
        hits?.push({ k: "pocket", v: sp, a: b.n });
        break;
      }
    }
    if (b.gone !== undefined) continue;

    // cushions; their ends are the pocket's jaws
    for (const [x0, z0, x1, z1] of RAILS) {
      const px = Math.max(Math.min(x0, x1), Math.min(Math.max(x0, x1), b.x));
      const pz = Math.max(Math.min(z0, z1), Math.min(Math.max(z0, z1), b.z));
      let nx = b.x - px;
      let nz = b.z - pz;
      const d = Math.hypot(nx, nz);
      if (d >= R || d === 0) continue;
      nx /= d;
      nz /= d;
      b.x = px + nx * R;
      b.z = pz + nz * R;
      const vn = b.vx * nx + b.vz * nz;
      if (vn >= 0) continue;
      const tx = -nz;
      const tz = nx;
      const vt = (b.vx * tx + b.vz * tz) * 0.96 + b.e * 0.55;
      b.e *= 0.45;
      const back = -vn * CUSHION_E;
      b.vx = nx * back + tx * vt;
      b.vz = nz * back + tz * vt;
      b.sx = b.vx * 0.55;
      b.sz = b.vz * 0.55;
      hits?.push({ k: "rail", v: -vn, a: b.n });
    }
  }

  // ball against ball
  for (let i = 0; i < balls.length; i++) {
    const a = balls[i];
    if (a.gone !== undefined) continue;
    for (let j = i + 1; j < balls.length; j++) {
      const b = balls[j];
      if (b.gone !== undefined) continue;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const dd = dx * dx + dz * dz;
      if (dd >= 4 * R * R || dd === 0) continue;
      const d = Math.sqrt(dd);
      const nx = dx / d;
      const nz = dz / d;
      const push = (2 * R - d) / 2;
      a.x -= nx * push;
      a.z -= nz * push;
      b.x += nx * push;
      b.z += nz * push;
      const v = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
      if (v <= 0) continue;
      const k = (v * (1 + BALLS_E)) / 2;
      a.vx -= nx * k;
      a.vz -= nz * k;
      b.vx += nx * k;
      b.vz += nz * k;
      moving = true;
      hits?.push({ k: "ball", v, a: a.n, b: b.n });
    }
  }
  return moving;
}

/** Where the cue ball would touch something first, for the aiming line */
export function aimLine(balls: Ball[], a: number) {
  const c = balls.find((b) => b.n === 0)!;
  const dx = Math.cos(a);
  const dz = Math.sin(a);
  let best = Infinity;
  let hit: Ball | undefined;
  for (const b of balls) {
    if (b.n === 0 || b.gone !== undefined) continue;
    const ox = b.x - c.x;
    const oz = b.z - c.z;
    const t = ox * dx + oz * dz;
    if (t <= 0) continue;
    const off = ox * ox + oz * oz - t * t;
    if (off >= 4 * R * R) continue;
    const at = t - Math.sqrt(4 * R * R - off);
    if (at < best) {
      best = Math.max(0, at);
      hit = b;
    }
  }
  const wall = Math.min(
    dx > 0 ? (W / 2 - R - c.x) / dx : dx < 0 ? (-W / 2 + R - c.x) / dx : Infinity,
    dz > 0 ? (H / 2 - R - c.z) / dz : dz < 0 ? (-H / 2 + R - c.z) / dz : Infinity,
  );
  if (wall < best) {
    best = Math.max(0, wall);
    hit = undefined;
  }
  const x = c.x + dx * best;
  const z = c.z + dz * best;
  let to: { x: number; z: number } | undefined;
  if (hit) {
    const l = Math.hypot(hit.x - x, hit.z - z) || 1;
    to = { x: (hit.x - x) / l, z: (hit.z - z) / l };
  }
  return { x, z, hit, to };
}

/** Whether the cue ball may be put down here */
export function canPlace(balls: Ball[], x: number, z: number) {
  if (Math.abs(x) > W / 2 - R || Math.abs(z) > H / 2 - R) return false;
  return balls.every((b) => b.n === 0 || b.gone !== undefined || Math.hypot(b.x - x, b.z - z) > 2 * R + 0.001);
}
