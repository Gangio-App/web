import { For, JSX, createMemo } from "solid-js";

import { Trans } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import type { ShopItem } from "@revolt/common/lib/gangio";
import { GangCoin } from "@revolt/app/interface/GangCoin";
import { Nameplate } from "@revolt/app/interface/Nameplate";
import { Avatar } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

/**
 * A member-list row wearing the nameplate: plays while the shop card is hovered
 */
export function PlatePreview(props: { src?: string; name: string }) {
  const client = useClient();
  return (
    <Row>
      <Nameplate src={props.src} hoverHost="[data-card], [data-plate-host]" />
      <Avatar size={30} src={client().user?.animatedAvatarURL} fallback={client().user?.displayName} />
      <span class="n">{props.name}</span>
    </Row>
  );
}

const Row = styled("div", {
  base: {
    position: "relative",
    isolation: "isolate",
    overflow: "hidden",
    display: "flex",
    alignItems: "center",
    gap: "10px",
    width: "236px",
    maxWidth: "100%",
    height: "46px",
    padding: "0 10px",
    borderRadius: "10px",
    textAlign: "left",
    background: "var(--md-sys-color-surface-container)",
    boxShadow: "0 10px 24px -12px rgba(0, 0, 0, 0.6), inset 0 0 0 1px rgba(255, 255, 255, 0.06)",
    "& .n": {
      fontSize: "15px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface)",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
      textShadow: "0 1px 4px rgba(0, 0, 0, 0.6)",
    },
  },
});

/** Always first in the band */
const LEAD = "plate-turkey";
/** Most of the band comes from here */
const EUROPE = new Set(
  [
    "germany",
    "france",
    "spain",
    "england",
    "netherlands",
    "portugal",
    "croatia",
    "norway",
    "sweden",
    "switzerland",
    "belgium",
    "austria",
    "czechia",
    "scotland",
    "bosnia_&_herzegovina",
  ].map((slug) => `plate-${slug}`),
);

/**
 * Same picks for everyone on a day: Turkey first, then six European plates
 * and one from elsewhere, the ones you don't own yet first
 */
function todays(items: ShopItem[], owned: string[], n: number) {
  const d = new Date();
  const seed = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  const hash = (s: string) => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 11);
  const order = (list: ShopItem[]) =>
    [...list].sort(
      (a, b) => Number(owned.includes(a.id)) - Number(owned.includes(b.id)) || hash(a.id + seed) - hash(b.id + seed),
    );

  const lead = items.filter((i) => i.id === LEAD);
  const rest = items.filter((i) => i.id !== LEAD);
  const europe = order(rest.filter((i) => EUROPE.has(i.id)));
  const world = order(rest.filter((i) => !EUROPE.has(i.id)));
  const room = n - lead.length;
  const fromEurope = europe.slice(0, Math.max(0, room - 1));
  const picked = [...lead, ...fromEurope, ...world.slice(0, room - fromEurope.length)];
  // still short (few plates loaded): top up from whatever is left
  for (const i of [...europe, ...world]) {
    if (picked.length >= n) break;
    if (!picked.includes(i)) picked.push(i);
  }
  return picked.slice(0, n);
}

/**
 * The country nameplates as a featured collection on the shop home: a glass
 * band with a 3D stack of plates, then a handful of them to buy
 */
export function CountryBand(props: {
  items: ShopItem[];
  owned: string[];
  onSeeAll: () => void;
  children: (item: ShopItem, index: number) => JSX.Element;
}) {
  const picks = createMemo(() => todays(props.items, props.owned, 8));
  const stack = createMemo(() => picks().slice(0, 3));
  const count = () => props.items.length;
  const price = () => (props.items[0]?.price ?? 500).toLocaleString();

  return (
    <Band>
      <div class="head" data-plate-host="">
        <div class="lead">
          <span class="eyebrow">
            <Symbol size={15} fill>
              public
            </Symbol>
            <Trans>New collection</Trans>
          </span>
          <h2>
            <Trans>Countries</Trans>
          </h2>
          <p>
            <Trans>Rep your country behind your name in every member list. {count()} nameplates to pick from.</Trans>
          </p>
          <div class="meta">
            <span class="price">
              <GangCoin size={18} />
              <Trans>{price()} each</Trans>
            </span>
            <button onClick={props.onSeeAll}>
              <Trans>See all {count()}</Trans>
              <Symbol size={18}>chevron_right</Symbol>
            </button>
          </div>
        </div>

        {/* three plates stacked and tilted, playing */}
        <div class="stack" aria-hidden="true">
          <For each={stack()}>
            {(item, i) => (
              <div class="plate" style={{ "--i": i() }}>
                <Nameplate src={item.image ?? undefined} playing />
                <span class="label">{item.name}</span>
              </div>
            )}
          </For>
        </div>
      </div>

      <div class="row">
        <For each={picks()}>{(item, i) => props.children(item, i())}</For>
      </div>
    </Band>
  );
}

