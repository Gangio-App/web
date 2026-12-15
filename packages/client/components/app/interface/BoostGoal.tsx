import { For, Show, createSignal } from "solid-js";
import { Portal } from "solid-js/web";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { BOOST_TIERS, ServerPerks, UPLOAD_LIMITS } from "@revolt/common/lib/gangio";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

const BOOST_BADGE = "/assets/web/boosted.webp";

/**
 * Where a server is on the way to its next boost level
 */
export function boostGoal(p: Pick<ServerPerks, "boosts" | "tiers" | "pool">) {
  const tiers = p.tiers?.length ? p.tiers : [1, 3, 6];
  const level = tiers.filter((t) => p.boosts >= t).length;
  const next = tiers[level];
  // coins already in the pool count as part of the next boost
  const partial = p.pool?.goal ? Math.min(p.pool.balance / p.pool.goal, 0.99) : 0;
  const progress = next ? Math.min((p.boosts + partial) / next, 1) : 1;
  return { level, next, progress, max: !next };
}

/**
 * Boost bar under a server's name: one segment per level, filling as boosts come in
 */
export function BoostGoal(props: {
  perks: Pick<ServerPerks, "boosts" | "tiers" | "pool">;
  onClick?: () => void;
}) {
  const { t } = useLingui();
  const goal = () => boostGoal(props.perks);
  const level = () => goal().level;
  const nextLevel = () => goal().level + 1;
  const missing = () => Math.max(0, (goal().next ?? 0) - props.perks.boosts);
  const tiers = () => (props.perks.tiers?.length ? props.perks.tiers : [1, 3, 6]);
  const partial = () =>
    props.perks.pool?.goal ? Math.min(props.perks.pool.balance / props.perks.pool.goal, 0.99) : 0;

  // how full each level's segment is, 0..1
  const segment = (i: number) => {
    const from = i ? tiers()[i - 1] : 0;
    const to = tiers()[i];
    return Math.min(1, Math.max(0, (props.perks.boosts + partial() - from) / (to - from)));
  };

  // what each level unlocks, for the hover card
  const perks = (l: number) => {
    const emoji = BOOST_TIERS[l - 1]?.emoji ?? 0;
    const mb = Math.round((UPLOAD_LIMITS[l] ?? 0) / 1e6);
    return (
      [
        [
          { icon: "workspace_premium", text: t`Boosted badge on the banner` },
          { icon: "gif_box", text: t`Animated server icon` },
          { icon: "wallpaper", text: t`Invite background` },
        ],
        [
          { icon: "link", text: t`Custom invite link` },
          { icon: "sell", text: t`Server tag next to members' names` },
        ],
        [{ icon: "panorama", text: t`Animated server banner` }],
      ][l - 1] ?? []
    ).concat([
      { icon: "add_reaction", text: t`${emoji} emoji slots` },
      { icon: "upload_file", text: t`Uploads up to ${mb} MB` },
    ]);
  };
  const shownLevel = () => (goal().max ? level() : nextLevel());
  const total = () => tiers()[tiers().length - 1];
  const boostsText = () => {
    const n = props.perks.boosts;
    const of = goal().next ?? total();
    return t`${n} / ${of} boosts`;
  };
  const leftText = () => {
    const n = missing();
    const l = nextLevel();
    return n === 1 ? t`1 more boost to Level ${l}` : t`${n} more boosts to Level ${l}`;
  };

  // hover card, placed under the bar (portal so the sidebar can't clip it)
  const [card, setCard] = createSignal<{ x: number; y: number }>();
  let hoverTimer: ReturnType<typeof setTimeout> | undefined;
  const enter = (e: MouseEvent) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    clearTimeout(hoverTimer);
    hoverTimer = setTimeout(() => setCard({ x: r.left + r.width / 2, y: r.bottom + 8 }), 250);
  };
  const leave = () => {
    clearTimeout(hoverTimer);
    setCard(undefined);
  };

  return (
    <>
    <Bar
      type="button"
      onClick={() => {
        leave();
        props.onClick?.();
      }}
      onMouseEnter={enter}
      onMouseLeave={leave}
      data-max={goal().max ? "" : undefined}
    >
      <div class="top">
        <img src={BOOST_BADGE} alt="" draggable={false} />
        <span class="goal">
          <Show when={!goal().max} fallback={<Trans>Level {level()} reached</Trans>}>
            <Trans>Goal: Level {nextLevel()}</Trans>
          </Show>
        </span>
        <span class="cta">
          <Trans>Boost now</Trans>
          <span class="arrow">›</span>
        </span>
      </div>
      <div class="segments">
        {tiers().map((_, i) => (
          <div class="seg">
            <div class="fill" style={{ transform: `scaleX(${segment(i)})`, "transition-delay": `${i * 90}ms` }} />
          </div>
        ))}
      </div>
    </Bar>
    <Show when={card()}>
      {(pos) => (
        <Portal>
          <HoverCard style={{ left: `${pos().x}px`, top: `${pos().y}px` }}>
            <div class="head">
              <img src={BOOST_BADGE} alt="" />
              <div>
                <strong>{boostsText()}</strong>
                <span>
                  <Show when={!goal().max} fallback={<Trans>Every perk is unlocked</Trans>}>
                    {leftText()}
                  </Show>
                </span>
              </div>
            </div>
            <div class="meter">
              <i style={{ width: `${goal().progress * 100}%` }} />
            </div>
            <span class="sub">
              <Show when={!goal().max} fallback={<Trans>Unlocked at Level {level()}</Trans>}>
                <Trans>Unlocks at Level {shownLevel()}</Trans>
              </Show>
            </span>
            <ul>
              <For each={perks(shownLevel())}>
                {(perk, i) => (
                  <li style={{ "animation-delay": `${i() * 30}ms` }}>
                    <Symbol size={16}>{perk.icon}</Symbol>
                    {perk.text}
                  </li>
                )}
              </For>
            </ul>
          </HoverCard>
        </Portal>
      )}
    </Show>
    </>
  );
}

