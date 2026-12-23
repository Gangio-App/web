import { type Ball, type Hit, R, type Shot, W, ball, canPlace, rack } from "./physics";

/**
 * 8-ball for two: who plays, whose turn it is and what a shot means. The one
 * who shoots works it out and sends the new state to everyone; a higher
 * version wins, and on a tie the smaller sender id, so all screens agree.
 */
export type Group = "solid" | "stripe";
export type Phase = "free" | "aim" | "roll" | "place" | "over";
export type Note = "break" | "scratch" | "nohit" | "wrong" | "early8" | "win" | "won8" | "left" | "time" | "solid" | "stripe" | "again";

export interface PoolState {
  v: number;
  by: string;
  players: [string | null, string | null];
  turn: 0 | 1;
  /** What the first player has to pot; the other one gets the rest */
  first: Group | null;
  phase: Phase;
  /** x, z per ball 0 to 15; null once it's down */
  balls: ([number, number] | null)[];
  broke: boolean;
  winner?: 0 | 1;
  /** What just happened, for the line under the score */
  note?: { k: Note; who: 0 | 1 };
}

export type PoolPacket =
  | { k: "state"; s: PoolState }
  | { k: "shot"; v: number; s: Shot }
  /** Where the shooter points, a few times a second */
  | { k: "aim"; a: number; p: number }
  /** Where the cue ball is being held */
  | { k: "hold"; x: number; z: number };

export const SECONDS_PER_SHOT = 60;

const spots = (balls: Ball[]) => {
  const out: PoolState["balls"] = Array(16).fill(null);
  for (const b of balls) if (b.gone === undefined) out[b.n] = [Math.round(b.x * 1e5) / 1e5, Math.round(b.z * 1e5) / 1e5];
  return out;
};

export const toBalls = (s: PoolState): Ball[] =>
  s.balls.map((p, n) => (p ? ball(n, p[0], p[1]) : { ...ball(n, 0, 0), gone: 0 }));

export const freshState = (): PoolState => ({
  v: 0,
  by: "",
  players: [null, null],
  turn: 0,
  first: null,
  phase: "free",
  balls: spots(rack()),
  broke: false,
});

export const seatOf = (s: PoolState, id: string) => (s.players[0] === id ? 0 : s.players[1] === id ? 1 : undefined);

export const groupOf = (s: PoolState, who: 0 | 1): Group | null =>
  s.first === null ? null : who === 0 ? s.first : s.first === "solid" ? "stripe" : "solid";

export const isGroup = (n: number, g: Group) => (g === "solid" ? n >= 1 && n <= 7 : n >= 9);
export const leftOf = (s: PoolState, g: Group) => s.balls.map((b, n) => (b && isGroup(n, g) ? n : 0)).filter(Boolean);

const next = (s: PoolState, by: string, to: Partial<PoolState>): PoolState => ({ ...s, note: undefined, ...to, v: s.v + 1, by });

/** A new game with the same people; `starts` breaks */
export function newGame(s: PoolState, by: string, starts: 0 | 1): PoolState {
  return next(s, by, { turn: starts, first: null, phase: "aim", balls: spots(rack(s.v)), broke: false, winner: undefined, note: { k: "break", who: starts } });
}

/** Take a free place. Alone you can practise; the second one starts a real game */
export function join(s: PoolState, id: string): PoolState | undefined {
  if (seatOf(s, id) !== undefined) return;
  const at = s.players[0] === null ? 0 : s.players[1] === null ? 1 : undefined;
  if (at === undefined) return;
  const players: PoolState["players"] = [...s.players];
  players[at] = id;
  const full = !!(players[0] && players[1]);
  return newGame({ ...s, players }, id, full ? ((1 - at) as 0 | 1) : at);
}

export function leave(s: PoolState, id: string, by: string): PoolState | undefined {
  const at = seatOf(s, id);
  if (at === undefined) return;
  const players: PoolState["players"] = [...s.players];
  players[at] = null;
  const other = (1 - at) as 0 | 1;
  if (!players[other]) return { ...freshState(), v: s.v + 1, by };
  // whoever stays can go on alone until someone new comes
  return { ...newGame({ ...s, players }, by, other), note: { k: "left", who: at } };
}

/** The turn ran out: the other one may place the cue ball */
export const timeUp = (s: PoolState, by: string) =>
  next(s, by, { turn: s.players[1 - s.turn] ? ((1 - s.turn) as 0 | 1) : s.turn, phase: "place", note: { k: "time", who: s.turn } });

/** The cue ball was put down */
export const placed = (s: PoolState, by: string, x: number, z: number) =>
  next(s, by, { phase: "aim", balls: s.balls.map((b, n) => (n === 0 ? [x, z] : b)) });

/** The middle spot, or the closest free one behind it */
function free(balls: Ball[], x: number) {
  for (let i = 0; i < 40; i++) {
    const at = x + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * R * 0.8;
    if (canPlace(balls.filter((b) => b.gone === undefined), at, 0)) return at;
  }
  return x;
}

