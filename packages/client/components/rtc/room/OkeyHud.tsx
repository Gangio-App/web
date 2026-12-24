import { For, Show, createSignal, onCleanup } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { type OkeyTile, type TileColour, isOkeyTile, isWinningHand, makeDeck, nextOkey } from "./okey";
import { Card, Puff } from "./ui";

const TILE_HEX: Record<TileColour, string> = {
  red: "#d92b3a",
  blue: "#2268d6",
  black: "#211f2b",
  yellow: "#d98816",
};

export function OkeyHud(props: { onClose: () => void }) {
  const { t } = useLingui();
  const [deck, setDeck] = createSignal<OkeyTile[]>([]);
  const [gosterge, setGosterge] = createSignal<OkeyTile>({ id: 0, colour: "red", num: 1 });
  const [hand, setHand] = createSignal<OkeyTile[]>([]);
  const [discards, setDiscards] = createSignal<OkeyTile[]>([]);
  const [turn, setTurn] = createSignal<"draw" | "discard" | "bot" | "won">("discard");
  const [selected, setSelected] = createSignal<number | null>(null);
  const [status, setStatus] = createSignal("");

  let botTimer: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => clearTimeout(botTimer));

  function startNew() {
    clearTimeout(botTimer);
    const d = makeDeck();
    const g = d.find((x) => !x.joker)!;
    const rest = d.filter((x) => x.id !== g.id);
    setGosterge(g);
    setHand(rest.slice(0, 15));
    setDeck(rest.slice(15));
    setDiscards([]);
    setSelected(null);
    setTurn("discard");
    setStatus(t`Your turn: discard a tile to start`);
  }
  startNew();

  const okey = () => nextOkey(gosterge());

  function drawFromDeck() {
    if (turn() !== "draw") return;
    const d = deck();
    if (!d.length) {
      setStatus(t`Deck is empty! Starting a new round.`);
      return startNew();
    }
    const [top, ...rest] = d;
    setDeck(rest);
    setHand([...hand(), top]);
    setTurn("discard");
    setStatus(t`Pick a tile to discard`);
  }

  function drawFromDiscard() {
    if (turn() !== "draw") return;
    const dis = discards();
    if (!dis.length) return;
    const top = dis[dis.length - 1];
    setDiscards(dis.slice(0, -1));
    setHand([...hand(), top]);
    setTurn("discard");
    setStatus(t`Pick a tile to discard`);
  }

  function clickTile(idx: number) {
    const sel = selected();
    if (sel === null) {
      setSelected(idx);
      return;
    }
    if (sel !== idx) {
      const next = [...hand()];
      [next[sel], next[idx]] = [next[idx], next[sel]];
      setHand(next);
    }
    setSelected(null);
  }

  function discardSelected() {
    if (turn() !== "discard") return;
    const idx = selected();
    if (idx === null) return;
    const h = hand();
    const tile = h[idx];
    const nextHand = h.filter((_, i) => i !== idx);
    setHand(nextHand);
    setDiscards([...discards(), tile]);
    setSelected(null);

    if (isWinningHand(nextHand, okey())) {
      setTurn("won");
      setStatus(t`Okey! You won the round!`);
      return;
    }

    setTurn("bot");
    setStatus(t`Other players are taking their turns…`);
    botTimer = setTimeout(() => {
      const d = deck();
      if (d.length > 0) {
        const botDiscard = d[0];
        setDeck(d.slice(1));
        setDiscards((prev) => [...prev, botDiscard]);
      }
      setTurn("draw");
      setStatus(t`Your turn: draw from the stack or discard pile`);
    }, 800);
  }

  function sortHand() {
    const next = [...hand()].sort((a, b) => a.colour.localeCompare(b.colour) || a.num - b.num);
    setHand(next);
    setSelected(null);
  }

  const label = (tile: OkeyTile) => (tile.joker ? "★" : String(tile.num));

  return (
    <Overlay>
      <Board>
        <header>
          <div>
            <h3>Okey</h3>
            <span class="sub">{status()}</span>
          </div>
          <div class="tools">
            <Puff kind="soft" type="button" onClick={sortHand}>
              <Trans>Sort</Trans>
            </Puff>
            <Puff kind="soft" type="button" onClick={startNew}>
              <Trans>New round</Trans>
            </Puff>
            <Puff kind="soft" type="button" onClick={props.onClose}>
              <Trans>Leave table</Trans>
            </Puff>
          </div>
        </header>

        <div class="table">
          <div class="pile-box">
            <span class="lbl">
              <Trans>Indicator</Trans>
            </span>
            <TileView style={{ color: TILE_HEX[gosterge().colour] }}>
              <span>{label(gosterge())}</span>
            </TileView>
          </div>

          <button type="button" class="stack-btn" disabled={turn() !== "draw"} onClick={drawFromDeck}>
            <span class="count">{deck().length}</span>
            <span>
              <Trans>Draw</Trans>
            </span>
          </button>

          <button type="button" class="pile-box" disabled={turn() !== "draw" || !discards().length} onClick={drawFromDiscard}>
            <span class="lbl">
              <Trans>Discard</Trans>
            </span>
            <Show when={discards().length ? discards()[discards().length - 1] : undefined} fallback={<div class="empty">—</div>}>
              {(top) => (
                <TileView style={{ color: TILE_HEX[top().colour] }}>
                  <span>{label(top())}</span>
                </TileView>
              )}
            </Show>
          </button>
        </div>

        <div class="rack">
          <For each={hand()}>
            {(tile, i) => (
              <TileView
                as="button"
                type="button"
                data-selected={selected() === i() ? "" : undefined}
                data-okey={isOkeyTile(tile, okey()) ? "" : undefined}
                style={{ color: TILE_HEX[tile.colour] }}
                onClick={() => clickTile(i())}
              >
                <span>{label(tile)}</span>
              </TileView>
            )}
          </For>
        </div>

        <div class="foot">
          <span class="hint">
            <Trans>Click two tiles to swap them, or select one and press Discard.</Trans>
          </span>
          <Puff kind="main" type="button" disabled={turn() !== "discard" || selected() === null} onClick={discardSelected}>
            <Trans>Discard</Trans>
          </Puff>
        </div>
      </Board>
    </Overlay>
  );
}

