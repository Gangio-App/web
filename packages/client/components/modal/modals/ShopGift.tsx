import { For, Match, Show, Switch, createMemo, createResource, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import type { User } from "stoat.js";
import { styled } from "styled-system/jsx";

import { GangCoin } from "@revolt/app/interface/GangCoin";
import { Nameplate } from "@revolt/app/interface/Nameplate";
import { ProfileFrameOverlay } from "@revolt/app/interface/ProfileFrame";
import { RoomItemArt } from "../../../src/interface/ShopRoomItems";
import { SHOP_HERO } from "@revolt/app/interface/ShopArt";
import { useClient } from "@revolt/client";
import { giftOptions, profileFrameOf, sendGift } from "@revolt/common/lib/gangio";
import { useNavigate } from "@revolt/routing";
import { useState } from "@revolt/state";
import { Avatar, Dialog, DialogProps, StyledName } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { Modals } from "../types";
import { VibeEmojis } from "@revolt/app/interface/vibes/VibeEmojis";

const RARITY: Record<string, string> = {
  common: "148, 163, 184",
  rare: "34, 211, 238",
  epic: "167, 139, 250",
  legendary: "251, 191, 36",
  mythic: "255, 104, 210",
};

/**
 * Gift a shop item to a friend, straight from the Gang Shop
 */
export function ShopGiftModal(props: DialogProps & Modals & { type: "shop_gift" }) {
  const { t } = useLingui();
  const state = useState();
  const client = useClient();
  const navigate = useNavigate();
  const token = () => state.auth.getSession()?.token;

  const [query, setQuery] = createSignal("");
  const [to, setTo] = createSignal<User | undefined>(props.recipient);
  const [sending, setSending] = createSignal(false);
  const [error, setError] = createSignal<string>();
  const [sentChannel, setSentChannel] = createSignal<string>();

  const friends = createMemo(() =>
    client()
      .users.toList()
      .filter((u) => u.relationship === "Friend" && !u.bot)
      .sort((a, b) => Number(b.online) - Number(a.online) || a.displayName.localeCompare(b.displayName)),
  );
  const shown = () => {
    const q = query().trim().toLowerCase();
    return q
      ? friends().filter((u) => u.displayName.toLowerCase().includes(q) || u.username.toLowerCase().includes(q))
      : friends();
  };

  // does the picked friend already own it?
  const [options] = createResource(
    () => to()?.id,
    (id) => giftOptions(token(), id).catch(() => null),
  );
  const alreadyOwns = () =>
    !!to() &&
    (props.bundle
      ? props.bundle.items.every((id) => options()?.recipient_owned.includes(id))
      : !!options()?.recipient_owned.includes(props.item.id));
  /** a bundle costs only the pieces they still need */
  const price = () => {
    const b = props.bundle;
    const o = options();
    if (!b || !o || !to()) return props.item.price;
    const val = (id: string) => o.items.find((i) => i.id === id)?.price ?? 0;
    const full = b.items.reduce((n, id) => n + val(id), 0) || 1;
    const part = b.items.filter((id) => !o.recipient_owned.includes(id)).reduce((n, id) => n + val(id), 0);
    return Math.max(1, Math.round((b.price * part) / full));
  };
  const balance = () => options()?.balance ?? props.balance;
  const short = () => Math.max(0, price() - balance());
  const needsCoins = () => !!to() && !options.loading && !alreadyOwns() && short() > 0 && !sending();
  const canSend = () => !!to() && !options.loading && !alreadyOwns() && short() === 0 && !sending();

  async function send() {
    const user = to();
    if (!user) return;
    setSending(true);
    setError();
    try {
      const dm = await user.openDM();
      const { id } = await sendGift(token(), user.id, props.bundle ? { bundle: props.bundle.id } : { item: props.item.id });
      await dm.sendMessage({ content: `gangio:gift/${id}` });
      setSentChannel(dm.id);
      props.onSent?.();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSending(false);
    }
  }

  const previewUser = () => to() ?? client().user;
  const sendLabel = () => {
    const name = to()?.displayName;
    return name ? t`Send to ${name}` : t`Pick a friend`;
  };
  const shortText = () => {
    const n = short().toLocaleString();
    return t`You need ${n} more coins`;
  };
  const sentText = () => {
    const name = to()?.displayName ?? "";
    return t`${name} will see it in your DMs. If it isn't claimed in 14 days, you get your coins back.`;
  };

  return (
    <Dialog show={props.show} onClose={props.onClose} padding={0} minWidth={440}>
      <Wrap style={{ "--rc": RARITY[props.item.rarity] ?? RARITY.common }}>
        <Hero style={{ "background-image": `url('${SHOP_HERO}')` }}>
          <button class="close" aria-label={t`Close`} onClick={props.onClose}>
            <Symbol size={18}>close</Symbol>
          </button>
          <div class="art" data-sent={sentChannel() ? "" : undefined}>
            <Show
              when={props.item.type !== "vibe"}
              fallback={
                <VibeEmojis
                  vibe={{ emojis: props.item.preset?.emojis ?? [], animation: props.item.style ?? "none", text: "" }}
                  size={34}
                  style={{ gap: "10px" }}
                />
              }
            >
            <Switch
              fallback={
                <span class="nameprev">
                  <StyledName
                    style={
                      props.item.type === "name_effect"
                        ? { effect: props.item.style as never }
                        : props.item.type === "name_font"
                          ? { font: props.item.style as never }
                          : { color: "#34d399" }
                    }
                  >
                    {previewUser()?.displayName ?? "gangio"}
                  </StyledName>
                </span>
              }
            >
              <Match when={props.item.type === "frame"}>
                <Avatar
                  size={88}
                  src={previewUser()?.animatedAvatarURL}
                  fallback={previewUser()?.displayName}
                  frame={props.item.image ?? undefined}
                />
              </Match>
              <Match when={props.item.type === "nameplate"}>
                <span class="platerow">
                  <Nameplate src={props.item.image ?? undefined} playing />
                  <Avatar size={34} src={previewUser()?.animatedAvatarURL} fallback={previewUser()?.displayName} />
                  <span>{previewUser()?.displayName ?? "gangio"}</span>
                </span>
              </Match>
              <Match when={props.item.type === "room_item"}>
                <RoomItemArt item={props.item} size={104} />
              </Match>
              <Match when={props.item.type === "profile_frame"}>
                <span class="pfbox">
                  <ProfileFrameOverlay frame={profileFrameOf(props.item)} inset="6px" scale={0.4} noCrest />
                  <Avatar size={44} src={previewUser()?.animatedAvatarURL} fallback={previewUser()?.displayName} />
                </span>
              </Match>
            </Switch>
            </Show>
            <span class="ribbon">
              <Symbol size={16} fill>redeem</Symbol>
            </span>
          </div>
        </Hero>

        <Body>
          <div class="item">
            <span class="kicker">
              <Trans>Send as a gift</Trans>
            </span>
            <h2>{props.item.name}</h2>
            <span class="price">
              <GangCoin size={16} /> {price().toLocaleString()}
            </span>
          </div>

          <Switch>
            <Match when={sentChannel()}>
              <Done>
                <span class="check">
                  <Symbol size={26} fill>check</Symbol>
                </span>
                <strong>
                  <Trans>Gift sent!</Trans>
                </strong>
                <span>{sentText()}</span>
                <div class="row">
                  <button class="ghost" onClick={props.onClose}>
                    <Trans>Done</Trans>
                  </button>
                  <button
                    class="go"
                    onClick={() => {
                      navigate(`/channel/${sentChannel()}`);
                      props.onClose();
                    }}
                  >
                    <Trans>Open DM</Trans>
                  </button>
                </div>
              </Done>
            </Match>
            <Match when={!sentChannel()}>
              <Search>
                <Symbol size={18}>search</Symbol>
                <input
                  placeholder={t`Search friends`}
                  value={query()}
                  onInput={(e) => setQuery(e.currentTarget.value)}
                />
              </Search>

              <Friends>
                <Show
                  when={shown().length}
                  fallback={
                    <div class="empty">
                      <Show when={friends().length} fallback={<Trans>Add some friends to send them gifts.</Trans>}>
                        <Trans>No friends match that.</Trans>
                      </Show>
                    </div>
                  }
                >
                  <For each={shown()}>
                    {(u) => (
                      <button
                        class="friend"
                        data-active={to()?.id === u.id ? "" : undefined}
                        onClick={() => {
                          setTo(u);
                          setError();
                        }}
                      >
                        <Avatar size={32} src={u.animatedAvatarURL} fallback={u.displayName} />
                        <span class="who">
                          <span class="n">{u.displayName}</span>
                          <span class="u">@{u.username}</span>
                        </span>
                        <Show when={to()?.id === u.id && alreadyOwns()}>
                          <span class="tag">
                            <Trans>Owns it</Trans>
                          </span>
                        </Show>
                        <span class="radio" />
                      </button>
                    )}
                  </For>
                </Show>
              </Friends>

              <Show when={error()}>
                <div class="error">{error()}</div>
              </Show>

              <Footer>
                <span class="bal">
                  <GangCoin size={14} />
                  <Show when={short() > 0} fallback={balance().toLocaleString()}>
                    <span class="warn">{shortText()}</span>
                  </Show>
                </span>
                <button class="send" disabled={!canSend() && !needsCoins()} onClick={() => { if (!needsCoins()) return send(); props.onClose(); navigate("/gang-coins/buy"); }}>
                  <Symbol size={18} fill>redeem</Symbol>
                  {needsCoins() ? t`Buy Gang Coins` : sending() ? t`Sending…` : sendLabel()}
                </button>
              </Footer>
            </Match>
          </Switch>
        </Body>
      </Wrap>
    </Dialog>
  );
}

const Wrap = styled("div", {
  base: {
    width: "min(460px, 92vw)",
    overflow: "hidden",
    borderRadius: "28px",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container-low)",
  },
});

