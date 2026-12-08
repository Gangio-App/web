import { For, Show, createResource, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { useNavigate } from "@solidjs/router";
import { styled } from "styled-system/jsx";

import { GangCoin } from "@revolt/app/interface/GangCoin";
import { useClient } from "@revolt/client";
import {
  ShopItem,
  fetchShop,
  refreshFrames,
  setLocalFrame,
  shopEquip,
} from "@revolt/common/lib/gangio";
import { useModals } from "@revolt/modal";
import { useState } from "@revolt/state";
import { Avatar, Column } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

/**
 * Pick which avatar frame (bought in the Gang Shop) to wear
 */
export function AvatarFrameSettings() {
  const { t } = useLingui();
  const state = useState();
  const client = useClient();
  const navigate = useNavigate();
  const modals = useModals();
  const token = () => state.auth.getSession()?.token;

  const [shop, { mutate }] = createResource(() => fetchShop(token()));
  const [busy, setBusy] = createSignal<string | null>();
  const [error, setError] = createSignal<string>();

  const owned = () => shop()?.items.filter((i) => i.type === "frame" && shop()!.owned.includes(i.id)) ?? [];
  const locked = () => shop()?.items.filter((i) => i.type === "frame" && !shop()!.owned.includes(i.id)) ?? [];

  async function equip(item: ShopItem | null) {
    setBusy(item?.id ?? "none");
    setError(undefined);
    try {
      const next = await shopEquip(token(), item?.id ?? null);
      mutate(next);
      setLocalFrame(client().user!.id, item?.image ?? undefined);
      refreshFrames();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  function openShop() {
    modals.closeAll();
    navigate("/shop");
  }

  return (
    <Column>
      <TopRow>
        <Wallet>
          <GangCoin size={20} />
          <Show when={shop()} fallback="…">
            {shop()!.balance.toLocaleString()} GC
          </Show>
        </Wallet>
        <ShopLink onClick={openShop}>
          <Symbol size={18}>storefront</Symbol> <Trans>Get more frames</Trans> →
        </ShopLink>
      </TopRow>

      <Show when={shop()} fallback={<Muted><Trans>Loading…</Trans></Muted>}>
        <Row>
          <Tile
            data-active={!shop()!.equipped ? "" : undefined}
            onClick={() => equip(null)}
            title={t`No frame`}
          >
            <Avatar
              size={44}
              src={client().user?.animatedAvatarURL}
              fallback={client().user?.displayName}
            />
            <TileName><Trans>None</Trans></TileName>
          </Tile>
          <For each={owned()}>
            {(item) => (
              <Tile
                data-active={shop()!.equipped === item.id ? "" : undefined}
                data-busy={busy() === item.id ? "" : undefined}
                onClick={() => equip(item)}
                title={item.name}
              >
                <Avatar
                  size={44}
                  src={client().user?.animatedAvatarURL}
                  fallback={client().user?.displayName}
                  frame={item.image}
                />
                <TileName>{item.name}</TileName>
              </Tile>
            )}
          </For>
          <For each={locked()}>
            {(item) => (
              <Tile data-locked="" onClick={openShop} title={item.name}>
                <Avatar
                  size={44}
                  src={client().user?.animatedAvatarURL}
                  fallback={client().user?.displayName}
                  frame={item.image}
                />
                <TileName>
                  <GangCoin size={12} /> {item.price.toLocaleString()}
                </TileName>
              </Tile>
            )}
          </For>
        </Row>
        <Show when={error()}>
          <ErrorText>{error()}</ErrorText>
        </Show>
      </Show>
    </Column>
  );
}

const TopRow = styled("div", {
  base: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "var(--gap-md)" },
});

const ShopLink = styled("button", {
  base: {
    all: "unset",
    cursor: "pointer",
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    fontSize: "13px",
    fontWeight: 700,
    color: "#a78bfa",
    _hover: { textDecoration: "underline" },
  },
});

const Row = styled("div", {
  base: {
    display: "flex",
    gap: "10px",
    overflowX: "auto",
    padding: "6px 2px 10px",
    scrollbarColor: "var(--md-sys-color-primary) transparent",
  },
});

const Wallet = styled("div", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    padding: "4px 12px 4px 6px",
    borderRadius: "999px",
    fontWeight: 700,
    background: "var(--md-sys-color-surface-container-high)",
    color: "var(--md-sys-color-on-surface)",
  },
});

const Tile = styled("button", {
  base: {
    all: "unset",
    cursor: "pointer",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "8px",
    flexShrink: 0,
    width: "92px",
    padding: "14px 6px 10px",
    borderRadius: "14px",
    background: "var(--md-sys-color-surface-container)",
    border: "2px solid transparent",
    transition: "var(--transitions-fast) all",
    _hover: { background: "var(--md-sys-color-surface-container-high)" },
    "&[data-active]": { borderColor: "#a78bfa", background: "rgba(124, 92, 255, 0.16)" },
    "&[data-locked]": { opacity: 0.55, filter: "saturate(0.6)" },
    "&[data-locked]:hover": { opacity: 0.85 },
    "&[data-busy]": { opacity: 0.6, pointerEvents: "none" },
  },
});

const TileName = styled("span", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "4px",
    fontSize: "11.5px",
    fontWeight: 700,
    textAlign: "center",
    maxWidth: "100%",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    color: "var(--md-sys-color-on-surface)",
  },
});

const Muted = styled("div", { base: { color: "var(--md-sys-color-outline)", padding: "12px 0" } });

const ErrorText = styled("div", { base: { color: "var(--md-sys-color-error)", fontSize: "13px" } });
