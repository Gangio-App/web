import {StreamProgress} from "@revolt/common/lib/StreamBadge";
import { GiftProgress, useProfileDetails } from "@revolt/common/lib/ProfileDetails";
import {streamSeconds,reportStream} from "@revolt/common/lib/streamTime";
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
import { Avatar } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

/** Order keys by the saved order; keys not saved yet keep their place at the end */
function orderKeys(keys: string[], order: string[]) {
  const rank = new Map(order.map((k, i) => [k, i]));
  return [...keys].sort((a, b) => (rank.get(a) ?? Number.MAX_SAFE_INTEGER) - (rank.get(b) ?? Number.MAX_SAFE_INTEGER));
}

/** Colour family of a badge, for the tile tint */
function tintOf(key: string) {
  if (key === "genesis") return "124, 92, 255";
  if (key === "booster") return "244, 127, 255";
  if (key === "gangio") return "167, 139, 250";
  return "124, 92, 255";
}

/**
 * Edit badges: a live profile preview, a tile grid to drag, hide and reorder
 * badges, and the badges you can still get (Genesis, server booster).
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
  const details = useProfileDetails(me);
  onMount(() => { void reportStream(me().id,token(),0); });

  const [hidden, setHidden] = createSignal<string[]>([]);
  const [order, setOrder] = createSignal<string[]>([]);
  const [ready, setReady] = createSignal(false);
  const [saving, setSaving] = createSignal(false);
  const [error, setError] = createSignal<string>();
  const [dragging, setDragging] = createSignal<string>();
  const [dragOrder, setDragOrder] = createSignal<string[]>();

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
      gifts: details()?.gifts,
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

  /** Tiles in the order shown: the drag preview while dragging, else the saved order */
  const shownItems = createMemo<BadgeInfo[]>(() => {
    const keys = dragOrder();
    if (!keys) return allItems();
    const byKey = new Map(allItems().map((b) => [b.key, b]));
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

  function startDrag(event: DragEvent, key: string) {
    if (saving()) {
      event.preventDefault();
      return;
    }
    event.dataTransfer?.setData("text/plain", key);
    if (event.dataTransfer) event.dataTransfer.effectAllowed = "move";
    setDragging(key);
    setDragOrder(allItems().map((b) => b.key));
  }

  function dragOver(event: DragEvent, key: string) {
    const active = dragging();
    if (!active || active === key) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
    const current = dragOrder();
    if (!current) return;
    const from = current.indexOf(active);
    const to = current.indexOf(key);
    if (from < 0 || to < 0 || from === to) return;
    const next = [...current];
    next.splice(from, 1);
    next.splice(to, 0, active);
    setDragOrder(next);
  }

  function endDrag() {
    const active = dragging();
    const next = dragOrder();
    setDragging(undefined);
    setDragOrder(undefined);
    if (!active || !next) return;
    const saved = allItems().map((b) => b.key);
    if (next.join("|") !== saved.join("|")) {
      void persist(hidden(), next);
    }
  }

  function viewBadges() {
    const items = visibleItems();
    if (!items.length) return;
    modals.openModal({
      type: "badges",
      owner: me().displayName ?? me().username,
      items,
      selected: items[0].key,
    });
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
    <Content>
      <Preview aria-label={t`Profile preview`}>
        <div class="banner" />
        <div class="who">
          <Avatar src={me().animatedAvatarURL} size={48} fallback={me().displayName ?? me().username} />
          <div class="names">
            <strong>{me().displayName ?? me().username}</strong>
            <span>{me().username}</span>
          </div>
        </div>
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
                <span class="badge" aria-label={item.name}>
                  {art(item, 22)}
                </span>
              )}
            </For>
          </Show>
        </div>
      </Preview>

      <div>
        <div class="label">
          <span>
            <Trans>Your badges</Trans>
          </span>
          <small>
            <Show
              when={saving()}
              fallback={
                <>
                  {t`${shownCount()} of ${allItems().length} shown`}
                </>
              }
            >
              <Trans>Saving…</Trans>
            </Show>
          </small>
        </div>

        <StreamProgress seconds={streamSeconds(me().id)} />
        <GiftProgress count={details()?.gifts ?? 0} />
        <Show
          when={allItems().length > 0}
          fallback={
            <Empty>
              <Symbol size={24}>military_tech</Symbol>
              <span>
                <Trans>You do not have any badges yet.</Trans>
              </span>
            </Empty>
          }
        >
          <Grid role="list" aria-label={t`Your badges`}>
            <For each={shownItems()}>
              {(item) => {
                const isHidden = () => hidden().includes(item.key);
                const pos = () => shownItems().findIndex((b) => b.key === item.key);
                return (
                  <Tile
                    role="listitem"
                    draggable={!saving()}
                    data-hidden={isHidden() ? "" : undefined}
                    data-dragging={dragging() === item.key ? "" : undefined}
                    style={{ "--tint": tintOf(item.key) }}
                    onDragStart={(event) => startDrag(event, item.key)}
                    onDragOver={(event) => dragOver(event, item.key)}
                    onDrop={(event) => {
                      event.preventDefault();
                      endDrag();
                    }}
                    onDragEnd={endDrag}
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
                      {art(item, 28)}
                    </span>

                    <button
                      type="button"
                      class="eye"
                      role="switch"
                      aria-checked={!isHidden()}
                      aria-label={isHidden() ? t`Show ${item.name} on profile` : t`Hide ${item.name} on profile`}
                      disabled={saving()}
                      onClick={() => toggle(item.key)}
                    >
                      <Symbol size={14} fill>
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
                        <Symbol size={14}>chevron_left</Symbol>
                      </button>
                      <button
                        type="button"
                        aria-label={t`Move ${item.name} later`}
                        disabled={pos() === allItems().length - 1 || saving()}
                        onClick={() => move(item.key, 1)}
                      >
                        <Symbol size={14}>chevron_right</Symbol>
                      </button>
                    </span>
                  </Tile>
                );
              }}
            </For>
          </Grid>

          <ViewButton type="button" disabled={visibleItems().length === 0} onClick={viewBadges}>
            <Symbol size={17}>visibility</Symbol>
            <Trans>View badges</Trans>
          </ViewButton>
        </Show>
      </div>

      <Show when={error()}>
        <ErrorText>{error()}</ErrorText>
      </Show>

      <Show when={!hasGenesis() || !hasBooster()}>
        <div class="earn">
          <h3>
            <Trans>Badges you can get</Trans>
          </h3>
          <EarnList>
            <Show when={!hasGenesis()}>
              <EarnItem>
                <span class="art">
                  <img src={genesisTierIcon(1)} width={32} height={32} alt="" />
                </span>
                <span class="text">
                  <strong>Genesis</strong>
                  <span>
                    <Trans>Support Gangio with Genesis and wear this badge. Its colour deepens the longer you stay.</Trans>
                  </span>
                </span>
                <EarnButton type="button" onClick={openGenesis}>
                  <Trans>Get Genesis</Trans>
                  <Symbol size={15}>arrow_forward</Symbol>
                </EarnButton>
              </EarnItem>
            </Show>
            <Show when={!hasBooster()}>
              <EarnItem>
                <span class="art">
                  <img src="/assets/web/boost.svg" width={32} height={32} alt="" />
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
        </div>
      </Show>
    </Content>
  );
}

