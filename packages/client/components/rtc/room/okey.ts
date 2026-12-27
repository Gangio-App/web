/**
 * Classic Turkish Okey (106 tiles: 2x 1..13 in 4 colours + 2 false jokers).
 */
export type TileColour = "red" | "blue" | "black" | "yellow";

export interface OkeyTile {
  id: number;
  colour: TileColour;
  num: number; // 1..13 (0 = false joker)
  joker?: boolean;
}

const COLOURS: TileColour[] = ["red", "blue", "black", "yellow"];

export function makeDeck(): OkeyTile[] {
  const deck: OkeyTile[] = [];
  let id = 1;
  for (let copy = 0; copy < 2; copy++) {
    for (const colour of COLOURS) {
      for (let num = 1; num <= 13; num++) {
        deck.push({ id: id++, colour, num });
      }
    }
  }
  deck.push({ id: id++, colour: "red", num: 0, joker: true });
  deck.push({ id: id++, colour: "black", num: 0, joker: true });
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export function nextOkey(gosterge: OkeyTile): { colour: TileColour; num: number } {
  return { colour: gosterge.colour, num: gosterge.num === 13 ? 1 : gosterge.num + 1 };
}

export function isOkeyTile(t: OkeyTile, okey: { colour: TileColour; num: number }): boolean {
  return !t.joker && t.colour === okey.colour && t.num === okey.num;
}

/** Check if 14 tiles form valid sets (same number, distinct colours) or runs (same colour, consecutive) */
export function isWinningHand(tiles: OkeyTile[], okey: { colour: TileColour; num: number }): boolean {
  if (tiles.length !== 14) return false;
  let jokers = 0;
  const normals: { colour: TileColour; num: number }[] = [];
  for (const t of tiles) {
    if (isOkeyTile(t, okey)) jokers++;
    else if (t.joker) normals.push({ colour: okey.colour, num: okey.num });
    else normals.push({ colour: t.colour, num: t.num });
  }
  normals.sort((a, b) => a.num - b.num || a.colour.localeCompare(b.colour));

  const solve = (rem: { colour: TileColour; num: number }[], j: number): boolean => {
    if (rem.length === 0) return j === 0 || j >= 3;
    const first = rem[0];
    // Try forming a group (3 or 4 of same num, different colours)
    const sameNum = rem.filter((x, idx) => idx > 0 && x.num === first.num);
    const distinct: number[] = [];
    const seen = new Set<TileColour>([first.colour]);
    for (let i = 1; i < rem.length; i++) {
      if (rem[i].num === first.num && !seen.has(rem[i].colour)) {
        seen.add(rem[i].colour);
        distinct.push(i);
      }
    }
    if (distinct.length >= 2) {
      const next = rem.filter((_, idx) => idx !== 0 && idx !== distinct[0] && idx !== distinct[1]);
      if (solve(next, j)) return true;
      if (distinct.length >= 3) {
        const next4 = rem.filter((_, idx) => idx !== 0 && idx !== distinct[0] && idx !== distinct[1] && idx !== distinct[2]);
        if (solve(next4, j)) return true;
      }
    }
    if (distinct.length >= 1 && j >= 1) {
      const next = rem.filter((_, idx) => idx !== 0 && idx !== distinct[0]);
      if (solve(next, j - 1)) return true;
    }
    if (j >= 2) {
      if (solve(rem.slice(1), j - 2)) return true;
    }
    void sameNum;

    // Try forming a run (3+ consecutive of same colour)
    const nextIdx: number[] = [];
    let cur = first.num + 1;
    let usedJ = 0;
    for (let len = 2; len <= 5; len++) {
      const found = rem.findIndex((x, idx) => idx > 0 && !nextIdx.includes(idx) && x.colour === first.colour && x.num === cur);
      if (found >= 0) {
        nextIdx.push(found);
      } else if (usedJ < j) {
        usedJ++;
      } else {
        break;
      }
      cur = cur === 13 ? 1 : cur + 1;
      if (len >= 3) {
        const rest = rem.filter((_, idx) => idx !== 0 && !nextIdx.includes(idx));
        if (solve(rest, j - usedJ)) return true;
      }
    }
    return false;
  };

  return solve(normals, jokers);
}

// Clockwise from the viewer's near right. Empty seats don't interrupt the pass.
export function discardCorner(players:(string|null)[], seat:number, viewer?:number) {
  if(viewer===undefined)return seat;
  const offset=(seat+4-viewer)%4;
  if(offset && players[seat]){
    for(let d=3;d>offset;d--)if(players[(viewer+d)%4])return offset;
    return 3;
  }
  return offset;
}
