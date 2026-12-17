import { For, Show, createEffect, createMemo, createSignal, onMount } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { BiSolidShield } from "solid-icons/bi";
import { useNavigate } from "@solidjs/router";
import { styled } from "styled-system/jsx";

import {
  badgePrefsFor,
  buildBadgeItems,
  loadBadgePrefs,
  saveBadgePrefs,
  useBadgeCatalog,
} from "@revolt/ui/components/features/profiles/ProfileBadges";
import type { BadgeInfo } from "@revolt/modal/modals/Badges";
import { useClient } from "@revolt/client";
import { useTime } from "@revolt/i18n";
import { genesisTierIcon, useGenesisTier, useGenesisTierName } from "@revolt/app/interface/GenesisIcon";
import { boosterFor } from "@revolt/common/lib/gangio";
import { useModals } from "@revolt/modal";
import { useState } from "@revolt/state";
import { Column } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

/** Order keys by the saved order; keys not saved yet keep their place at the end */
function orderKeys(keys: string[], order: string[]) {
  const rank = new Map(order.map((k, i) => [k, i]));
  return [...keys].sort((a, b) => (rank.get(a) ?? Number.MAX_SAFE_INTEGER) - (rank.get(b) ?? Number.MAX_SAFE_INTEGER));
}

/** Colour family of a badge, as "r, g, b" for the card glow */
function tintOf(key: string) {
  if (key === "genesis") return "124, 92, 255";
  if (key === "booster") return "244, 127, 255";
  if (key === "gangio") return "167, 139, 250";
  return "124, 92, 255";
}

/**
 * Edit badges: hide, show and reorder the badges on your profile, and see the
 * badges you can still get (Genesis, server booster)
 */
