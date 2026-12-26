import { Chess, type PieceSymbol, type Square } from "chess.js";
import {
  CircleGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Ray,
  RingGeometry,
  Vector3,
} from "three";

import { type PieceName, loadGamePieces } from "../gamepieces";

export interface ChessState {
  players: [string | null, string | null];
  fen: string;
  turn: "w" | "b";
  over: boolean;
  winner?: 0 | 1 | "draw";
  check: boolean;
  lastMove?: [Square, Square];
}

export type ChessPacket = {table?:number} & (
  | { t: "join"; seat: 0 | 1 }
  | { t: "leave" }
  | { t: "move"; from: Square; to: Square; promotion?: "q" }
  | { t: "reset" }
  | { t: "state"; s: ChessState });

export interface ChessView {
  state: ChessState;
  me?: 0 | 1;
  selected?: Square;
}

const SQ = 0.136;
const FILES = "abcdefgh";
const PIECE_MAP: Record<PieceSymbol, PieceName> = {
  p: "pawn",
  r: "rook",
  n: "knight",
  b: "bishop",
  q: "queen",
  k: "king",
};

function sqToWorld(sq: Square, at: { x: number; y: number; z: number }): [number, number, number] {
  const f = FILES.indexOf(sq[0]);
  const r = Number(sq[1]) - 1;
  // Rank 1 (white) at +Z (south), Rank 8 (black) at -Z (north)
  return [at.x + (f - 3.5) * SQ, at.y, at.z + (3.5 - r) * SQ];
}

function worldToSq(x: number, z: number, at: { x: number; y: number; z: number }): Square | undefined {
  const f = Math.round((x - at.x) / SQ + 3.5);
  const r = Math.round(3.5 - (z - at.z) / SQ);
  if (f < 0 || f > 7 || r < 0 || r > 7) return undefined;
  return `${FILES[f]}${r + 1}` as Square;
}

export class ChessTable3D {
  readonly group = new Group();
  private game = new Chess();
  state: ChessState = {
    players: [null, null],
    fen: this.game.fen(),
    turn: "w",
    over: false,
    check: false,
  };
  private selected?: Square;
  private piecesGroup = new Group();
  private marksGroup = new Group();
  private meshes = new Map<string, { mesh: Mesh; goal: Vector3 }>();
  private geos?: Record<PieceName, import("three").BufferGeometry>;
  private wMat = new MeshStandardMaterial({ color: "#fbf3e4", roughness: 0.35 });
  private bMat = new MeshStandardMaterial({ color: "#282038", roughness: 0.35 });
  private selRing: Mesh;
  private dotGeo = new CircleGeometry(0.018, 16);
  private dotMat = new MeshBasicMaterial({ color: "#7c5cff", transparent: true, opacity: 0.85 });
  private planeHit = new Vector3();

  constructor(
    readonly at: { x: number; y: number; z: number },
    readonly selfId: string,
    private events: { send(m: ChessPacket): void; changed(v: ChessView): void },
  ) {
    this.selRing = new Mesh(
      new RingGeometry(0.036, 0.044, 24),
      new MeshBasicMaterial({ color: "#ffd23f", transparent: true, opacity: 0.9 }),
    );
    this.selRing.rotation.x = -Math.PI / 2;
    this.selRing.visible = false;
    this.group.add(this.piecesGroup, this.marksGroup, this.selRing);

    void loadGamePieces().then((g) => {
      this.geos = g;
      this.rebuildPieces();
    });
    this.emit();
  }

  get me(): 0 | 1 | undefined {
    return this.state.players[0] === this.selfId ? 0 : this.state.players[1] === this.selfId ? 1 : undefined;
  }

  get playing() {
    return this.me !== undefined;
  }

  private emit() {
    this.events.changed({ state: { ...this.state, players: [...this.state.players] as [string | null, string | null] }, me: this.me, selected: this.selected });
  }

  join() {
    const seat: 0 | 1 | undefined = !this.state.players[0] ? 0 : !this.state.players[1] ? 1 : undefined;
    if (seat === undefined) return;
    this.state.players[seat] = this.selfId;
    this.events.send({ t: "join", seat });
    this.emit();
  }

  leave() {
    const m = this.me;
    if (m === undefined) return;
    this.state.players[m] = null;
    this.selected = undefined;
    this.updateMarks();
    this.events.send({ t: "leave" });
    this.emit();
  }

  reset() {
    this.game.reset();
    this.selected = undefined;
    this.syncFromGame();
    this.events.send({ t: "reset" });
    this.emit();
  }

  private syncFromGame(lastMove?: [Square, Square]) {
    const over = this.game.isGameOver();
    let winner: ChessState["winner"];
    if (this.game.isCheckmate()) {
      winner = this.game.turn() === "w" ? 1 : 0;
    } else if (over) {
      winner = "draw";
    }
    this.state = {
      ...this.state,
      fen: this.game.fen(),
      turn: this.game.turn(),
      over,
      winner,
      check: this.game.inCheck(),
      lastMove,
    };
    this.rebuildPieces();
    const moved=lastMove && this.meshes.get(lastMove[1]);
    this.motion=lastMove && moved && !matchMedia("(prefers-reduced-motion: reduce)").matches ? {...moved,from:sqToWorld(lastMove[0],this.at),start:performance.now()} : undefined;
    this.updateMarks();
  }