export const Band = styled("section", {
  base: {
    position: "relative",
    isolation: "isolate",
    display: "flex",
    flexDirection: "column",
    gap: "22px",
    padding: "28px",
    color: "var(--md-sys-color-on-surface)",
    borderRadius: "24px",
    overflow: "hidden",
    background:
      "linear-gradient(135deg, color-mix(in srgb, #7C5CFF 16%, var(--md-sys-color-surface-container-high)), color-mix(in srgb, #F0407F 7%, var(--md-sys-color-surface-container)) 60%, color-mix(in srgb, var(--md-sys-color-surface-container) 80%, transparent))",
    backdropFilter: "blur(16px)",
    boxShadow:
      "0 30px 60px -30px rgba(0, 0, 0, 0.8), inset 0 1px 0 rgba(255, 255, 255, 0.08), inset 0 0 0 1px rgba(139, 108, 255, 0.22)",
    animation: "gangioFadeUp 0.4s cubic-bezier(.22,1,.36,1) both",

    "& .head": {
      display: "flex",
      flexWrap: "wrap",
      alignItems: "center",
      justifyContent: "space-between",
      gap: "24px 40px",
    },
    "& .lead": { display: "flex", flexDirection: "column", gap: "8px", maxWidth: "460px" },
    "& .eyebrow": {
      alignSelf: "flex-start",
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      padding: "5px 11px",
      borderRadius: "999px",
      fontSize: "11.5px",
      fontWeight: 900,
      letterSpacing: "0.08em",
      textTransform: "uppercase",
      color: "#d4c8ff",
      background: "rgba(139, 108, 255, 0.2)",
      boxShadow: "inset 0 0 0 1px rgba(139, 108, 255, 0.4)",
    },
    "& h2": { margin: 0, fontSize: "38px", lineHeight: 1.05, fontWeight: 900, letterSpacing: "-0.02em" },
    "& p": { margin: 0, fontSize: "14.5px", lineHeight: 1.5, color: "var(--md-sys-color-on-surface-variant)" },
    "& .meta": { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "10px", marginTop: "6px", whiteSpace: "nowrap" },
    "& .price": {
      display: "inline-flex",
      alignItems: "center",
      gap: "7px",
      height: "38px",
      padding: "0 14px",
      borderRadius: "999px",
      fontSize: "14px",
      fontWeight: 800,
      background: "rgba(255, 255, 255, 0.07)",
      boxShadow: "inset 0 0 0 1px rgba(255, 255, 255, 0.1)",
    },
    "& .meta button": {
      display: "inline-flex",
      alignItems: "center",
      gap: "4px",
      height: "38px",
      padding: "0 10px 0 16px",
      border: "none",
      borderRadius: "999px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "14px",
      fontWeight: 800,
      color: "#fff",
      background: "#7C5CFF",
      transition: "filter 0.15s, transform 0.15s",
      _hover: { filter: "brightness(1.1)", transform: "translateY(-1px)" },
    },

    "& .stack": {
      position: "relative",
      width: "330px",
      height: "150px",
      perspective: "900px",
      flexShrink: 0,
    },
    "& .plate": {
      position: "absolute",
      left: "calc(var(--i) * 26px)",
      top: "calc(var(--i) * 40px)",
      isolation: "isolate",
      overflow: "hidden",
      display: "flex",
      alignItems: "center",
      width: "280px",
      height: "52px",
      padding: "0 14px",
      borderRadius: "12px",
      background: "var(--md-sys-color-surface-container)",
      boxShadow: "0 18px 30px -14px rgba(0, 0, 0, 0.8), inset 0 0 0 1px rgba(255, 255, 255, 0.08)",
      transform: "rotateY(-16deg) rotateX(8deg)",
      transformOrigin: "left center",
      transition: "transform 0.45s cubic-bezier(.2,.8,.2,1)",
      animation: "gangioRise 0.6s cubic-bezier(.2,.8,.2,1) backwards",
      animationDelay: "calc(var(--i) * 90ms)",
    },
    "& .head:hover .plate": { transform: "rotateY(-6deg) rotateX(3deg) translateX(calc(var(--i) * 8px))" },
    "& .label": { fontSize: "15px", fontWeight: 800, textShadow: "0 1px 6px rgba(0, 0, 0, 0.7)" },

    "& .row": {
      display: "grid",
      gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
      gap: "14px",
    },
    "@media (max-width: 760px)": { "& .stack": { display: "none" } },
  },
});