export function BadgeSettings() {
  const { t, i18n } = useLingui();
  const client = useClient();
  const state = useState();
  const navigate = useNavigate();
  const modals = useModals();
  const dayjs = useTime();
  const dynamicBadges = useBadgeCatalog();
  const tierOf = useGenesisTier();
  const tierName = useGenesisTierName();

  const token = () => state.auth.getSession()?.token;
  const me = () => client().user!;

  const [hidden, setHidden] = createSignal<string[]>([]);
  const [order, setOrder] = createSignal<string[]>([]);
  const [ready, setReady] = createSignal(false);
  const [saving, setSaving] = createSignal(false);
  const [error, setError] = createSignal<string>();

  onMount(() => loadBadgePrefs(me().id));

  // Take the saved settings once they arrive (and refresh when they change elsewhere)
  createEffect(() => {
    const pref = badgePrefsFor(me().id);
    if (!pref || ready()) return;
    setHidden(pref.hidden);
    setOrder(pref.order);
    setReady(true);
  });

  /** All owned badges in the chosen order, hidden ones included */
  const allItems = createMemo<BadgeInfo[]>(() => {
    const built = buildBadgeItems(me(), {
      t,
      dayjs,
      dynamicBadges: dynamicBadges(),
      genesisTier: tierOf(me().id),
      tierName,
      locale: i18n().locale,
    });
    const keys = orderKeys(
      built.map((b) => b.key),
      order(),
    );
    const byKey = new Map(built.map((b) => [b.key, b]));
    return keys.map((k) => byKey.get(k)).filter((b): b is BadgeInfo => !!b);
  });

  const visibleItems = createMemo(() => allItems().filter((b) => !hidden().includes(b.key)));
  const shownCount = () => visibleItems().length;

  async function persist(nextHidden: string[], nextOrder: string[]) {
    setError(undefined);
    setSaving(true);
    setHidden(nextHidden);
    setOrder(nextOrder);
    try {
      await saveBadgePrefs(token(), me().id, { hidden: nextHidden, order: nextOrder });
    } catch (e) {
      setError(e instanceof Error ? e.message : t`Could not save. Try again.`);
    } finally {
      setSaving(false);
    }
  }

  function toggle(key: string) {
    const next = hidden().includes(key) ? hidden().filter((k) => k !== key) : [...hidden(), key];
    const nextOrder = allItems().map((b) => b.key);
    void persist(next, nextOrder.length ? nextOrder : order());
  }

  function move(key: string, dir: -1 | 1) {
    const keys = allItems().map((b) => b.key);
    const i = keys.indexOf(key);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= keys.length) return;
    [keys[i], keys[j]] = [keys[j], keys[i]];
    void persist(hidden(), keys);
  }

  const art = (item: BadgeInfo, size: number) => (
    <Show when={!item.shield} fallback={<BiSolidShield size={size} />}>
      <img src={item.src} width={size} height={size} style={item.filter ? { filter: item.filter } : undefined} alt="" />
    </Show>
  );

  const hasGenesis = () => tierOf(me().id) > 0;
  const hasBooster = () => !!boosterFor(me().id);

  function openGenesis() {
    modals.closeAll();
    navigate("/genesis");
  }

  return (
    <Column>
      <Intro>
        <div class="text">
          <p>
            <Trans>Use the arrows to change the order. Hide the ones you do not want others to see.</Trans>
          </p>
        </div>
        <span class="status" data-busy={saving() ? "" : undefined}>
          <Show
            when={saving()}
            fallback={
              <>
                <Symbol size={15} fill>
                  check_circle
                </Symbol>
                <Trans>Saved</Trans>
              </>
            }
          >
            <Symbol size={15}>progress_activity</Symbol>
            <Trans>Saving…</Trans>
          </Show>
        </span>
      </Intro>

      <Show
        when={allItems().length > 0}
        fallback={
          <Empty>
            <Symbol size={26}>military_tech</Symbol>
            <span>
              <Trans>You do not have any badges yet.</Trans>
            </span>
          </Empty>
        }
      >
        <Preview>
          <span class="label">
            <Trans>Preview on your profile</Trans>
            <em>{t`${shownCount()} of ${allItems().length} shown`}</em>
          </span>
          <div class="row">
            <Show
              when={visibleItems().length > 0}
              fallback={
                <span class="none">
                  <Trans>No badges shown</Trans>
                </span>
              }
            >
              <For each={visibleItems()}>
                {(item) => (
                  <span
                    class="badge"
                    aria-label={item.name}
                    use:floating={{
                      tooltip: {
                        placement: "top",
                        aria: item.name,
                        content: () => (
                          <Tip>
                            <b>{item.name}</b>
                            <Show when={(item.tip ?? item.label) !== item.name}>
                              <span>{item.tip ?? item.label}</span>
                            </Show>
                          </Tip>
                        ),
                      },
                    }}
                  >
                    {art(item, 26)}
                  </span>
                )}
              </For>
            </Show>
          </div>
        </Preview>

        <Grid>
          <For each={allItems()}>
            {(item, index) => {
              const isHidden = () => hidden().includes(item.key);
              const pos = () => allItems().findIndex((b) => b.key === item.key);
              return (
                <Tile
                  data-hidden={isHidden() ? "" : undefined}
                  style={{ "--tint": tintOf(item.key), "animation-delay": `${Math.min(index(), 12) * 30}ms` }}
                >
                  <span
                    class="art"
                    use:floating={{
                      tooltip: {
                        placement: "top",
                        aria: item.name,
                        content: () => (
                          <Tip>
                            <b>{item.name}</b>
                            <Show when={(item.tip ?? item.label) !== item.name}>
                              <span>{item.tip ?? item.label}</span>
                            </Show>
                          </Tip>
                        ),
                      },
                    }}
                  >
                    {art(item, 48)}
                  </span>
                  <span class="name">{item.name}</span>

                  <button
                    type="button"
                    class="eye"
                    role="switch"
                    aria-checked={!isHidden()}
                    aria-label={isHidden() ? t`Show ${item.name} on profile` : t`Hide ${item.name} on profile`}
                    disabled={saving()}
                    onClick={() => toggle(item.key)}
                  >
                    <Symbol size={16} fill>
                      {isHidden() ? "visibility_off" : "visibility"}
                    </Symbol>
                  </button>

                  <span class="arrows">
                    <button
                      type="button"
                      aria-label={t`Move ${item.name} earlier`}
                      disabled={pos() === 0 || saving()}
                      onClick={() => move(item.key, -1)}
                    >
                      <Symbol size={17}>chevron_left</Symbol>
                    </button>
                    <button
                      type="button"
                      aria-label={t`Move ${item.name} later`}
                      disabled={pos() === allItems().length - 1 || saving()}
                      onClick={() => move(item.key, 1)}
                    >
                      <Symbol size={17}>chevron_right</Symbol>
                    </button>
                  </span>
                </Tile>
              );
            }}
          </For>
        </Grid>
      </Show>

      <Show when={error()}>
        <ErrorText>{error()}</ErrorText>
      </Show>

      <Show when={!hasGenesis() || !hasBooster()}>
        <Section>
          <h3>
            <Trans>Badges you can get</Trans>
          </h3>
          <EarnList>
            <Show when={!hasGenesis()}>
              <EarnItem>
                <span class="art">
                  <img src={genesisTierIcon(1)} width={34} height={34} alt="" />
                </span>
                <span class="text">
                  <strong>Genesis</strong>
                  <span>
                    <Trans>Support Gangio with Genesis and wear this badge. Its colour deepens the longer you stay.</Trans>
                  </span>
                </span>
                <EarnButton type="button" onClick={openGenesis}>
                  <Trans>Get Genesis</Trans>
                  <Symbol size={16}>arrow_forward</Symbol>
                </EarnButton>
              </EarnItem>
            </Show>
            <Show when={!hasBooster()}>
              <EarnItem>
                <span class="art">
                  <img src="/assets/web/boosted.webp" width={34} height={34} alt="" />
                </span>
                <span class="text">
                  <strong>
                    <Trans>Server booster</Trans>
                  </strong>
                  <span>
                    <Trans>Boost a community from its boost panel. The badge grows the longer you boost without a break.</Trans>
                  </span>
                </span>
              </EarnItem>
            </Show>
          </EarnList>
        </Section>
      </Show>
    </Column>
  );
}

