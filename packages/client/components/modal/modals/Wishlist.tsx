import { For, Show, createResource, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { GangCoin } from "@revolt/app/interface/GangCoin";
import { RARITY_RGB, ShopItemPreview } from "@revolt/app/interface/ShopItemPreview";
import { useClient } from "@revolt/client";
import {
  type ShopItem,
  fetchShop,
  fetchWishlist,
  toggleWishlistItem,
} from "@revolt/common/lib/gangio";
import { useNavigate } from "@revolt/routing";
import { useState } from "@revolt/state";
import { Avatar, Dialog, DialogProps } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { useModals } from "..";
import type { Modals } from "../types";

/**
 * Full Wishlist modal opened from a user's full profile modal.
 * Clicking an item opens its Shop buy modal; Gift pre-selects the profile user.
 */
export function WishlistModal(
  props: DialogProps & Modals & { type: "wishlist" },
) {
  const { t } = useLingui();
  const state = useState();
  const client = useClient();
  const navigate = useNavigate();
  const { openModal } = useModals();
  const token = () => state.auth.getSession()?.token;
  const isMe = () => props.user.id === client().user?.id;

  const [data, { refetch, mutate }] = createResource(
    () => props.user.id,
    (id) => fetchWishlist(token(), id).catch(() => null),
  );
  const [busy, setBusy] = createSignal<string>();

  async function removeItem(itemId: string) {
    setBusy(itemId);
    try {
      await toggleWishlistItem(token(), itemId);
      mutate((prev) =>
        prev
          ? {
              ...prev,
              ids: prev.ids.filter((id) => id !== itemId),
              items: prev.items.filter((i) => i.id !== itemId),
            }
          : prev,
      );
    } finally {
      setBusy(undefined);
    }
  }

  function giftItem(item: ShopItem) {
    openModal({
      type: "shop_gift",
      item,
      balance: data()?.balance ?? 0,
      recipient: isMe() ? undefined : props.user,
      onSent: () => void refetch(),
    });
  }

  async function openShopItem(item: ShopItem) {
    try {
      const profile = await fetchShop(token());
      openModal({
        type: "shop_item",
        recipient: props.user.id === client().user?.id ? undefined : props.user,
        item,
        profile,
        onBought: () => void refetch(),
        onGifted: () => void refetch(),
      });
    } catch {
      // ignore
    }
  }

  const displayName = () => props.user.displayName || props.user.username;

  return (
    <Dialog show={props.show} onClose={props.onClose} padding={0} minWidth={540}>
      <Wrap>
        <Hero>
          <button
            type="button"
            class="close"
            aria-label={t`Close`}
            onClick={props.onClose}
          >
            <Symbol size={18}>close</Symbol>
          </button>
          <div class="who">
            <Avatar
              size={52}
              src={props.user.animatedAvatarURL}
              fallback={displayName()}
            />
            <div class="meta">
              <span class="kicker">
                <Symbol size={13} fill>favorite</Symbol>
                <span>Wishlist</span>
              </span>
              <h2>{displayName()}</h2>
            </div>
          </div>
          <Show when={data()?.items.length}>
            <span class="count">{data()!.items.length}</span>
          </Show>
        </Hero>

        <Body>
          <Show
            when={!data.loading}
            fallback={
              <Empty>
                <Symbol size={28}>favorite</Symbol>
              </Empty>
            }
          >
            <Show
              when={data()?.items.length}
              fallback={
                <Empty>
                  <Symbol size={34}>favorite</Symbol>
                  <Show when={isMe()}>
                    <button
                      type="button"
                      class="shop-btn"
                      onClick={() => {
                        props.onClose();
                        navigate("/shop");
                      }}
                    >
                      <Trans>Gang Shop</Trans>
                    </button>
                  </Show>
                </Empty>
              }
            >
              <Grid>
                <For each={data()!.items}>
                  {(item) => {
                    const rc = RARITY_RGB[item.rarity] ?? RARITY_RGB.common;
                    const owned = () => !!data()?.owned.includes(item.id);
                    return (
                      <Tile style={{ "--rc": rc }}>
                        <button
                          type="button"
                          class="open-item"
                          onClick={() => void openShopItem(item)}
                        >
                          <div class="stage">
                            <ShopItemPreview
                              item={item}
                              user={{
                                animatedAvatarURL: props.user.animatedAvatarURL,
                                displayName: displayName(),
                              }}
                              size="md"
                            />
                          </div>
                          <div class="info">
                            <span class="name">{item.name}</span>
                            <span class="price">
                              <GangCoin size={13} />
                              {item.price.toLocaleString()}
                            </span>
                          </div>
                        </button>
                        <div class="actions">
                          <Show
                            when={isMe()}
                            fallback={
                              <Show
                                when={!owned()}
                                fallback={
                                  <span class="owned">
                                    <Trans>Owned</Trans>
                                  </span>
                                }
                              >
                                <button
                                  type="button"
                                  class="gift-btn"
                                  onClick={() => giftItem(item)}
                                >
                                  <Symbol size={16} fill>redeem</Symbol>
                                  <Trans>Gift</Trans>
                                </button>
                              </Show>
                            }
                          >
                            <button
                              type="button"
                              class="rm-btn"
                              disabled={busy() === item.id}
                              aria-label={t`Remove`}
                              onClick={() => removeItem(item.id)}
                            >
                              <Symbol size={17}>delete</Symbol>
                            </button>
                          </Show>
                        </div>
                      </Tile>
                    );
                  }}
                </For>
              </Grid>
            </Show>
          </Show>
        </Body>
      </Wrap>
    </Dialog>
  );
}

const Wrap = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
    borderRadius: "18px",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container-low)",
  },
});

