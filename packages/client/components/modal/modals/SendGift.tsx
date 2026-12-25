import { For, Show, createMemo, createResource, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { GangCoin } from "@revolt/app/interface/GangCoin";
import { SHOP_HERO } from "@revolt/app/interface/ShopArt";
import { RARITY_RGB, ShopItemPreview } from "@revolt/app/interface/ShopItemPreview";
import { type ShopItem, giftOptions, sendGift } from "@revolt/common/lib/gangio";
import { useState } from "@revolt/state";
import { Avatar, Dialog, DialogProps } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { Modals } from "../types";

const QUICK = [100, 500, 1000, 5000];

type Cat = "all" | "frame" | "nameplate" | "names" | "vibe" | "room_item" | "profile";

function matchesCat(i: ShopItem, cat: Cat) {
  if (cat === "all") return true;
  if (cat === "names")
    return i.type === "name_effect" || i.type === "name_font" || i.type === "name_color";
  if (cat === "profile")
    return i.type === "profile_frame" || i.type === "profile_effect";
  return i.type === cat;
}

/**
 * Send Gang Coins or any Gang Shop item to someone in a DM
 */
export function SendGiftModal(
  props: DialogProps & Modals & { type: "send_gift" },
) {
  const { t } = useLingui();
  const state = useState();
  const token = () => state.auth.getSession()?.token;

  const [options] = createResource(() =>
    giftOptions(token(), props.user.id).catch((e) => {
      setError((e as Error).message);
      return null;
    }),
  );
  const [tab, setTab] = createSignal<"coins" | "item">("coins");
  const [cat, setCat] = createSignal<Cat>("all");
  const [query, setQuery] = createSignal("");
  const [coins, setCoins] = createSignal(100);
  const [item, setItem] = createSignal<string>();
  const [error, setError] = createSignal<string>();
  const [sending, setSending] = createSignal(false);

  const giftable = createMemo(
    () => options()?.items.filter((i) => !options()!.recipient_owned.includes(i.id)) ?? [],
  );
  const filtered = createMemo(() => {
    const q = query().trim().toLowerCase();
    const c = cat();
    return giftable().filter(
      (i) => matchesCat(i, c) && (!q || i.name.toLowerCase().includes(q)),
    );
  });
  const cats = createMemo((): [Cat, string][] => {
    const all = giftable();
    const list: [Cat, string][] = [["all", t`Featured`]];
    if (all.some((i) => matchesCat(i, "frame"))) list.push(["frame", t`Frames`]);
    if (all.some((i) => matchesCat(i, "nameplate"))) list.push(["nameplate", t`Nameplates`]);
    if (all.some((i) => matchesCat(i, "names"))) list.push(["names", t`Name styles`]);
    if (all.some((i) => matchesCat(i, "vibe"))) list.push(["vibe", t`Typing Vibes`]);
    if (all.some((i) => matchesCat(i, "room_item"))) list.push(["room_item", t`Voice room`]);
    if (all.some((i) => matchesCat(i, "profile"))) list.push(["profile", t`Profile`]);
    return list;
  });

  const selectedItem = () => giftable().find((i) => i.id === item());
  const cost = () =>
    tab() === "coins" ? coins() : (selectedItem()?.price ?? 0);
  const valid = () =>
    !!options() &&
    cost() > 0 &&
    cost() <= options()!.balance &&
    (tab() === "item" ? !!item() : coins() >= options()!.min);

  async function send() {
    if (!valid() || sending()) return;
    setSending(true);
    setError();
    try {
      const { id } = await sendGift(
        token(),
        props.user.id,
        tab() === "coins" ? { coins: coins() } : { item: item()! },
      );
      await props.channel.sendMessage({ content: `gangio:gift/${id}` });
      props.onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSending(false);
    }
  }

  const title = () => {
    const name = props.user.displayName ?? props.user.username;
    return t`Send a gift to ${name}`;
  };
  const balanceText = () => {
    const amount = (options()?.balance ?? 0).toLocaleString();
    return t`You have ${amount}`;
  };
  const activeRc = () => {
    const sel = selectedItem();
    return sel ? (RARITY_RGB[sel.rarity] ?? RARITY_RGB.epic) : "124, 92, 255";
  };

  return (
    <Dialog show={props.show} onClose={props.onClose} padding={0} minWidth={560}>
      <Wrap style={{ "--rc": activeRc() }}>
        <Hero style={{ "background-image": `url('${SHOP_HERO}')` }}>
          <button class="close" type="button" aria-label={t`Close`} onClick={props.onClose}>
            <Symbol size={18}>close</Symbol>
          </button>
          <div class="who">
            <Avatar
              size={48}
              src={props.user.animatedAvatarURL}
              fallback={props.user.displayName}
            />
            <div class="meta">
              <span class="kicker">
                <Symbol size={13} fill>redeem</Symbol>
                <Trans>Send as a gift</Trans>
              </span>
              <h2>{title()}</h2>
            </div>
          </div>
          <Balance>
            <GangCoin size={16} /> {balanceText()}
          </Balance>
        </Hero>

        <Body>
          <Tabs>
            <Tab data-active={tab() === "coins" ? "" : undefined} onClick={() => setTab("coins")}>
              <GangCoin size={15} />
              <Trans>Gang Coins</Trans>
            </Tab>
            <Tab data-active={tab() === "item" ? "" : undefined} onClick={() => setTab("item")}>
              <Symbol size={16} fill>storefront</Symbol>
              <Trans>Shop items</Trans>
            </Tab>
          </Tabs>

          <Show when={tab() === "coins"}>
            <CoinBox>
              <GangCoin size={32} />
              <input
                type="number"
                min={options()?.min ?? 10}
                value={coins()}
                aria-label={t`Amount`}
                onInput={(e) => setCoins(Math.max(0, parseInt(e.currentTarget.value) || 0))}
              />
            </CoinBox>
            <Chips>
              <For each={QUICK}>
                {(n) => (
                  <Chip data-active={coins() === n ? "" : undefined} onClick={() => setCoins(n)}>
                    {n.toLocaleString()}
                  </Chip>
                )}
              </For>
            </Chips>
          </Show>

          <Show when={tab() === "item"}>
            <Show
              when={giftable().length}
              fallback={
                <Empty>
                  <Trans>They already own everything in the shop.</Trans>
                </Empty>
              }
            >
              <FilterBar>
                <SearchBox>
                  <Symbol size={16}>search</Symbol>
                  <input
                    type="text"
                    value={query()}
                    placeholder={t`Search`}
                    onInput={(e) => setQuery(e.currentTarget.value)}
                  />
                </SearchBox>
                <CatRow>
                  <For each={cats()}>
                    {([id, label]) => (
                      <CatPill
                        type="button"
                        data-active={cat() === id ? "" : undefined}
                        onClick={() => setCat(id)}
                      >
                        {label}
                      </CatPill>
                    )}
                  </For>
                </CatRow>
              </FilterBar>

              <Show
                when={filtered().length}
                fallback={
                  <Empty>
                    <Trans>Nothing matches that.</Trans>
                  </Empty>
                }
              >
                <Items>
                  <For each={filtered()}>
                    {(i) => {
                      const rc = RARITY_RGB[i.rarity] ?? RARITY_RGB.common;
                      return (
                        <ItemTile
                          type="button"
                          style={{ "--rc": rc }}
                          data-active={item() === i.id ? "" : undefined}
                          data-locked={i.price > (options()?.balance ?? 0) ? "" : undefined}
                          onClick={() => setItem(i.id)}
                        >
                          <div class="stage">
                            <ShopItemPreview
                              item={i}
                              user={{
                                animatedAvatarURL: props.user.animatedAvatarURL,
                                displayName: props.user.displayName,
                              }}
                              size="md"
                            />
                          </div>
                          <span class="name">{i.name}</span>
                          <span class="price">
                            <GangCoin size={13} /> {i.price.toLocaleString()}
                          </span>
                        </ItemTile>
                      );
                    }}
                  </For>
                </Items>
              </Show>
            </Show>
          </Show>

          <Show when={error()}>
            <ErrorText>{error()}</ErrorText>
          </Show>

          <Footer>
            <Note>
              <Trans>Coins leave your wallet now. If the gift isn't claimed in 14 days, you get them back.</Trans>
            </Note>
            <div class="actions">
              <GhostBtn type="button" onClick={props.onClose}>
                <Trans>Cancel</Trans>
              </GhostBtn>
              <SendBtn type="button" disabled={!valid() || sending()} onClick={send}>
                <Symbol size={16} fill>redeem</Symbol>
                <Trans>Send gift</Trans>
              </SendBtn>
            </div>
          </Footer>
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
    borderRadius: "20px",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container)",
  },
});