const Tip = styled("span", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "1px",
    "& b": { fontSize: "14.5px", fontWeight: 800, lineHeight: 1.3 },
    "& span": {
      fontSize: "13px",
      lineHeight: 1.35,
      color: "color-mix(in srgb, var(--md-sys-color-on-surface) 70%, transparent)",
    },
  },
});

const Intro = styled("div", {
  base: {
    display: "flex",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: "12px",
    marginBottom: "14px",
    "& .text": { minWidth: 0 },
    "& p": { margin: 0, fontSize: "13px", lineHeight: 1.4, color: "var(--md-sys-color-on-surface-variant)" },
    "& .status": {
      display: "inline-flex",
      alignItems: "center",
      gap: "5px",
      flexShrink: 0,
      marginTop: "2px",
      padding: "4px 9px",
      borderRadius: "999px",
      fontSize: "11.5px",
      fontWeight: 700,
      color: "#10b981",
      background: "color-mix(in srgb, #10b981 12%, transparent)",
    },
    "& .status[data-busy]": {
      color: "var(--md-sys-color-on-surface-variant)",
      background: "color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
      "& svg": { animation: "spin 1s linear infinite" },
    },
  },
});

const Empty = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "8px",
    padding: "28px 16px",
    borderRadius: "18px",
    fontSize: "13.5px",
    color: "var(--md-sys-color-on-surface-variant)",
    background: "var(--md-sys-color-surface-container)",
  },
});

const ErrorText = styled("div", {
  base: { fontSize: "13px", fontWeight: 600, color: "var(--md-sys-color-error)", marginTop: "10px" },
});

