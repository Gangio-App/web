import { For, Show, createResource, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { useNavigate } from "@solidjs/router";
import { styled } from "styled-system/jsx";

import { GangCoin } from "@revolt/app/interface/GangCoin";
import { ShopButton } from "@revolt/app/interface/ShopButton";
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
import { Avatar, Column, Text } from "@revolt/ui";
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

  const owned = () => shop()?.items.filter((i) => shop()!.owned.includes(i.id)) ?? [];
  const locked = () => shop()?.items.filter((i) => !shop()!.owned.includes(i.id)) ?? [];

  async function equip(item: ShopItem | null) {
    setBusy(item?.id ?? "none");
    setError(undefined);
    try {
      const next = await shopEquip(token(), item?.id ?? null);
      mutate(next);
      setLocalFrame(client().user!.id, item?.image);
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
      <Header>
        <Text class="title" size="large">
          <Trans>Avatar Frame</Trans>
        </Text>
        <Show when={shop()}>
          <Wallet>
            <GangCoin size={20} />
            {shop()!.balance.toLocaleString()} GC
          </Wallet>
        </Show>
      </Header>
      <Text class="label">
        <Trans>Frames go around your avatar everywhere: chat, DMs, member lists and your profile.</Trans>
      </Text>

      <Show when={shop()} fallback={<Muted><Trans>Loading…</Trans></Muted>}>
        <Grid>
          <Tile
            data-active={!shop()!.equipped ? "" : undefined}
            onClick={() => equip(null)}
            title={t`No frame`}
          >
            <Avatar
              size={56}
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
                  size={56}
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
                  size={56}
                  src={client().user?.animatedAvatarURL}
                  fallback={client().user?.displayName}
                  frame={item.image}
                />
                <TileName>
                  <GangCoin size={14} /> {item.price.toLocaleString()}
                </TileName>
              </Tile>
            )}
          </For>
        </Grid>
        <Show when={error()}>
          <ErrorText>{error()}</ErrorText>
        </Show>
        <div>
          <ShopButton kind="buy" onClick={openShop}>
            <Symbol size={18}>storefront</Symbol> <Trans>Open Gang Shop</Trans>
          </ShopButton>
        </div>
      </Show>
    </Column>
  );
}

const Header = styled("div", {
  base: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "var(--gap-md)" },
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

const Grid = styled("div", {
  base: { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(104px, 1fr))", gap: "var(--gap-md)" },
});

const Tile = styled("button", {
  base: {
    all: "unset",
    cursor: "pointer",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "10px",
    padding: "18px 8px 12px",
    borderRadius: "16px",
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
    fontSize: "12px",
    fontWeight: 700,
    textAlign: "center",
    color: "var(--md-sys-color-on-surface)",
  },
});

const Muted = styled("div", { base: { color: "var(--md-sys-color-outline)", padding: "12px 0" } });

const ErrorText = styled("div", { base: { color: "var(--md-sys-color-error)", fontSize: "13px" } });