const Hero = styled("div", {
  base: {
    position: "relative",
    display: "flex",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: "12px",
    padding: "24px 22px 18px",
    backgroundSize: "cover",
    backgroundPosition: "center",
    overflow: "hidden",
    "&::before": {
      content: '""',
      position: "absolute",
      inset: 0,
      background:
        "linear-gradient(180deg, rgba(14,15,24,0.62) 0%, rgba(18,19,30,0.94) 100%)",
    },
    "& > *": { position: "relative", zIndex: 1 },
    "& .close": {
      position: "absolute",
      top: "12px",
      right: "12px",
      width: "30px",
      height: "30px",
      borderRadius: "50%",
      border: "none",
      display: "grid",
      placeItems: "center",
      cursor: "pointer",
      color: "rgba(255,255,255,0.75)",
      background: "rgba(0,0,0,0.35)",
      _hover: { color: "#fff", background: "rgba(0,0,0,0.55)" },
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
      fontSize: "19px",
      fontWeight: 900,
      letterSpacing: "-0.02em",
      color: "#fff",
      whiteSpace: "nowrap",
      overflow: "hidden",
      textOverflow: "ellipsis",
    },
  },
});

const Body = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "14px",
    padding: "16px 22px 20px",
  },
});

const Tabs = styled("div", {
  base: { display: "flex", alignItems: "center", gap: "8px" },
});

