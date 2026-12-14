import { Show } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { ServerPerks } from "@revolt/common/lib/gangio";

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

  return (
    <Bar
      type="button"
      onClick={() => props.onClick?.()}
      data-max={goal().max ? "" : undefined}
      title={t`Boost this server`}
    >
      <div class="top">
        <img src={BOOST_BADGE} alt="" draggable={false} />
        <span class="goal">
          <Show
            when={!goal().max}
            fallback={
              <Trans>
                Level {level()} <span class="dim">· Full power</span>
              </Trans>
            }
          >
            <Show
              when={level() > 0}
              fallback={<Trans>{missing()} boosts to Level 1</Trans>}
            >
              <Trans>
                Level {level()} <span class="dim">· {missing()} to Level {nextLevel()}</span>
              </Trans>
            </Show>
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
  );
}

const Bar = styled("button", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    width: "100%",
    padding: "10px 12px 12px",
    border: "none",
    background: "transparent",
    cursor: "pointer",
    font: "inherit",
    textAlign: "start",
    color: "var(--md-sys-color-on-surface)",
    transition: "background-color var(--transitions-fast)",
    _hover: {
      background: "color-mix(in srgb, var(--md-sys-color-on-surface) 4%, transparent)",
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