const Overlay = styled("div", {
  base: {
    position: "absolute",
    inset: 0,
    zIndex: 5,
    display: "grid",
    placeItems: "center",
    padding: "16px",
    background: "rgba(18, 12, 30, 0.56)",
    backdropFilter: "blur(6px)",
  },
});

const Board = styled(Card, {
  base: {
    width: "min(760px, 100%)",
    padding: "18px 20px",
    gap: "16px",
    "& header": { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", flexWrap: "wrap" },
    "& h3": { margin: 0, fontSize: "20px", fontWeight: 900 },
    "& .sub": { fontSize: "13px", fontWeight: 700, color: "#6c598c" },
    "& .tools": { display: "flex", gap: "8px", flexWrap: "wrap" },
    "& .table": {
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      gap: "24px",
      padding: "20px",
      borderRadius: "20px",
      background: "#176b48",
      color: "#fff",
      boxShadow: "inset 0 0 0 3px rgba(255,255,255,0.12)",
    },
    "& .pile-box": {
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      gap: "6px",
      border: "none",
      background: "none",
      color: "inherit",
      font: "inherit",
      cursor: "pointer",
      "&:disabled": { opacity: 0.6, cursor: "default" },
    },
    "& .lbl": { fontSize: "11px", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.05em", opacity: 0.85 },
    "& .empty": {
      display: "grid",
      placeItems: "center",
      width: "44px",
      height: "62px",
      borderRadius: "10px",
      border: "2px dashed rgba(255,255,255,0.35)",
      fontWeight: 800,
    },
    "& .stack-btn": {
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      width: "76px",
      height: "84px",
      borderRadius: "14px",
      border: "none",
      cursor: "pointer",
      font: "inherit",
      fontWeight: 900,
      color: "#3b2a5c",
      background: "#fbf5e6",
      boxShadow: "0 5px 0 #d5c8ae",
      "& .count": { fontSize: "20px" },
      "&:disabled": { opacity: 0.55, cursor: "default" },
    },
    "& .rack": {
      display: "flex",
      flexWrap: "wrap",
      justifyContent: "center",
      gap: "6px",
      padding: "12px",
      borderRadius: "16px",
      background: "#c68b59",
      boxShadow: "inset 0 -4px 0 #9d693d",
    },
    "& .foot": { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", flexWrap: "wrap" },
    "& .hint": { fontSize: "12.5px", fontWeight: 700, color: "#6c598c" },
  },
});

const TileView = styled("div", {
  base: {
    display: "grid",
    placeItems: "center",
    width: "44px",
    height: "62px",
    borderRadius: "10px",
    border: "none",
    background: "#fbf5e6",
    boxShadow: "0 4px 0 #d5c8ae",
    font: "inherit",
    fontSize: "20px",
    fontWeight: 900,
    cursor: "pointer",
    transition: "transform 0.12s ease",
    "&[data-selected]": { transform: "translateY(-8px)", boxShadow: "0 6px 0 #7c5cff, 0 0 0 3px #7c5cff" },
    "&[data-okey]": { background: "#fff4c7" },
  },
});