const HoverCard = styled("div", {
  base: {
    position: "fixed",
    zIndex: 60,
    width: "250px",
    transform: "translateX(-50%)",
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    padding: "12px",
    borderRadius: "14px",
    pointerEvents: "none",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container-high)",
    boxShadow: "0 16px 40px -12px rgba(0, 0, 0, 0.6), inset 0 0 0 1px var(--gangio-divider)",
    animation: "gangioTipPopCentered 0.22s cubic-bezier(.2, .9, .3, 1) both",
    transformOrigin: "top center",
    "& .head": { display: "flex", alignItems: "center", gap: "10px" },
    "& .head img": { width: "28px", height: "28px" },
    "& .head div": { display: "flex", flexDirection: "column" },
    "& .head strong": { fontSize: "14px", fontWeight: 800, fontVariantNumeric: "tabular-nums" },
    "& .head span": { fontSize: "12.5px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .meter": {
      height: "4px",
      borderRadius: "999px",
      overflow: "hidden",
      background: "color-mix(in srgb, var(--md-sys-color-on-surface) 10%, transparent)",
    },
    "& .meter i": { display: "block", height: "100%", borderRadius: "inherit", background: "#10b981" },
    "& .sub": {
      marginTop: "2px",
      fontSize: "10.5px",
      fontWeight: 800,
      letterSpacing: "0.08em",
      textTransform: "uppercase",
      color: "var(--md-sys-color-outline)",
    },
    "& ul": { listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: "6px" },
    "& li": {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      fontSize: "13px",
      animation: "gangioNoteIn 0.22s cubic-bezier(.23, 1, .32, 1) backwards",
    },
    "& li > span:first-child": { color: "var(--md-sys-color-primary)" },
  },
});

const Bar = styled("button", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    width: "auto",
    margin: "8px 10px 4px",
    padding: "10px 12px 12px",
    borderRadius: "12px",
    background: "var(--md-sys-color-surface-container)",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 7%, transparent)",
    border: "none",
    cursor: "pointer",
    font: "inherit",
    textAlign: "start",
    color: "var(--md-sys-color-on-surface)",
    transition: "background-color var(--transitions-fast)",
    _hover: {
      background: "var(--md-sys-color-surface-container-high)",
      "& .cta": { color: "var(--md-sys-color-on-surface)" },
      "& .seg": { background: "color-mix(in srgb, var(--md-sys-color-on-surface) 16%, transparent)" },
      "& .arrow": { transform: "translateX(2px)" },
      "& img": { transform: "rotate(-8deg) scale(1.1)" },
    },
    "& .top": { display: "flex", alignItems: "center", gap: "8px", fontSize: "13.5px", fontWeight: 700 },
    "& img": { width: "20px", height: "20px", transition: "transform 0.3s cubic-bezier(.34, 1.56, .64, 1)" },
    "& .goal": { flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
    "& .dim": { fontWeight: 500, color: "var(--md-sys-color-on-surface-variant)" },
    "& .cta": {
      display: "inline-flex",
      alignItems: "center",
      gap: "3px",
      fontSize: "12px",
      fontWeight: 600,
      color: "var(--md-sys-color-on-surface-variant)",
      transition: "color var(--transitions-fast)",
    },
    "& .arrow": { fontSize: "16px", lineHeight: 1, transition: "transform var(--transitions-fast)" },
    "& .segments": { display: "grid", gridAutoFlow: "column", gridAutoColumns: "1fr", gap: "5px" },
    "& .seg": {
      height: "5px",
      borderRadius: "999px",
      overflow: "hidden",
      background: "var(--md-sys-color-surface-container-highest)",
    },
    "& .fill": {
      height: "100%",
      borderRadius: "inherit",
      background: "#10b981",
      transformOrigin: "left center",
      transition: "transform 0.7s cubic-bezier(.23, 1, .32, 1)",
      // fills in from the left when the server opens
      animation: "gangioSegFill 0.8s cubic-bezier(.23, 1, .32, 1) backwards",
    },
    "& .seg:nth-child(2) .fill": { animationDelay: "0.1s" },
    "& .seg:nth-child(3) .fill": { animationDelay: "0.2s" },
    // a reached level reads as done: the whole bar is lit and the label is green
    "&[data-max] .goal": { color: "var(--md-sys-color-on-surface)" },
  },
});