  private motion?: {mesh:Mesh;from:number[];goal:Vector3;start:number};
  animateMove(){
    const a=this.motion;
    if(!a)return;
    const t=Math.min(1,(performance.now()-a.start)/280);
    a.mesh.position.set(a.from[0],a.from[1],a.from[2]).lerp(a.goal,t*t*(3-2*t));
    a.mesh.position.y+=Math.sin(t*Math.PI)*.085;
    if(t===1)this.motion=undefined;
  }
  private rebuildPieces() {
    if (!this.geos) return;
    for (const { mesh } of this.meshes.values()) mesh.removeFromParent();
    this.meshes.clear();

    const board = this.game.board();
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const p = board[r][f];
        if (!p) continue;
        const sq = `${FILES[f]}${8 - r}` as Square;
        const [wx, wy, wz] = sqToWorld(sq, this.at);
        const m = new Mesh(this.geos[PIECE_MAP[p.type]], p.color === "w" ? this.wMat : this.bMat);
        m.position.set(wx, wy, wz);
        if (p.type === "n") m.rotation.y = p.color === "w" ? Math.PI : 0;
        m.castShadow = true;
        this.piecesGroup.add(m);
        this.meshes.set(sq, { mesh: m, goal: new Vector3(wx, wy, wz) });
      }
    }
  }

  private updateMarks() {
    while (this.marksGroup.children.length) {
      this.marksGroup.children[0].removeFromParent();
    }
    if (!this.selected) {
      this.selRing.visible = false;
      return;
    }
    const [sx, sy, sz] = sqToWorld(this.selected, this.at);
    this.selRing.position.set(sx, sy + 0.004, sz);
    this.selRing.visible = true;

    const moves = this.game.moves({ square: this.selected, verbose: true });
    for (const mv of moves) {
      const [mx, my, mz] = sqToWorld(mv.to, this.at);
      const dot = new Mesh(this.dotGeo, this.dotMat);
      dot.rotation.x = -Math.PI / 2;
      dot.position.set(mx, my + 0.005, mz);
      this.marksGroup.add(dot);
    }
  }

  onPointerDown(ray: Ray): boolean {
    const m = this.me;
    if (m === undefined || this.state.over) return false;
    const myTurn = (m === 0 && this.game.turn() === "w") || (m === 1 && this.game.turn() === "b");
    if (!myTurn) return false;

    // Intersect horizontal plane at board height
    if (Math.abs(ray.direction.y) < 1e-4) return false;
    const t = (this.at.y - ray.origin.y) / ray.direction.y;
    if (t < 0) return false;
    this.planeHit.copy(ray.origin).addScaledVector(ray.direction, t);
    const sq = worldToSq(this.planeHit.x, this.planeHit.z, this.at);
    if (!sq) return false;

    const myColor = m === 0 ? "w" : "b";
    const piece = this.game.get(sq);

    if (this.selected) {
      if (this.selected === sq) {
        this.selected = undefined;
        this.updateMarks();
        this.emit();
        return true;
      }
      try {
        const mv = this.game.move({ from: this.selected, to: sq, promotion: "q" });
        if (mv) {
          const from = this.selected;
          this.selected = undefined;
          this.syncFromGame([from, sq]);
          this.events.send({ t: "move", from, to: sq, promotion: "q" });
          this.emit();
          return true;
        }
      } catch {
        // Not a legal destination; fall through to reselect if own piece
      }
    }

    if (piece && piece.color === myColor) {
      this.selected = sq;
      this.updateMarks();
      this.emit();
      return true;
    }

    this.selected = undefined;
    this.updateMarks();
    this.emit();
    return false;
  }

  receive(fromId: string, msg: ChessPacket) {
    if (msg.t === "join") {
      if (!this.state.players[msg.seat]) this.state.players[msg.seat] = fromId;
      this.emit();
    } else if (msg.t === "leave") {
      if (this.state.players[0] === fromId) this.state.players[0] = null;
      if (this.state.players[1] === fromId) this.state.players[1] = null;
      this.emit();
    } else if (msg.t === "move") {
      if(this.state.players[this.game.turn()==="w"?0:1]!==fromId)return;
      try {
        const mv = this.game.move({ from: msg.from, to: msg.to, promotion: msg.promotion ?? "q" });
        if (mv) {
          this.selected = undefined;
          this.syncFromGame([msg.from, msg.to]);
          this.emit();
        }
      } catch {
        // Ignore stale/invalid move
      }
    } else if (msg.t === "reset") {
      this.game.reset();
      this.selected = undefined;
      this.syncFromGame();
      this.emit();
    } else if (msg.t === "state") {
      if(this.playing || !msg.s?.players?.includes(fromId))return;
      try{this.game.load(msg.s.fen)}catch{return}
      this.state = msg.s;
      this.selected = undefined;
      this.rebuildPieces();
      this.updateMarks();
      this.emit();
    }
  }

  hello(send: (m: ChessPacket) => void) {
    if (this.state.players.some(Boolean) || this.game.history().length > 0) {
      send({ t: "state", s: this.state });
    }
  }

  drop(id: string) {
    let changed = false;
    if (this.state.players[0] === id) { this.state.players[0] = null; changed = true; }
    if (this.state.players[1] === id) { this.state.players[1] = null; changed = true; }
    if (changed) this.emit();
  }

  dispose() {
    this.group.removeFromParent();
    this.wMat.dispose();
    this.bMat.dispose();
    this.dotGeo.dispose();
    this.dotMat.dispose();
    this.selRing.geometry.dispose();
    (this.selRing.material as MeshBasicMaterial).dispose();
  }
}