const Tip = styled("span", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "1px",
    "& b": { fontWeight: 700, lineHeight: 1.3 },
    "& span": {
      fontSize: "0.92em",
      lineHeight: 1.3,
      color: "color-mix(in srgb, var(--md-sys-color-on-surface) 70%, transparent)",
    },
  },
});

const Content = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "14px",
    maxHeight: "min(60vh, 520px)",
    overflowY: "auto",
    paddingRight: "2px",
    "& .label": {
      display: "flex",
      alignItems: "baseline",
      justifyContent: "space-between",
      gap: "8px",
      margin: "0 2px 8px",
      fontSize: "11px",
      fontWeight: 800,
      letterSpacing: "0.06em",
      textTransform: "uppercase",
      color: "var(--md-sys-color-outline)",
      "& small": {
        fontSize: "12px",
        fontWeight: 600,
        letterSpacing: 0,
        textTransform: "none",
        color: "var(--md-sys-color-on-surface-variant)",
      },
    },
  },
});

const Preview = styled("div", {
  base: {
    position: "relative",
    overflow: "hidden",
    borderRadius: "16px",
    background: "var(--md-sys-color-surface-container-high)",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 7%, transparent)",
    "& .banner": {
      height: "46px",
      background:
        "radial-gradient(90% 160% at 12% 0%, rgba(124, 92, 255, 0.45), transparent 65%), linear-gradient(120deg, #2a2348, #1c1f36 55%, #24304a)",
    },
    "& .who": {
      display: "flex",
      alignItems: "flex-end",
      gap: "10px",
      marginTop: "-22px",
      padding: "0 14px",
      "& > div:first-child": {
        borderRadius: "50%",
        boxShadow: "0 0 0 4px var(--md-sys-color-surface-container-high)",
      },
    },
    "& .names": { display: "flex", flexDirection: "column", minWidth: 0, paddingBottom: "4px" },
    "& .names strong": {
      fontSize: "15px",
      fontWeight: 800,
      lineHeight: 1.25,
      color: "var(--md-sys-color-on-surface)",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
    "& .names span": { fontSize: "12px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .row": {
      display: "flex",
      flexWrap: "wrap",
      alignItems: "center",
      gap: "6px",
      minHeight: "30px",
      padding: "10px 14px 12px",
    },
    "& .badge": {
      display: "grid",
      placeItems: "center",
      width: "26px",
      height: "26px",
      borderRadius: "8px",
      background: "color-mix(in srgb, var(--md-sys-color-on-surface) 7%, transparent)",
      filter: "drop-shadow(0 2px 4px rgba(0, 0, 0, 0.3))",
    },
    "& .none": { fontSize: "12.5px", color: "var(--md-sys-color-on-surface-variant)" },
  },
});

const Empty = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "8px",
    padding: "24px 16px",
    borderRadius: "14px",
    fontSize: "13px",
    color: "var(--md-sys-color-on-surface-variant)",
    background: "var(--md-sys-color-surface-container)",
  },
});