const Hero = styled("div", {
  base: {
    position: "relative",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "12px",
    padding: "20px 22px 18px",
    background:
      "url('/assets/web/shop/chest.webp') right 10% top 44% / auto 138% no-repeat, url('/assets/web/shop/stars.svg') center / cover no-repeat, linear-gradient(110deg, #2a1670 15%, #6b48e8 100%)",
    "&::before": {
      content: '""',
      position: "absolute",
      inset: 0,
      background:
        "linear-gradient(90deg, rgba(20, 12, 52, 0.82) 0%, rgba(42, 22, 112, 0.38) 55%, rgba(20, 12, 52, 0.65) 100%)",
    },
    "& > *": { position: "relative", zIndex: 1 },
    "& .close": {
      position: "absolute",
      top: "12px",
      right: "12px",
      width: "30px",
      height: "30px",
      borderRadius: "10px",
      border: "none",
      display: "grid",
      placeItems: "center",
      cursor: "pointer",
      color: "rgba(255,255,255,0.78)",
      background: "rgba(0,0,0,0.34)",
      _hover: { color: "#fff", background: "rgba(0,0,0,0.52)" },
    },
    "& .who": {
      display: "flex",
      alignItems: "center",
      gap: "12px",
      minWidth: 0,
    },
    "& .meta": {
      display: "flex",
      flexDirection: "column",
      gap: "2px",
      minWidth: 0,
    },
    "& .kicker": {
      display: "inline-flex",
      alignItems: "center",
      gap: "5px",
      fontSize: "11px",
      fontWeight: 800,
      letterSpacing: "0.06em",
      textTransform: "uppercase",
      color: "#c4b5fd",
    },
    "& h2": {
      margin: 0,
      fontSize: "20px",
      fontWeight: 900,
      letterSpacing: "-0.02em",
      color: "#fff",
      whiteSpace: "nowrap",
      overflow: "hidden",
      textOverflow: "ellipsis",
    },
    "& .count": {
      marginRight: "34px",
      minWidth: "26px",
      height: "26px",
      padding: "0 8px",
      borderRadius: "8px",
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      fontSize: "12.5px",
      fontWeight: 800,
      color: "#fff",
      background: "rgba(0, 0, 0, 0.36)",
      boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.16)",
    },
  },
});

const Body = styled("div", {
  base: {
    padding: "16px 20px 20px",
    maxHeight: "66vh",
    overflowY: "auto",
  },
});

const Grid = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
    gap: "10px",
    "@media (max-width: 520px)": {
      gridTemplateColumns: "1fr",
    },
  },
});

const Tile = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    padding: "8px 10px 8px 8px",
    borderRadius: "14px",
    background:
      "radial-gradient(circle at 0% 50%, rgba(var(--rc), 0.14), transparent 60%), var(--md-sys-color-surface-container-high)",
    boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.06)",
    "& .open-item": {
      flex: 1,
      minWidth: 0,
      display: "flex",
      alignItems: "center",
      gap: "10px",
      padding: 0,
      border: "none",
      background: "transparent",
      color: "inherit",
      textAlign: "left",
      cursor: "pointer",
      borderRadius: "10px",
      transition: "opacity 0.14s",
      _hover: { opacity: 0.88 },
    },
    "& .stage": {
      flexShrink: 0,
      width: "62px",
      height: "62px",
      borderRadius: "10px",
      display: "grid",
      placeItems: "center",
      overflow: "hidden",
      background: "rgba(0, 0, 0, 0.25)",
    },
    "& .info": {
      flex: 1,
      minWidth: 0,
      display: "flex",
      flexDirection: "column",
      gap: "3px",
    },
    "& .name": {
      fontSize: "14px",
      fontWeight: 800,
      whiteSpace: "nowrap",
      overflow: "hidden",
      textOverflow: "ellipsis",
    },
    "& .price": {
      display: "inline-flex",
      alignItems: "center",
      gap: "4px",
      fontSize: "12.5px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& .actions": {
      flexShrink: 0,
      display: "flex",
      alignItems: "center",
    },
    "& .gift-btn": {
      height: "34px",
      padding: "0 12px",
      borderRadius: "10px",
      border: "none",
      cursor: "pointer",
      display: "inline-flex",
      alignItems: "center",
      gap: "5px",
      fontSize: "12.5px",
      fontWeight: 800,
      color: "var(--md-sys-color-on-primary)",
      background: "var(--md-sys-color-primary)",
      transition: "filter 0.14s, transform 0.14s",
      _hover: { transform: "translateY(-1px)", filter: "brightness(1.08)" },
    },
    "& .owned": {
      padding: "5px 10px",
      borderRadius: "8px",
      fontSize: "11.5px",
      fontWeight: 700,
      color: "var(--md-sys-color-outline)",
      background: "rgba(255,255,255,0.06)",
    },
    "& .rm-btn": {
      width: "34px",
      height: "34px",
      borderRadius: "10px",
      border: "none",
      display: "grid",
      placeItems: "center",
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "rgba(255, 255, 255, 0.06)",
      transition: "background 0.14s, color 0.14s",
      _hover: {
        color: "var(--md-sys-color-error)",
        background: "color-mix(in srgb, var(--md-sys-color-error) 16%, transparent)",
      },
      _disabled: { opacity: 0.5, cursor: "default" },
    },
  },
});

const Empty = styled("div", {
  base: {
    padding: "36px 20px",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "12px",
    color: "var(--md-sys-color-outline)",
    "& .shop-btn": {
      height: "36px",
      padding: "0 16px",
      borderRadius: "10px",
      border: "none",
      cursor: "pointer",
      fontSize: "13px",
      fontWeight: 800,
      color: "var(--md-sys-color-on-primary)",
      background: "var(--md-sys-color-primary)",
    },
  },
});
