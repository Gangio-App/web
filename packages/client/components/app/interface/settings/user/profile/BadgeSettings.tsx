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
      <Lead>
        <Trans>Drag nothing — use the arrows to change the order. Hide the badges you do not want others to see.</Trans>
      </Lead>

      <Show when={allItems().length > 0} fallback={<Muted><Trans>You do not have any badges yet.</Trans></Muted>}>
        <Grid>
          <For each={allItems()}>
            {(item) => {
              const isHidden = () => hidden().includes(item.key);
              const index = () => allItems().findIndex((b) => b.key === item.key);
              return (
                <Tile data-hidden={isHidden() ? "" : undefined}>
                  <span class="art">{art(item, 30)}</span>
                  <span class="name">{item.name}</span>
                  <span class="actions">
                    <IconButton
                      type="button"
                      aria-label={t`Move ${item.name} earlier`}
                      disabled={index() === 0 || saving()}
                      onClick={() => move(item.key, -1)}
                    >
                      <Symbol size={16}>chevron_left</Symbol>
                    </IconButton>
                    <IconButton
                      type="button"
                      aria-label={isHidden() ? t`Show ${item.name} on profile` : t`Hide ${item.name} on profile`}
                      data-shown={isHidden() ? undefined : ""}
                      disabled={saving()}
                      onClick={() => toggle(item.key)}
                    >
                      <Symbol size={16} fill>
                        {isHidden() ? "visibility_off" : "visibility"}
                      </Symbol>
                    </IconButton>
                    <IconButton
                      type="button"
                      aria-label={t`Move ${item.name} later`}
                      disabled={index() === allItems().length - 1 || saving()}
                      onClick={() => move(item.key, 1)}
                    >
                      <Symbol size={16}>chevron_right</Symbol>
                    </IconButton>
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
          <Title>
            <Trans>Badges you can get</Trans>
          </Title>
          <EarnList>
            <Show when={!hasGenesis()}>
              <EarnItem>
                <img src={genesisTierIcon(1)} width={34} height={34} alt="" />
                <span class="text">
                  <strong>Genesis</strong>
                  <span>
                    <Trans>Support Gangio with Genesis and wear this badge. Its colour deepens the longer you stay.</Trans>
                  </span>
                </span>
                <EarnButton type="button" onClick={openGenesis}>
                  <Trans>Get Genesis</Trans>
                </EarnButton>
              </EarnItem>
            </Show>
            <Show when={!hasBooster()}>
              <EarnItem>
                <img src="/assets/web/boosted.webp" width={34} height={34} alt="" />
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

const Lead = styled("p", {
  base: { margin: "0 0 12px", fontSize: "13px", color: "var(--md-sys-color-on-surface-variant)" },
});

const Muted = styled("div", { base: { color: "var(--md-sys-color-outline)", padding: "12px 0" } });

const ErrorText = styled("div", {
  base: { fontSize: "13px", fontWeight: 600, color: "var(--md-sys-color-error)", marginTop: "8px" },
});

const Grid = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "6px" },
});

const Tile = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    padding: "6px 8px",
    borderRadius: "12px",
    background: "var(--md-sys-color-surface-container)",
    transition: "background 0.15s, opacity 0.15s",
    "& .art": { display: "flex", flexShrink: 0, filter: "drop-shadow(0 3px 6px rgba(0,0,0,0.35))" },
    "& .name": {
      flex: 1,
      minWidth: 0,
      fontSize: "14px",
      fontWeight: 700,
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
    "& .actions": { display: "flex", alignItems: "center", gap: "2px" },
    "&[data-hidden]": { opacity: 0.5 },
  },
});

const IconButton = styled("button", {
  base: {
    display: "grid",
    placeItems: "center",
    width: "30px",
    height: "30px",
    border: "none",
    borderRadius: "8px",
    cursor: "pointer",
    color: "var(--md-sys-color-on-surface-variant)",
    background: "transparent",
    transition: "background 0.12s, color 0.12s",
    _hover: { color: "var(--md-sys-color-on-surface)", background: "var(--md-sys-color-surface-container-high)" },
    _disabled: { opacity: 0.35, cursor: "default" },
    "&[data-shown]": { color: "var(--md-sys-color-primary)" },
  },
});

const Section = styled("div", {
  base: { marginTop: "20px", paddingTop: "16px", borderTop: "1px solid color-mix(in srgb, var(--md-sys-color-on-surface) 10%, transparent)" },
});

const Title = styled("h3", {
  base: {
    margin: "0 0 10px",
    fontSize: "12px",
    fontWeight: 800,
    letterSpacing: "0.06em",
    textTransform: "uppercase",
    color: "var(--md-sys-color-on-surface-variant)",
  },
});

const EarnList = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "8px" },
});

const EarnItem = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    padding: "10px 12px",
    borderRadius: "14px",
    background: "var(--md-sys-color-surface-container)",
    "& img": { flexShrink: 0 },
    "& .text": { flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "2px" },
    "& .text strong": { fontSize: "14px", fontWeight: 800 },
    "& .text span": { fontSize: "12.5px", lineHeight: 1.4, color: "var(--md-sys-color-on-surface-variant)" },
  },
});

const EarnButton = styled("button", {
  base: {
    flexShrink: 0,
    height: "32px",
    padding: "0 12px",
    border: "none",
    borderRadius: "10px",
    cursor: "pointer",
    font: "inherit",
    fontSize: "12.5px",
    fontWeight: 800,
    color: "var(--md-sys-color-on-primary)",
    background: "var(--md-sys-color-primary)",
    transition: "filter 0.12s",
    _hover: { filter: "brightness(1.1)" },
  },
});