/** Everything stopped: what did that shot do? */
export function judge(s: PoolState, by: string, balls: Ball[], hits: Hit[]): PoolState {
  const me = s.turn;
  const two = !!s.players[1 - me];
  const other = (two ? 1 - me : me) as 0 | 1;
  const down = hits.filter((h) => h.k === "pocket").map((h) => h.a);
  const touch = hits.find((h) => h.k === "ball" && (h.a === 0 || h.b === 0));
  const hit = touch ? (touch.a === 0 ? touch.b! : touch.a) : undefined;
  const mine = groupOf(s, me);
  const cleared = !!mine && leftOf(s, mine).length === 0;

  let foul: Note | undefined;
  if (down.includes(0)) foul = "scratch";
  else if (hit === undefined) foul = "nohit";
  else if (s.broke && mine && (cleared ? hit !== 8 : !isGroup(hit, mine))) foul = "wrong";
  else if (s.broke && !mine && hit === 8) foul = "wrong";

  if (down.includes(8)) {
    if (s.broke) {
      const won = cleared && !foul;
      const winner = won ? me : other;
      return next(s, by, { phase: "over", balls: spots(balls), winner, note: { k: won ? "win" : two ? "early8" : "won8", who: won ? me : winner } });
    }
    // on the break it just comes back
    const b = balls.find((q) => q.n === 8)!;
    b.gone = undefined;
    b.x = free(balls.filter((q) => q.n !== 8), -W * 0.2);
    b.z = 0;
  }
  let first = s.first;
  let note: PoolState["note"];
  const potted = down.filter((n) => n !== 0 && n !== 8);
  if (!first && s.broke && !foul && potted.length) {
    const g: Group = isGroup(potted[0], "solid") ? "solid" : "stripe";
    first = me === 0 ? g : g === "solid" ? "stripe" : "solid";
    note = { k: g, who: me };
  }
  const own = first ? (me === 0 ? first : first === "solid" ? "stripe" : "solid") : null;
  const again = !foul && potted.some((n) => !own || isGroup(n, own));
  if (foul) note = { k: foul, who: me };
  else if (!note && again) note = { k: "again", who: me };
  if (down.includes(0)) {
    const c = balls.find((q) => q.n === 0)!;
    c.gone = undefined;
    c.x = free(balls.filter((q) => q.n !== 0), W * 0.27);
    c.z = 0;
  }
  return next(s, by, { turn: foul || !again ? other : me, first, phase: foul ? "place" : "aim", balls: spots(balls), broke: true, note });
}

/** Should someone's state replace ours? Only players and people sitting down may change it */
export function accepts(mine: PoolState, theirs: PoolState, from: string) {
  if (theirs.v < mine.v || (theirs.v === mine.v && !(theirs.by < mine.by))) return false;
  const inGame = seatOf(mine, from) !== undefined || seatOf(theirs, from) !== undefined;
  const empty = mine.v === 0 || !(mine.players[0] && mine.players[1]);
  return inGame || empty;
}

const num = (v: unknown, lim: number) => (typeof v === "number" && Number.isFinite(v) ? Math.max(-lim, Math.min(lim, v)) : 0);
const PHASES: Phase[] = ["free", "aim", "roll", "place", "over"];

/** A packet from the network, made safe */
export function cleanPool(m: unknown): PoolPacket | undefined {
  const o = m as Record<string, unknown> | null;
  if (!o || typeof o !== "object") return;
  if (o.k === "aim") return { k: "aim", a: num(o.a, 10), p: num(o.p, 1) };
  if (o.k === "hold") return { k: "hold", x: num(o.x, W), z: num(o.z, W) };
  if (o.k === "shot") {
    const s = (o.s ?? {}) as Record<string, unknown>;
    return { k: "shot", v: num(o.v, 1e9), s: { a: num(s.a, 10), p: num(s.p, 1), ex: num(s.ex, 1), ey: num(s.ey, 1) } };
  }
  if (o.k !== "state") return;
  const s = o.s as PoolState;
  if (!s || !Array.isArray(s.players) || !Array.isArray(s.balls) || s.balls.length !== 16) return;
  const id = (v: unknown) => (typeof v === "string" ? v.slice(0, 64) : null);
  return {
    k: "state",
    s: {
      v: num(s.v, 1e9),
      by: id(s.by) ?? "",
      players: [id(s.players[0]), id(s.players[1])],
      turn: s.turn === 1 ? 1 : 0,
      first: s.first === "solid" || s.first === "stripe" ? s.first : null,
      phase: PHASES.includes(s.phase) ? s.phase : "aim",
      balls: s.balls.map((b) => (Array.isArray(b) ? [num(b[0], W), num(b[1], W)] : null)),
      broke: !!s.broke,
      winner: s.winner === 0 || s.winner === 1 ? s.winner : undefined,
      note: s.note && typeof s.note.k === "string" ? { k: s.note.k, who: s.note.who === 1 ? 1 : 0 } : undefined,
    },
  };
}
