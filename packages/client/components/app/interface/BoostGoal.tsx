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
 * Boost goal bar shown under a server's name
 */
export function BoostGoal(props: {
  perks: Pick<ServerPerks, "boosts" | "tiers" | "pool">;
  onClick?: () => void;
}) {
  const { t } = useLingui();
  const goal = () => boostGoal(props.perks);
  const count = () => props.perks.boosts;
  const target = () => goal().next ?? count();
  const nextLevel = () => goal().level + 1;
  const level = () => goal().level;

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
          <Show when={!goal().max} fallback={<Trans>Level {level()} reached</Trans>}>
            <Trans>Goal: Level {nextLevel()}</Trans>
          </Show>
        </span>
        <span class="count">
          {count()}/{target()}
          <Show when={!goal().max}>
            <span class="arrow">›</span>
          </Show>
        </span>
      </div>
      <div class="track">
        <div class="fill" style={{ width: `${Math.max(goal().progress * 100, 3)}%` }} />
      </div>
    </Bar>
  );
}

const Bar = styled("button", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "6px",
    width: "100%",
    padding: "8px 12px 10px",
    border: "none",
    background: "transparent",
    cursor: "pointer",
    font: "inherit",
    textAlign: "start",
    color: "var(--md-sys-color-on-surface)",
    borderBottom: "1px solid color-mix(in srgb, var(--md-sys-color-on-surface) 6%, transparent)",
    transition: "background 0.15s",
    _hover: { background: "color-mix(in srgb, var(--md-sys-color-on-surface) 4%, transparent)" },
    "& .top": { display: "flex", alignItems: "center", gap: "6px", fontSize: "12px", fontWeight: 700 },
    "& img": { width: "16px", height: "16px" },
    "& .goal": { flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
    "& .count": {
      display: "inline-flex",
      alignItems: "center",
      gap: "4px",
      fontVariantNumeric: "tabular-nums",
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& .arrow": { fontSize: "15px", lineHeight: 1, opacity: 0.7 },
    "& .track": {
      height: "6px",
      borderRadius: "999px",
      overflow: "hidden",
      background: "var(--md-sys-color-surface-container-highest)",
    },
    "& .fill": {
      height: "100%",
      borderRadius: "inherit",
      background: "linear-gradient(90deg, #10b981, #6ee7b7, #10b981)",
      backgroundSize: "200% 100%",
      boxShadow: "0 0 10px rgba(52, 211, 153, 0.5)",
      transition: "width 0.6s cubic-bezier(.22,1,.36,1)",
      animation: "gangioSuperSheen 3s linear infinite",
    },
    "&[data-max] .fill": { animation: "none" },
  },
});