const Hero = styled("div", {
  base: {
    position: "relative",
    "& .platerow": {
      position: "relative",
      display: "flex",
      alignItems: "center",
      gap: "10px",
      width: "260px",
      height: "52px",
      padding: "0 14px",
      overflow: "hidden",
      isolation: "isolate",
      borderRadius: "12px",
      fontSize: "16px",
      fontWeight: 700,
      color: "#fff",
      background: "var(--md-sys-color-surface-container)",
      "& > *:not(:first-child)": { position: "relative", zIndex: 1 },
    },
    "& .pfbox": {
      position: "relative",
      display: "grid",
      placeItems: "center",
      width: "150px",
      height: "110px",
      borderRadius: "16px",
      background: "var(--md-sys-color-surface-container)",
    },
    height: "170px",
    display: "grid",
    placeItems: "center",
    backgroundSize: "cover",
    backgroundPosition: "70% 40%",
    "&::before": {
      content: '""',
      position: "absolute",
      inset: 0,
      background:
        "radial-gradient(45% 70% at 50% 55%, rgba(var(--rc), 0.35), transparent 70%), linear-gradient(180deg, rgba(0,0,0,0.25), var(--md-sys-color-surface-container-low) 96%)",
      backdropFilter: "blur(2px)",
    },
    "& .close": {
      position: "absolute",
      top: "12px",
      right: "12px",
      zIndex: 2,
      display: "grid",
      placeItems: "center",
      width: "32px",
      height: "32px",
      border: "none",
      borderRadius: "50%",
      cursor: "pointer",
      color: "#fff",
      background: "rgba(0, 0, 0, 0.4)",
      backdropFilter: "blur(8px)",
      _hover: { background: "rgba(0, 0, 0, 0.6)" },
    },
    "& .art": {
      position: "relative",
      zIndex: 1,
      marginTop: "18px",
      filter: "drop-shadow(0 10px 24px rgba(0,0,0,0.5))",
      animation: "gangioPop 0.45s ease-out",
    },
    "& .art[data-sent]": { animation: "gangioPop 0.5s ease-out" },
    "& .nameprev": {
      display: "block",
      fontSize: "26px",
      padding: "10px 18px",
      borderRadius: "16px",
      background: "rgba(0, 0, 0, 0.35)",
      backdropFilter: "blur(10px)",
      maxWidth: "380px",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
    "& .ribbon": {
      position: "absolute",
      right: "-6px",
      bottom: "-4px",
      display: "grid",
      placeItems: "center",
      width: "30px",
      height: "30px",
      borderRadius: "50%",
      color: "#fff",
      background: "#10b981",
      boxShadow: "0 0 0 3px var(--md-sys-color-surface-container-low), 0 0 16px rgba(16,185,129,0.7)",
    },
  },
});

const Body = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    padding: "4px 20px 20px",
    "& .item": { display: "flex", flexDirection: "column", alignItems: "center", gap: "2px", textAlign: "center" },
    "& .kicker": {
      fontSize: "11px",
      fontWeight: 800,
      letterSpacing: "0.12em",
      textTransform: "uppercase",
      color: "#34d399",
    },
    "& h2": { margin: 0, fontSize: "20px", fontWeight: 800, letterSpacing: "-0.01em" },
    "& .price": {
      display: "inline-flex",
      alignItems: "center",
      gap: "5px",
      fontSize: "14px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& .error": { fontSize: "13px", fontWeight: 600, color: "var(--md-sys-color-error)" },
  },
});

