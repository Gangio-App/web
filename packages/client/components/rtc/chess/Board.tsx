import { For, Show, createMemo, createSignal } from "solid-js";
import { Dynamic } from "solid-js/web";

import { Chess, type Square } from "chess.js";
import { styled } from "styled-system/jsx";

import Bishop from "@material-symbols/svg-400/outlined/chess_bishop-fill.svg?component-solid";
import King from "@material-symbols/svg-400/outlined/chess_king-fill.svg?component-solid";
import Knight from "@material-symbols/svg-400/outlined/chess_knight-fill.svg?component-solid";
import Pawn from "@material-symbols/svg-400/outlined/chess_pawn-fill.svg?component-solid";
import Queen from "@material-symbols/svg-400/outlined/chess_queen-fill.svg?component-solid";
import Rook from "@material-symbols/svg-400/outlined/chess_rook-fill.svg?component-solid";

export const PIECES = { p: Pawn, n: Knight, b: Bishop, r: Rook, q: Queen, k: King } as const;
const FILES = "abcdefgh";

/** One chess piece drawn from Material Symbols, white or black */
export function Piece(props: { type: keyof typeof PIECES; color: "w" | "b"; class?: string }) {
  return (
    <PieceIcon data-color={props.color} class={props.class}>
      <Dynamic component={PIECES[props.type]} />
    </PieceIcon>
  );
}

/**
 * The board. Pieces move by click or drag; only legal moves are allowed, and
 * the server checks them again.
 */
export function Board(props: {
  fen: string;
  orientation: "w" | "b";
  /** Our colour when it is our turn, otherwise nothing can be moved */
  canMove?: "w" | "b";
  lastMove?: { from: string; to: string };
  onMove?: (from: string, to: string, promotion?: string) => void;
}) {
  const game = createMemo(() => new Chess(props.fen));
  const [selected, setSelected] = createSignal<Square>();
  const [drag, setDrag] = createSignal<{ from: Square; x: number; y: number }>();
  const [promo, setPromo] = createSignal<{ from: Square; to: Square }>();
  let board!: HTMLDivElement;

  const squares = createMemo(() => {
    const list: Square[] = [];
    for (let r = 0; r < 8; r++)
      for (let f = 0; f < 8; f++) {
        const rank = props.orientation === "w" ? 8 - r : r + 1;
        const file = props.orientation === "w" ? FILES[f] : FILES[7 - f];
        list.push(`${file}${rank}` as Square);
      }
    return list;
  });

  const targets = createMemo(() => {
    const from = drag()?.from ?? selected();
    if (!from) return new Set<string>();
    return new Set(game().moves({ square: from, verbose: true }).map((m) => m.to));
  });

  const checked = createMemo(() => {
    const g = game();
    if (!g.inCheck()) return;
    const turn = g.turn();
    for (const row of g.board()) for (const p of row) if (p && p.type === "k" && p.color === turn) return p.square;
  });

  const mine = (sq: Square) => {
    const p = game().get(sq);
    return !!p && !!props.canMove && p.color === props.canMove && game().turn() === props.canMove;
  };

  function attempt(from: Square, to: Square) {
    const move = game()
      .moves({ square: from, verbose: true })
      .find((m) => m.to === to);
    setSelected(undefined);
    if (!move) return;
    if (move.promotion) {
      setPromo({ from, to });
      return;
    }
    props.onMove?.(from, to);
  }

  function clickSquare(sq: Square) {
    const from = selected();
    if (from && targets().has(sq)) return attempt(from, sq);
    setSelected(mine(sq) && from !== sq ? sq : undefined);
  }

  function squareAt(x: number, y: number) {
    const rect = board.getBoundingClientRect();
    const f = Math.floor(((x - rect.left) / rect.width) * 8);
    const r = Math.floor(((y - rect.top) / rect.height) * 8);
    if (f < 0 || f > 7 || r < 0 || r > 7) return;
    return squares()[r * 8 + f];
  }

  function down(e: PointerEvent, sq: Square) {
    if (e.button !== 0 || !mine(sq)) return;
    e.preventDefault();
    board.setPointerCapture(e.pointerId);
    setDrag({ from: sq, x: e.clientX, y: e.clientY });
  }

  function move(e: PointerEvent) {
    const d = drag();
    if (d) setDrag({ ...d, x: e.clientX, y: e.clientY });
  }

  function up(e: PointerEvent) {
    const d = drag();
    if (!d) return;
    setDrag(undefined);
    const to = squareAt(e.clientX, e.clientY);
    if (!to || to === d.from) {
      // a click on our own piece: select it
      setSelected(selected() === d.from ? undefined : d.from);
      return;
    }
    attempt(d.from, to);
  }

  const ghostStyle = () => {
    const d = drag();
    if (!d) return {};
    const rect = board.getBoundingClientRect();
    const size = rect.width / 8;
    return {
      width: `${size}px`,
      height: `${size}px`,
      transform: `translate(${d.x - rect.left - size / 2}px, ${d.y - rect.top - size / 2}px)`,
    };
  };

  return (
    <Grid ref={board} onPointerMove={move} onPointerUp={up} onPointerCancel={() => setDrag(undefined)}>
      <For each={squares()}>
        {(sq, i) => {
          const piece = () => game().get(sq);
          const dark = () => (FILES.indexOf(sq[0]) + Number(sq[1])) % 2 === 0;
          return (
            <div
              class="sq"
              data-dark={dark() ? "" : undefined}
              data-last={props.lastMove?.from === sq || props.lastMove?.to === sq ? "" : undefined}
              data-selected={selected() === sq || drag()?.from === sq ? "" : undefined}
              data-check={checked() === sq ? "" : undefined}
              data-movable={mine(sq) ? "" : undefined}
              onClick={() => clickSquare(sq)}
              onPointerDown={(e) => down(e, sq)}
            >
              <Show when={i() % 8 === 0}>
                <span class="rank">{sq[1]}</span>
              </Show>
              <Show when={i() >= 56}>
                <span class="file">{sq[0]}</span>
              </Show>
              <Show when={piece()}>
                {(p) => <Piece type={p().type} color={p().color} class={drag()?.from === sq ? "lifted" : undefined} />}
              </Show>
              <Show when={targets().has(sq)}>
                <span class={piece() ? "ring" : "dot"} />
              </Show>
            </div>
          );
        }}
      </For>

      <Show when={drag()}>
        {(d) => (
          <div class="ghost" style={ghostStyle()}>
            <Show when={game().get(d().from)}>{(p) => <Piece type={p().type} color={p().color} />}</Show>
          </div>
        )}
      </Show>

      <Show when={promo()}>
        {(p) => (
          <div class="promo" onClick={() => setPromo(undefined)}>
            <div class="choices" onClick={(e) => e.stopPropagation()}>
              <For each={["q", "r", "b", "n"] as const}>
                {(type) => (
                  <button
                    type="button"
                    onClick={() => {
                      setPromo(undefined);
                      props.onMove?.(p().from, p().to, type);
                    }}
                  >
                    <Piece type={type} color={props.canMove ?? "w"} />
                  </button>
                )}
              </For>
            </div>
          </div>
        )}
      </Show>
    </Grid>
  );
}

