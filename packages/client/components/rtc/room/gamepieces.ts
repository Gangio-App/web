import { BufferAttribute, BufferGeometry } from "three";

import { loadPack } from "./pack";

interface PiecesMeta {
  parts: { n: string; v: [number, number]; i: [number, number] }[];
  unit: number;
}

export type PieceName = "pawn" | "rook" | "knight" | "bishop" | "queen" | "king" | "okey_tile" | "pp_paddle" | "pp_ball";

let cache: Promise<Record<PieceName, BufferGeometry>> | undefined;

/** Load Blender-sculpted 3D game pieces once and share their BufferGeometries */
export function loadGamePieces(): Promise<Record<PieceName, BufferGeometry>> {
  return (cache ??= loadPack<PiecesMeta>("/rooms/gamepieces.bin").then((pack) => {
    const { meta } = pack;
    const posRaw = pack.array("pos");
    const norRaw = pack.array("nor");
    const idxRaw = pack.array("index") as Uint16Array;

    const out = {} as Record<PieceName, BufferGeometry>;
    for (const p of meta.parts) {
      const [v0, vc] = p.v;
      const [i0, ic] = p.i;
      const pos = new Float32Array(vc * 3);
      const nor = new Float32Array(vc * 3);
      for (let i = 0; i < vc * 3; i++) {
        pos[i] = posRaw[v0 * 3 + i] * meta.unit;
        nor[i] = norRaw[v0 * 3 + i] / 127;
      }
      const g = new BufferGeometry();
      g.setAttribute("position", new BufferAttribute(pos, 3));
      g.setAttribute("normal", new BufferAttribute(nor, 3));
      g.setIndex(new BufferAttribute(idxRaw.slice(i0, i0 + ic), 1));
      out[p.n as PieceName] = g;
    }
    return out;
  }));
}