const Search = styled("label", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    height: "38px",
    padding: "0 12px",
    borderRadius: "12px",
    color: "var(--md-sys-color-outline)",
    background: "var(--md-sys-color-surface-container-high)",
    "& input": {
      flex: 1,
      minWidth: 0,
      border: "none",
      outline: "none",
      background: "transparent",
      color: "var(--md-sys-color-on-surface)",
      font: "inherit",
      fontSize: "14px",
    },
  },
});

const Friends = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "2px",
    maxHeight: "220px",
    overflowY: "auto",
    overscrollBehavior: "contain",
    scrollbarColor: "var(--md-sys-color-outline-variant) transparent",
    "& .empty": { padding: "22px 8px", textAlign: "center", fontSize: "13px", color: "var(--md-sys-color-outline)" },
    "& .friend": {
      display: "flex",
      alignItems: "center",
      gap: "10px",
      padding: "6px 10px",
      border: "none",
      borderRadius: "12px",
      cursor: "pointer",
      textAlign: "left",
      color: "inherit",
      background: "transparent",
      transition: "background 0.15s",
      _hover: { background: "var(--md-sys-color-surface-container-high)" },
    },
    "& .friend[data-active]": { background: "rgba(16, 185, 129, 0.14)" },
    "& .who": { flex: 1, minWidth: 0, display: "flex", flexDirection: "column", lineHeight: 1.25 },
    "& .n": { fontSize: "14px", fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
    "& .u": { fontSize: "12px", color: "var(--md-sys-color-outline)" },
    "& .tag": {
      fontSize: "11px",
      fontWeight: 700,
      padding: "2px 8px",
      borderRadius: "999px",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "var(--md-sys-color-surface-container-highest)",
    },
    "& .radio": {
      flexShrink: 0,
      width: "18px",
      height: "18px",
      borderRadius: "50%",
      boxShadow: "inset 0 0 0 2px var(--md-sys-color-outline-variant)",
      transition: "box-shadow 0.15s",
    },
    "& .friend[data-active] .radio": { boxShadow: "inset 0 0 0 5px #10b981" },
  },
});

