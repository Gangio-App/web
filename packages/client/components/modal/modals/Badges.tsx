import { For, Show, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { BiSolidShield } from "solid-icons/bi";
import { styled } from "styled-system/jsx";

import { BOOSTER_STEPS, boosterFilter, boosterStep } from "@revolt/common/lib/gangio";
import { Dialog, DialogProps } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { Modals } from "../types";

export type BadgeInfo = {
  key: string;
  src: string;
  /** Draw the shield icon instead of an image */
  shield?: boolean;
  name: string;
  /** One line under the name: since when, or how it was earned */
  label: string;
  about: string;
  rarity: "common" | "rare" | "epic" | "legendary";
  /** Server booster: months boosted, for the tier ladder */
  months?: number;
  filter?: string;
};

const RARITY_COLOUR: Record<BadgeInfo["rarity"], string> = {
  common: "#94a3b8",
  rare: "#60a5fa",
  epic: "#a78bfa",
  legendary: "#fbbf24",
};
const BOOSTER = "#f47fff";

/**
 * Someone's badges: the list on the left, the chosen badge on the right with
 * what it's for and, for the Server booster badge, the tier ladder.
 */
export function BadgesModal(props: DialogProps & Modals & { type: "badges" }) {
  const { t } = useLingui();
  const [selected, setSelected] = createSignal(props.selected);
  const badge = () => props.items.find((i) => i.key === selected()) ?? props.items[0];

  const rarityLabel = (r: BadgeInfo["rarity"]) =>
    r === "legendary" ? t`Legendary` : r === "epic" ? t`Epic` : r === "rare" ? t`Rare` : t`Common`;
  const tierLabel = (months: number) =>
    months === 0
      ? t`First day`
      : months === 1
        ? t`1 month`
        : months === 12
          ? t`1 year`
          : months === 24
            ? t`2 years`
            : t`${months} months`;
  const tint = () => (badge()?.key === "booster" ? BOOSTER : RARITY_COLOUR[badge()?.rarity ?? "common"]);
  const step = () => (badge()?.months !== undefined ? boosterStep(badge()!.months!) : -1);
  const next = () => (step() >= 0 ? BOOSTER_STEPS[step() + 1] : undefined);

  const art = (item: BadgeInfo, size: number, filter?: string) => (
    <Show when={!item.shield} fallback={<BiSolidShield size={size} />}>
      <img src={item.src} width={size} height={size} style={{ filter: filter ?? item.filter }} alt="" />
    </Show>
  );

  return (
    <Dialog show={props.show} onClose={props.onClose} wide>
      <Layout onClick={(e) => e.stopPropagation()}>
        <List>
          <h2>{t`${props.owner}'s badges`}</h2>
          <div class="grid">
            <For each={props.items}>
              {(item) => (
                <button
                  type="button"
                  data-active={item.key === badge()?.key ? "" : undefined}
                  style={{ "--tint": item.key === "booster" ? BOOSTER : RARITY_COLOUR[item.rarity] }}
                  onClick={() => setSelected(item.key)}
                >
                  <span class="well">{art(item, 40)}</span>
                  <span class="name">{item.name}</span>
                </button>
              )}
            </For>
          </div>
        </List>

        <Show when={badge()}>
          {(b) => (
            <Detail style={{ "--tint": tint() }}>
              <button type="button" class="close" aria-label={t`Close`} onClick={props.onClose}>
                <Symbol size={22}>close</Symbol>
              </button>
              <div class="hero">{art(b(), 120)}</div>
              <h1>{b().name}</h1>
              <div class="chips">
                <Show when={step() >= 0}>
                  <span class="chip tier">{tierLabel(BOOSTER_STEPS[step()])}</span>
                </Show>
                <span class="chip" style={{ color: RARITY_COLOUR[b().rarity] }}>
                  {rarityLabel(b().rarity)}
                </span>
              </div>
              <p class="sub">{b().label}</p>

              <section>
                <h3>
                  <Trans>What it is for</Trans>
                </h3>
                <p>{b().about}</p>
              </section>

              <Show when={step() >= 0}>
                <section>
                  <h3>
                    <Trans>How it climbs</Trans>
                  </h3>
                  <p>
                    {next() !== undefined
                      ? t`Climbs while a community stays boosted without a break. Next tier at ${tierLabel(next()!)}.`
                      : t`Top tier reached. Thank you for boosting!`}
                  </p>
                </section>
                <section>
                  <h3>{t`${props.owner}'s progress`}</h3>
                  <div class="ladder">
                    <For each={BOOSTER_STEPS}>
                      {(months, i) => (
                        <div
                          class="tier"
                          data-current={i() === step() ? "" : undefined}
                          data-locked={i() > step() ? "" : undefined}
                        >
                          <span class="art">
                            {art(b(), 44, boosterFilter(months))}
                            <Show when={i() > step()}>
                              <span class="lock">
                                <Symbol size={12} fill>
                                  lock
                                </Symbol>
                              </span>
                            </Show>
                          </span>
                          <span>{tierLabel(months)}</span>
                        </div>
                      )}
                    </For>
                  </div>
                </section>
              </Show>
            </Detail>
          )}
        </Show>
      </Layout>
    </Dialog>
  );
}

const Layout = styled("div", {
  base: {
    display: "flex",
    width: "min(1040px, calc(100vw - 48px))",
    height: "min(720px, calc(100vh - 96px))",
    borderRadius: "22px",
    overflow: "hidden",
    background: "var(--md-sys-color-surface-container)",
    border: "1px solid color-mix(in srgb, var(--md-sys-color-outline) 30%, transparent)",
    color: "var(--md-sys-color-on-surface)",
    "@media (max-width: 720px)": { flexDirection: "column" },
  },
});

const List = styled("div", {
  base: {
    width: "320px",
    flexShrink: 0,
    padding: "24px",
    overflowY: "auto",
    background: "var(--md-sys-color-surface-container-low)",
    borderRight: "1px solid color-mix(in srgb, var(--md-sys-color-outline) 25%, transparent)",
    "@media (max-width: 720px)": { width: "auto", maxHeight: "220px", borderRight: "none" },

    "& h2": { fontSize: "18px", fontWeight: 800, margin: "0 0 16px" },
    "& .grid": { display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "10px" },
    "& button": {
      all: "unset",
      cursor: "pointer",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      gap: "6px",
      padding: "8px 4px",
      borderRadius: "16px",
      border: "1.5px solid transparent",
      textAlign: "center",
      transition: "background .12s, border-color .12s",
    },
    "& button:hover": { background: "var(--md-sys-color-surface-container-high)" },
    "& button[data-active]": {
      background: "color-mix(in srgb, var(--tint) 14%, transparent)",
      borderColor: "var(--tint)",
    },
    "& .well": {
      width: "64px",
      height: "64px",
      borderRadius: "18px",
      display: "grid",
      placeItems: "center",
      background: "var(--md-sys-color-surface-container-highest)",
    },
    "& .name": {
      fontSize: "12.5px",
      fontWeight: 700,
      lineHeight: 1.25,
      display: "-webkit-box",
      WebkitLineClamp: 2,
      WebkitBoxOrient: "vertical",
      overflow: "hidden",
    },
  },
});

const Detail = styled("div", {
  base: {
    position: "relative",
    flex: 1,
    overflowY: "auto",
    padding: "0 32px 32px",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",

    "& .close": {
      all: "unset",
      cursor: "pointer",
      position: "absolute",
      top: "16px",
      right: "16px",
      width: "40px",
      height: "40px",
      borderRadius: "50%",
      display: "grid",
      placeItems: "center",
      background: "var(--md-sys-color-surface-container-highest)",
      zIndex: 1,
    },
    "& .hero": {
      alignSelf: "stretch",
      margin: "0 -32px",
      height: "240px",
      display: "grid",
      placeItems: "center",
      background: "color-mix(in srgb, var(--tint) 12%, var(--md-sys-color-surface-container))",
      borderBottom: "1px solid color-mix(in srgb, var(--tint) 25%, transparent)",
      marginBottom: "20px",
    },
    "& h1": { fontSize: "28px", fontWeight: 800, margin: "0 0 10px", textAlign: "center" },
    "& .chips": { display: "flex", gap: "6px", marginBottom: "10px" },
    "& .chip": {
      fontSize: "13px",
      fontWeight: 700,
      padding: "3px 12px",
      borderRadius: "999px",
      background: "var(--md-sys-color-surface-container-highest)",
    },
    "& .chip.tier": { background: "color-mix(in srgb, var(--tint) 22%, transparent)", color: "var(--tint)" },
    "& .sub": { margin: "0 0 20px", color: "var(--md-sys-color-on-surface-variant)", textAlign: "center" },
    "& section": { alignSelf: "stretch", marginBottom: "20px" },
    "& h3": {
      fontSize: "12.5px",
      fontWeight: 800,
      letterSpacing: "0.06em",
      textTransform: "uppercase",
      color: "var(--md-sys-color-on-surface-variant)",
      margin: "0 0 6px",
    },
    "& section p": { margin: 0, fontSize: "15.5px", lineHeight: 1.5 },
    "& .ladder": { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(104px, 1fr))", gap: "8px" },
    "& .tier": {
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      gap: "8px",
      padding: "14px 6px",
      borderRadius: "16px",
      background: "var(--md-sys-color-surface-container-high)",
      border: "1.5px solid transparent",
      fontSize: "13px",
      fontWeight: 700,
    },
    "& .tier[data-current]": {
      borderColor: "var(--tint)",
      background: "color-mix(in srgb, var(--tint) 14%, transparent)",
    },
    "& .tier[data-locked]": { color: "var(--md-sys-color-on-surface-variant)" },
    "& .tier[data-locked] img": { opacity: 0.4 },
    "& .art": { position: "relative", display: "flex" },
    "& .lock": {
      position: "absolute",
      right: "-6px",
      bottom: "-4px",
      width: "20px",
      height: "20px",
      borderRadius: "50%",
      display: "grid",
      placeItems: "center",
      background: "var(--md-sys-color-surface-container-highest)",
    },
  },
});
