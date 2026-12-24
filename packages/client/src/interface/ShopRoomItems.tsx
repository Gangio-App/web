import { For, type JSX, Show } from "solid-js";

import { Trans } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { GangCoin } from "@revolt/app/interface/GangCoin";
import type { ShopItem } from "@revolt/common/lib/gangio";
import { SLOTS } from "@revolt/rtc/room/outfit";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

/** Which part of the character an item is for: room-hat-frog → hat */
export const roomSlot = (item: ShopItem) => item.id.split("-")[1];

/** Shop section for the characters in 3D voice rooms: three of them dressed up, then the pieces */
export function RoomBand(props: {
  items: ShopItem[];
  owned: string[];
  onSeeAll: () => void;
  children: (item: ShopItem, index: number) => JSX.Element;
}) {
  const lowest = () => Math.min(...props.items.map((i) => i.price)).toLocaleString();
  const count = () => props.items.length;
  // some of everything, not just the first costumes
  const some = () => {
    const by = SLOTS.map((s) => props.items.filter((i) => roomSlot(i) === s));
    return [0, 1].flatMap((n) => by.map((l) => l[n])).filter(Boolean).slice(0, 8);
  };
  return (
    <Band>
      <div class="head">
        <div class="lead">
          <span class="eyebrow">
            <Symbol size={15} fill>
              checkroom
            </Symbol>
            <Trans>Voice rooms</Trans>
          </span>
          <h2>
            <Trans>Dress your character</Trans>
          </h2>
          <p>
            <Trans>Costumes, hats, glasses and things to hold. Everyone in the 3D voice room sees them.</Trans>
          </p>
          <div class="meta">
            <span class="price">
              <GangCoin size={18} />
              <Trans>From {lowest()}</Trans>
            </span>
            <button onClick={() => props.onSeeAll()}>
              <Trans>See all {count()}</Trans>
              <Symbol size={18}>chevron_right</Symbol>
            </button>
          </div>
        </div>
        <img class="crew" src="/rooms/items/crew.webp" alt="" loading="lazy" />
      </div>
      <div class="row">
        <For each={some()}>{(item, i) => props.children(item, i())}</For>
      </div>
    </Band>
  );
}

/** The item on a character. Pictures are part of the app, so they always match its models */
export function RoomItemArt(props: { item: ShopItem; size?: number }) {
  return (
    <Show when={props.item.id}>
      <img
        src={`/rooms/items/${props.item.id}.webp`}
        alt=""
        loading="lazy"
        draggable={false}
        style={{ width: props.size ? `${props.size}px` : "auto", height: props.size ? `${props.size}px` : "100%", "max-height": "168px", "object-fit": "contain" }}
      />
    </Show>
  );
}

const Band = styled("section", {
  base: {
    color: "var(--md-sys-color-on-surface)",
    display: "flex",
    flexDirection: "column",
    gap: "18px",
    padding: "26px",
    borderRadius: "24px",
    overflow: "hidden",
    background: "var(--md-sys-color-surface-container-low)",
    "& .head": { position: "relative", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "20px", minHeight: "190px" },
    "& .lead": { display: "flex", flexDirection: "column", gap: "9px", maxWidth: "430px" },
    "& .eyebrow": { display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "13px", fontWeight: 700, color: "#a48dff" },
    "& h2": { margin: 0, fontSize: "30px", fontWeight: 800, lineHeight: 1.1, letterSpacing: "-0.02em" },
    "& p": { margin: 0, fontSize: "14.5px", lineHeight: 1.5, color: "var(--md-sys-color-on-surface-variant)" },
    "& .meta": { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "14px", paddingTop: "4px" },
    "& .price": { display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "14px", fontWeight: 700 },
    "& .meta button": {
      display: "inline-flex",
      alignItems: "center",
      gap: "2px",
      padding: "8px 8px 8px 14px",
      border: "none",
      borderRadius: "12px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "13.5px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-high)",
      _hover: { background: "var(--md-sys-color-surface-container-highest)" },
    },
    "& .crew": { height: "230px", maxWidth: "52%", margin: "-14px 0 -18px", objectFit: "contain" },
    "& .row": { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(190px, 1fr))", gap: "14px" },
    "@media (max-width: 760px)": {
      padding: "18px",
      "& .head": { flexDirection: "column-reverse", alignItems: "stretch", gap: "10px" },
      "& .crew": { height: "170px", maxWidth: "100%", margin: 0 },
      "& h2": { fontSize: "24px" },
      "& .row": { gridTemplateColumns: "repeat(2, minmax(0, 1fr))" },
    },
  },
});