const Tab = styled("button", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "7px",
    padding: "8px 16px",
    borderRadius: "999px",
    border: "none",
    cursor: "pointer",
    fontWeight: 800,
    fontSize: "13px",
    color: "var(--md-sys-color-on-surface-variant)",
    background: "var(--md-sys-color-surface-container-high)",
    transition: "background 0.15s, color 0.15s",
    _hover: { color: "var(--md-sys-color-on-surface)" },
    "&[data-active]": {
      color: "#fff",
      background: "#7c5cff",
      boxShadow: "0 4px 14px rgba(124, 92, 255, 0.35)",
    },
  },
});

const Balance = styled("span", {
  base: {
    flexShrink: 0,
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    padding: "6px 12px",
    borderRadius: "999px",
    fontSize: "12.5px",
    fontWeight: 700,
    color: "#fff",
    background: "rgba(0, 0, 0, 0.42)",
    boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.12)",
  },
});

const CoinBox = styled("label", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    padding: "16px 18px",
    borderRadius: "16px",
    background: "var(--md-sys-color-surface-container-high)",
    boxShadow: "inset 0 0 0 1px rgba(124, 92, 255, 0.22)",
    "& input": {
      flex: 1,
      minWidth: 0,
      border: "none",
      outline: "none",
      background: "transparent",
      color: "inherit",
      fontSize: "30px",
      fontWeight: 800,
      letterSpacing: "-0.02em",
    },
  },
});

const Chips = styled("div", {
  base: { display: "flex", gap: "8px", flexWrap: "wrap" },
});

const Chip = styled("button", {
  base: {
    padding: "7px 15px",
    borderRadius: "999px",
    border: "none",
    cursor: "pointer",
    fontWeight: 700,
    fontSize: "13px",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container-high)",
    _hover: { filter: "brightness(1.15)" },
    "&[data-active]": { color: "#fff", background: "#7c5cff" },
  },
});

const FilterBar = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
  },
});

const SearchBox = styled("label", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    height: "36px",
    padding: "0 12px",
    borderRadius: "11px",
    color: "var(--md-sys-color-on-surface-variant)",
    background: "rgba(0, 0, 0, 0.24)",
    boxShadow: "inset 0 0 0 1px rgba(255, 255, 255, 0.08)",
    "& input": {
      flex: 1,
      minWidth: 0,
      border: "none",
      outline: "none",
      background: "transparent",
      color: "var(--md-sys-color-on-surface)",
      fontSize: "13px",
      fontWeight: 600,
    },
  },
});