const PieceIcon = styled("span", {
  base: {
    position: "absolute",
    inset: "7%",
    display: "grid",
    placeItems: "center",
    pointerEvents: "none",
    transition: "opacity 0.1s",
    "& svg": {
      width: "100%",
      height: "100%",
      overflow: "visible",
      strokeLinejoin: "round",
      paintOrder: "stroke",
      filter: "drop-shadow(0 2px 1px rgba(0, 0, 0, 0.25))",
    },
    "&[data-color=w] svg": { fill: "#fbf9ff", stroke: "#2a2433", strokeWidth: "34px" },
    "&[data-color=b] svg": { fill: "#2a2433", stroke: "#2a2433", strokeWidth: "20px" },
    "&.lifted": { opacity: 0.3 },
  },
});

const Grid = styled("div", {
  base: {
    position: "relative",
    display: "grid",
    gridTemplateColumns: "repeat(8, 1fr)",
    gridTemplateRows: "repeat(8, 1fr)",
    width: "100%",
    aspectRatio: "1",
    borderRadius: "12px",
    overflow: "hidden",
    userSelect: "none",
    touchAction: "none",
    boxShadow: "0 12px 40px -14px rgba(0, 0, 0, 0.55)",

    "& .sq": {
      position: "relative",
      background: "color-mix(in srgb, var(--md-sys-color-primary) 10%, #f4f1fa)",
    },
    "& .sq[data-dark]": { background: "color-mix(in srgb, var(--md-sys-color-primary) 55%, #ffffff)" },
    "& .sq[data-movable]": { cursor: "grab" },
    "& .sq[data-last]::before, & .sq[data-selected]::before": {
      content: '""',
      position: "absolute",
      inset: 0,
      background: "rgba(255, 205, 60, 0.42)",
    },
    "& .sq[data-check]::before": {
      content: '""',
      position: "absolute",
      inset: 0,
      background: "rgba(229, 72, 77, 0.7)",
    },
    "& .rank, & .file": {
      position: "absolute",
      fontSize: "clamp(8px, 1.4cqw, 12px)",
      fontWeight: 800,
      lineHeight: 1,
      color: "rgba(40, 30, 60, 0.55)",
      zIndex: 1,
    },
    "& .rank": { top: "4px", left: "4px" },
    "& .file": { bottom: "3px", right: "4px" },
    "& .dot": {
      position: "absolute",
      inset: "36%",
      borderRadius: "50%",
      background: "rgba(30, 20, 50, 0.28)",
      pointerEvents: "none",
    },
    "& .ring": {
      position: "absolute",
      inset: "3%",
      borderRadius: "50%",
      boxShadow: "inset 0 0 0 5px rgba(30, 20, 50, 0.3)",
      pointerEvents: "none",
    },
    "& .ghost": {
      position: "absolute",
      top: 0,
      left: 0,
      pointerEvents: "none",
      zIndex: 3,
      "& > span": { inset: "2%" },
    },
    "& .promo": {
      position: "absolute",
      inset: 0,
      zIndex: 4,
      display: "grid",
      placeItems: "center",
      background: "rgba(10, 8, 16, 0.55)",
    },
    "& .choices": {
      display: "flex",
      gap: "6px",
      padding: "8px",
      borderRadius: "14px",
      background: "var(--md-sys-color-surface-container-high)",
      animation: "gangioPopIn 0.2s cubic-bezier(.34,1.56,.64,1)",
    },
    "& .choices button": {
      position: "relative",
      width: "64px",
      height: "64px",
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      background: "color-mix(in srgb, var(--md-sys-color-primary) 18%, transparent)",
      transition: "transform 0.15s cubic-bezier(.34,1.56,.64,1)",
      _hover: { transform: "scale(1.08)" },
    },
  },
});