const Preview = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    padding: "12px 14px",
    marginBottom: "12px",
    borderRadius: "16px",
    background:
      "radial-gradient(90% 140% at 0% 0%, rgba(124, 92, 255, 0.14), transparent 60%), linear-gradient(180deg, color-mix(in srgb, var(--md-sys-color-surface-container-high) 90%, transparent), color-mix(in srgb, var(--md-sys-color-surface-container) 76%, transparent))",
    boxShadow: "inset 0 0 0 1px rgba(255, 255, 255, 0.06)",
    "& .label": {
      display: "flex",
      alignItems: "baseline",
      justifyContent: "space-between",
      gap: "10px",
      fontSize: "11.5px",
      fontWeight: 800,
      letterSpacing: "0.06em",
      textTransform: "uppercase",
      color: "var(--md-sys-color-outline)",
      "& em": { fontStyle: "normal", fontWeight: 600, letterSpacing: 0, textTransform: "none", fontSize: "12px" },
    },
    "& .row": { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px", minHeight: "30px" },
    "& .badge": {
      display: "grid",
      placeItems: "center",
      width: "32px",
      height: "32px",
      borderRadius: "10px",
      background: "color-mix(in srgb, var(--md-sys-color-on-surface) 7%, transparent)",
      filter: "drop-shadow(0 3px 5px rgba(0, 0, 0, 0.3))",
    },
    "& .none": { fontSize: "12.5px", color: "var(--md-sys-color-on-surface-variant)" },
  },
});

const Grid = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(96px, 1fr))",
    gap: "8px",
  },
});

const Tile = styled("div", {
  base: {
    position: "relative",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: "7px",
    minHeight: "118px",
    padding: "14px 8px 12px",
    borderRadius: "18px",
    background:
      "radial-gradient(110% 85% at 50% 0%, rgba(var(--tint), 0.2), transparent 62%), linear-gradient(180deg, color-mix(in srgb, var(--md-sys-color-surface-container-high) 90%, transparent), color-mix(in srgb, var(--md-sys-color-surface-container) 76%, transparent))",
    boxShadow: "inset 0 0 0 1px rgba(255, 255, 255, 0.06), 0 10px 22px -18px rgba(0, 0, 0, 0.7)",
    transition: "transform 0.18s cubic-bezier(.34,1.56,.64,1), box-shadow 0.18s, opacity 0.18s",
    animation: "gangioRise 0.4s cubic-bezier(.2,.8,.2,1) backwards",
    _hover: {
      transform: "translateY(-2px)",
      boxShadow: "inset 0 0 0 1px rgba(var(--tint), 0.38), 0 16px 28px -18px rgba(0, 0, 0, 0.8)",
    },
    _focusWithin: { boxShadow: "inset 0 0 0 1.5px var(--md-sys-color-primary)" },
    "& .art": {
      display: "grid",
      placeItems: "center",
      width: "64px",
      height: "64px",
      filter: "drop-shadow(0 8px 10px rgba(0, 0, 0, 0.38))",
      transition: "transform 0.25s cubic-bezier(.34,1.56,.64,1), opacity 0.18s",
    },
    "&:hover .art": { transform: "scale(1.06) rotate(-3deg)" },
    "& .name": {
      maxWidth: "100%",
      fontSize: "12.5px",
      fontWeight: 700,
      textAlign: "center",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },

    "& .eye": {
      position: "absolute",
      top: "6px",
      right: "6px",
      display: "grid",
      placeItems: "center",
      width: "27px",
      height: "27px",
      border: "none",
      borderRadius: "50%",
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "color-mix(in srgb, var(--md-sys-color-surface) 86%, transparent)",
      boxShadow: "0 2px 6px rgba(0, 0, 0, 0.3)",
      backdropFilter: "blur(6px)",
      opacity: 0.7,
      transition: "opacity 0.12s, color 0.12s, background 0.12s, transform 0.12s",
      _hover: { opacity: 1, transform: "scale(1.08)" },
      _disabled: { cursor: "default", opacity: 0.4 },
    },
    "& .arrows": {
      position: "absolute",
      insetInline: "6px",
      bottom: "6px",
      display: "flex",
      justifyContent: "space-between",
      opacity: 0,
      pointerEvents: "none",
      transition: "opacity 0.12s",
      "& button": {
        display: "grid",
        placeItems: "center",
        width: "25px",
        height: "25px",
        border: "none",
        borderRadius: "50%",
        cursor: "pointer",
        pointerEvents: "auto",
        color: "var(--md-sys-color-on-surface)",
        background: "color-mix(in srgb, var(--md-sys-color-surface) 88%, transparent)",
        boxShadow: "0 2px 6px rgba(0, 0, 0, 0.35)",
        backdropFilter: "blur(6px)",
        transition: "background 0.12s, color 0.12s",
        _hover: { color: "#fff", background: "#7C5CFF" },
        _disabled: { visibility: "hidden" },
      },
    },
    "&:hover .eye, &:focus-within .eye, &:hover .arrows, &:focus-within .arrows": { opacity: 1 },
    "&[data-hidden]": {
      opacity: 0.55,
      boxShadow: "inset 0 0 0 1px rgba(var(--tint), 0.2)",
      "& .art": { opacity: 0.45, filter: "grayscale(0.7)" },
      "& .eye": {
        opacity: 1,
        color: "var(--md-sys-color-on-surface)",
        background: "color-mix(in srgb, var(--md-sys-color-surface) 95%, transparent)",
      },
    },
    "@media (hover: none)": {
      "& .eye, & .arrows": { opacity: 1 },
    },
  },
});