const ErrorText = styled("div", {
  base: { fontSize: "13px", fontWeight: 600, color: "var(--md-sys-color-error)" },
});

const Grid = styled("ul", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(56px, 1fr))",
    gap: "8px",
    margin: 0,
    padding: 0,
    listStyle: "none",
  },
});

const Tile = styled("li", {
  base: {
    position: "relative",
    display: "grid",
    placeItems: "center",
    aspectRatio: "1",
    borderRadius: "14px",
    cursor: "grab",
    background:
      "radial-gradient(110% 90% at 50% 0%, rgba(var(--tint), 0.16), transparent 65%), var(--md-sys-color-surface-container-high)",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 6%, transparent)",
    transition: "background 0.15s, transform 0.15s, opacity 0.15s, box-shadow 0.15s",
    _hover: {
      background:
        "radial-gradient(110% 90% at 50% 0%, rgba(var(--tint), 0.24), transparent 65%), var(--md-sys-color-surface-container-highest)",
      boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 14%, transparent)",
    },
    _active: { cursor: "grabbing" },
    _focusWithin: { boxShadow: "inset 0 0 0 1.5px var(--md-sys-color-primary)" },
    "&[data-dragging]": { opacity: 0.4, transform: "scale(0.94)" },
    "& .art": {
      display: "grid",
      placeItems: "center",
      width: "30px",
      height: "30px",
      pointerEvents: "none",
      filter: "drop-shadow(0 4px 6px rgba(0, 0, 0, 0.32))",
      transition: "opacity 0.15s, transform 0.2s cubic-bezier(.34,1.56,.64,1)",
    },
    "&:hover .art": { transform: "scale(1.08)" },
    "&[data-hidden]": {
      "& .art": { opacity: 0.35 },
      "& .eye": { opacity: 1 },
    },

    "& .eye": {
      position: "absolute",
      top: "3px",
      right: "3px",
      display: "grid",
      placeItems: "center",
      width: "22px",
      height: "22px",
      border: "none",
      borderRadius: "50%",
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "var(--md-sys-color-surface-container-lowest)",
      boxShadow: "0 1px 4px rgba(0, 0, 0, 0.35)",
      opacity: 0,
      transition: "opacity 0.12s, color 0.12s",
      _hover: { color: "var(--md-sys-color-on-surface)" },
      _disabled: { cursor: "default" },
    },
    "& .arrows": {
      position: "absolute",
      insetInline: "3px",
      bottom: "3px",
      display: "flex",
      justifyContent: "space-between",
      opacity: 0,
      pointerEvents: "none",
      transition: "opacity 0.12s",
      "& button": {
        display: "grid",
        placeItems: "center",
        width: "22px",
        height: "22px",
        border: "none",
        borderRadius: "50%",
        cursor: "pointer",
        pointerEvents: "auto",
        color: "var(--md-sys-color-on-surface-variant)",
        background: "var(--md-sys-color-surface-container-lowest)",
        boxShadow: "0 1px 4px rgba(0, 0, 0, 0.35)",
        transition: "color 0.12s",
        _hover: { color: "var(--md-sys-color-on-surface)" },
        _disabled: { visibility: "hidden" },
      },
    },
    "&:hover .eye, &:focus-within .eye, &:hover .arrows, &:focus-within .arrows": { opacity: 1 },
    "@media (hover: none)": {
      "& .eye, & .arrows": { opacity: 1 },
    },
  },
});