const Footer = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    paddingTop: "4px",
    "& .bal": {
      display: "inline-flex",
      alignItems: "center",
      gap: "5px",
      fontSize: "13px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& .warn": { color: "#fbbf24" },
    "& .send": {
      marginLeft: "auto",
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      maxWidth: "260px",
      height: "40px",
      padding: "0 18px",
      border: "none",
      borderRadius: "12px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "14px",
      fontWeight: 800,
      color: "#fff",
      background: "#10b981",
      whiteSpace: "nowrap",
      overflow: "hidden",
      textOverflow: "ellipsis",
      transition: "filter 0.15s, transform 0.12s",
      _hover: { filter: "brightness(1.1)" },
      _active: { transform: "scale(0.97)" },
      _disabled: { cursor: "not-allowed", opacity: 0.45, filter: "none" },
    },
  },
});

const Done = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "6px",
    padding: "8px 0 2px",
    textAlign: "center",
    fontSize: "13px",
    color: "var(--md-sys-color-on-surface-variant)",
    animation: "gangioFadeUp 0.3s ease-out both",
    "& .check": {
      display: "grid",
      placeItems: "center",
      width: "48px",
      height: "48px",
      borderRadius: "50%",
      color: "#fff",
      background: "#10b981",
      boxShadow: "0 0 24px rgba(16, 185, 129, 0.6)",
      animation: "gangioPop 0.45s ease-out",
    },
    "& strong": { fontSize: "17px", color: "var(--md-sys-color-on-surface)" },
    "& .row": { display: "flex", gap: "8px", marginTop: "10px", width: "100%" },
    "& .row button": {
      flex: 1,
      height: "40px",
      border: "none",
      borderRadius: "12px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "14px",
      fontWeight: 800,
    },
    "& .ghost": { color: "var(--md-sys-color-on-surface)", background: "var(--md-sys-color-surface-container-high)" },
    "& .go": { color: "#fff", background: "#10b981", _hover: { filter: "brightness(1.1)" } },
  },
});