const Section = styled("div", {
  base: {
    marginTop: "20px",
    "& > h3": {
      margin: "0 0 6px",
      fontSize: "16px",
      fontWeight: 700,
      letterSpacing: "-0.005em",
      color: "var(--md-sys-color-on-surface)",
    },
  },
});

const EarnList = styled("div", {
  base: { display: "flex", flexDirection: "column", margin: 0, padding: 0 },
});

const EarnItem = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "44px minmax(0, 1fr) auto",
    alignItems: "center",
    gap: "12px",
    paddingBlock: "12px",
    borderTop: "1px solid color-mix(in srgb, var(--md-sys-color-on-surface) 9%, transparent)",
    "& .art": {
      display: "grid",
      placeItems: "center",
      width: "44px",
      height: "44px",
      borderRadius: "12px",
      background: "color-mix(in srgb, var(--md-sys-color-surface-container-high) 88%, transparent)",
      boxShadow: "inset 0 0 0 1px rgba(255, 255, 255, 0.05)",
      "& img": { opacity: 0.6 },
    },
    "& .text": { display: "flex", flexDirection: "column", gap: "2px", minWidth: 0 },
    "& .text strong": { fontSize: "15px", fontWeight: 600, color: "var(--md-sys-color-on-surface)" },
    "& .text span": {
      fontSize: "13px",
      lineHeight: 1.4,
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "@media (max-width: 560px)": {
      gridTemplateColumns: "44px minmax(0, 1fr)",
      "& button": { gridColumn: "2", justifySelf: "start" },
    },
  },
});

const EarnButton = styled("button", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    height: "34px",
    padding: "0 13px",
    border: "none",
    borderRadius: "10px",
    cursor: "pointer",
    font: "inherit",
    fontSize: "13px",
    fontWeight: 700,
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container-highest)",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 10%, transparent)",
    transition: "background 0.14s, transform 0.14s, box-shadow 0.14s",
    _hover: {
      background: "color-mix(in srgb, #7C5CFF 22%, var(--md-sys-color-surface-container-highest))",
      boxShadow: "inset 0 0 0 1px rgba(124, 92, 255, 0.45)",
      transform: "translateY(-1px)",
    },
    _active: { transform: "scale(0.97)" },
  },
});