const ViewButton = styled("button", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "7px",
    width: "100%",
    height: "38px",
    marginTop: "10px",
    border: "none",
    borderRadius: "12px",
    cursor: "pointer",
    font: "inherit",
    fontSize: "13.5px",
    fontWeight: 700,
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container-highest)",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
    transition: "background 0.14s, transform 0.14s, box-shadow 0.14s",
    _hover: {
      background: "color-mix(in srgb, #7C5CFF 16%, var(--md-sys-color-surface-container-highest))",
      boxShadow: "inset 0 0 0 1px rgba(124, 92, 255, 0.4)",
    },
    _active: { transform: "scale(0.98)" },
    _disabled: { opacity: 0.45, cursor: "default" },
  },
});

const EarnList = styled("div", {
  base: { display: "flex", flexDirection: "column", margin: 0, padding: 0 },
});

const EarnItem = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "40px minmax(0, 1fr) auto",
    alignItems: "center",
    gap: "10px",
    paddingBlock: "10px",
    borderTop: "1px solid color-mix(in srgb, var(--md-sys-color-on-surface) 9%, transparent)",
    "& .art": {
      display: "grid",
      placeItems: "center",
      width: "40px",
      height: "40px",
      borderRadius: "12px",
      background: "color-mix(in srgb, var(--md-sys-color-surface-container-high) 88%, transparent)",
      boxShadow: "inset 0 0 0 1px rgba(255, 255, 255, 0.05)",
      "& img": { opacity: 0.6 },
    },
    "& .text": { display: "flex", flexDirection: "column", gap: "2px", minWidth: 0 },
    "& .text strong": { fontSize: "14px", fontWeight: 700, color: "var(--md-sys-color-on-surface)" },
    "& .text span": {
      fontSize: "12.5px",
      lineHeight: 1.4,
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "@media (max-width: 440px)": {
      gridTemplateColumns: "40px minmax(0, 1fr)",
      "& button": { gridColumn: "2", justifySelf: "start" },
    },
  },
});

const EarnButton = styled("button", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "5px",
    height: "32px",
    padding: "0 11px",
    border: "none",
    borderRadius: "10px",
    cursor: "pointer",
    font: "inherit",
    fontSize: "12.5px",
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