const CatRow = styled("div", {
  base: {
    display: "flex",
    gap: "6px",
    overflowX: "auto",
    paddingBottom: "2px",
    scrollbarWidth: "none",
    "&::-webkit-scrollbar": { display: "none" },
  },
});

const CatPill = styled("button", {
  base: {
    flexShrink: 0,
    padding: "5px 11px",
    borderRadius: "999px",
    border: "none",
    cursor: "pointer",
    fontSize: "12px",
    fontWeight: 700,
    color: "var(--md-sys-color-on-surface-variant)",
    background: "var(--md-sys-color-surface-container-high)",
    _hover: { color: "var(--md-sys-color-on-surface)" },
    "&[data-active]": {
      color: "#fff",
      background: "rgba(124, 92, 255, 0.85)",
    },
  },
});

const Items = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(136px, 1fr))",
    gap: "10px",
    maxHeight: "320px",
    overflowY: "auto",
    paddingRight: "2px",
  },
});

const ItemTile = styled("button", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "6px",
    padding: "10px 10px 12px",
    borderRadius: "16px",
    border: "none",
    cursor: "pointer",
    color: "var(--md-sys-color-on-surface)",
    background:
      "radial-gradient(circle at 50% 0%, rgba(var(--rc), 0.14), transparent 66%), var(--md-sys-color-surface-container-high)",
    boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.06)",
    transition: "box-shadow 0.15s, transform 0.15s, background 0.15s",
    _hover: {
      transform: "translateY(-1px)",
      boxShadow: "inset 0 0 0 1.5px rgba(var(--rc), 0.45)",
    },
    "& .stage": {
      width: "100%",
      height: "74px",
      borderRadius: "12px",
      display: "grid",
      placeItems: "center",
      overflow: "hidden",
      background: "rgba(0, 0, 0, 0.22)",
    },
    "& .name": {
      width: "100%",
      fontSize: "13px",
      fontWeight: 800,
      textAlign: "center",
      whiteSpace: "nowrap",
      overflow: "hidden",
      textOverflow: "ellipsis",
    },
    "& .price": {
      display: "inline-flex",
      alignItems: "center",
      gap: "4px",
      fontSize: "12px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "&[data-active]": {
      boxShadow:
        "inset 0 0 0 2px rgb(var(--rc)), 0 6px 18px rgba(var(--rc), 0.24)",
      background:
        "radial-gradient(circle at 50% 0%, rgba(var(--rc), 0.26), transparent 70%), var(--md-sys-color-surface-container-high)",
    },
    "&[data-locked]": { opacity: 0.45 },
  },
});

const Empty = styled("div", {
  base: { padding: "28px", textAlign: "center", fontSize: "14px", color: "var(--md-sys-color-outline)" },
});

const ErrorText = styled("div", {
  base: { fontSize: "13px", fontWeight: 600, color: "var(--md-sys-color-error)" },
});

const Footer = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    paddingTop: "4px",
    borderTop: "1px solid rgba(255,255,255,0.07)",
    "& .actions": {
      display: "flex",
      justifyContent: "flex-end",
      gap: "8px",
    },
  },
});

const Note = styled("div", {
  base: { fontSize: "12px", color: "var(--md-sys-color-outline)" },
});

const GhostBtn = styled("button", {
  base: {
    height: "38px",
    padding: "0 16px",
    borderRadius: "999px",
    border: "none",
    cursor: "pointer",
    fontSize: "13.5px",
    fontWeight: 700,
    color: "var(--md-sys-color-on-surface-variant)",
    background: "transparent",
    _hover: { background: "rgba(255,255,255,0.08)", color: "var(--md-sys-color-on-surface)" },
  },
});

const SendBtn = styled("button", {
  base: {
    height: "38px",
    padding: "0 18px",
    borderRadius: "999px",
    border: "none",
    cursor: "pointer",
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    fontSize: "13.5px",
    fontWeight: 800,
    color: "#fff",
    background: "linear-gradient(135deg, #7c5cff 0%, #a855f7 100%)",
    boxShadow: "0 6px 16px rgba(124, 92, 255, 0.35)",
    transition: "filter 0.15s, transform 0.15s",
    _hover: { filter: "brightness(1.08)", transform: "translateY(-1px)" },
    _disabled: { opacity: 0.45, cursor: "default", transform: "none", boxShadow: "none" },
  },
});
