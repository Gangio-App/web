import { For, Show, createResource, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { GangCoin } from "@revolt/app/interface/GangCoin";
import { useClient } from "@revolt/client";
import { giftOptions, sendGift } from "@revolt/common/lib/gangio";
import { useState } from "@revolt/state";
import { Avatar, Dialog, DialogProps, StyledName } from "@revolt/ui";

import { Modals } from "../types";

const QUICK = [100, 500, 1000, 5000];

/**
 * Send Gang Coins or a shop item to someone in a DM
 */
export function SendGiftModal(
  props: DialogProps & Modals & { type: "send_gift" },
) {
  const { t } = useLingui();
  const state = useState();
  const client = useClient();
  const token = () => state.auth.getSession()?.token;

  const [options] = createResource(() =>
    giftOptions(token(), props.user.id).catch((e) => {
      setError((e as Error).message);
      return null;
    }),
  );
  const [tab, setTab] = createSignal<"coins" | "item">("coins");
  const [coins, setCoins] = createSignal(100);
  const [item, setItem] = createSignal<string>();
  const [error, setError] = createSignal<string>();
  const [sending, setSending] = createSignal(false);

  const giftable = () =>
    options()?.items.filter((i) => !options()!.recipient_owned.includes(i.id)) ?? [];
  const cost = () =>
    tab() === "coins" ? coins() : (giftable().find((i) => i.id === item())?.price ?? 0);
  const valid = () =>
    !!options() &&
    cost() > 0 &&
    cost() <= options()!.balance &&
    (tab() === "item" ? !!item() : coins() >= options()!.min);

  async function send() {
    setSending(true);
    setError();
    try {
      const { id } = await sendGift(
        token(),
        props.user.id,
        tab() === "coins" ? { coins: coins() } : { item: item()! },
      );
      await props.channel.sendMessage({ content: `gangio:gift/${id}` });
    } catch (e) {
      setError((e as Error).message);
      throw e;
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

  return (
    <Dialog
      show={props.show}
      onClose={props.onClose}
      title={title()}
      minWidth={460}
      actions={[
        { text: <Trans>Cancel</Trans> },
        {
          text: <Trans>Send gift</Trans>,
          onClick: send,
          isDisabled: !valid() || sending(),
        },
      ]}
    >
      <Wrap>
        <Tabs>
          <Tab data-active={tab() === "coins" ? "" : undefined} onClick={() => setTab("coins")}>
            <Trans>Gang Coins</Trans>
          </Tab>
          <Tab data-active={tab() === "item" ? "" : undefined} onClick={() => setTab("item")}>
            <Trans>Shop items</Trans>
          </Tab>
          <Balance>
            <GangCoin size={16} /> {balanceText()}
          </Balance>
        </Tabs>

        <Show when={tab() === "coins"}>
          <CoinBox>
            <GangCoin size={30} />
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
            <Items>
              <For each={giftable()}>
                {(i) => (
                  <ItemTile
                    data-active={item() === i.id ? "" : undefined}
                    data-locked={i.price > (options()?.balance ?? 0) ? "" : undefined}
                    onClick={() => setItem(i.id)}
                  >
                    <div class="art">
                      <Show
                        when={i.type === "frame"}
                        fallback={
                          <StyledName
                            style={
                              i.type === "name_effect"
                                ? { effect: i.style as never }
                                : i.type === "name_font"
                                  ? { font: i.style as never }
                                  : { color: "#a78bfa" }
                            }
                          >
                            Aa
                          </StyledName>
                        }
                      >
                        <Avatar
                          size={44}
                          src={props.user.animatedAvatarURL}
                          fallback={props.user.displayName}
                          frame={i.image ?? undefined}
                        />
                      </Show>
                    </div>
                    <span class="name">{i.name}</span>
                    <span class="price">
                      <GangCoin size={12} /> {i.price.toLocaleString()}
                    </span>
                  </ItemTile>
                )}
              </For>
            </Items>
          </Show>
        </Show>

        <Show when={error()}>
          <ErrorText>{error()}</ErrorText>
        </Show>
        <Note>
          <Trans>Coins leave your wallet now. If the gift isn't claimed in 14 days, you get them back.</Trans>
        </Note>
      </Wrap>
    </Dialog>
  );
}

const Wrap = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "14px", color: "var(--md-sys-color-on-surface)" },
});

const Tabs = styled("div", {
  base: { display: "flex", alignItems: "center", gap: "6px" },
});

const Tab = styled("button", {
  base: {
    padding: "7px 14px",
    borderRadius: "999px",
    border: "none",
    cursor: "pointer",
    fontWeight: 700,
    fontSize: "13px",
    color: "var(--md-sys-color-on-surface-variant)",
    background: "transparent",
    _hover: { background: "var(--md-sys-color-surface-container-high)" },
    "&[data-active]": { color: "#fff", background: "#7c5cff" },
  },
});

const Balance = styled("span", {
  base: {
    marginLeft: "auto",
    display: "inline-flex",
    alignItems: "center",
    gap: "5px",
    fontSize: "13px",
    fontWeight: 600,
    color: "var(--md-sys-color-on-surface-variant)",
  },
});

const CoinBox = styled("label", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    padding: "14px 18px",
    borderRadius: "16px",
    background: "var(--md-sys-color-surface-container-high)",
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
    padding: "6px 14px",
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

const Items = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(118px, 1fr))",
    gap: "8px",
    maxHeight: "300px",
    overflowY: "auto",
    paddingRight: "2px",
  },
});

const ItemTile = styled("button", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "4px",
    padding: "12px 8px 10px",
    borderRadius: "14px",
    border: "none",
    cursor: "pointer",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container-high)",
    boxShadow: "inset 0 0 0 2px transparent",
    transition: "box-shadow 0.15s, background 0.15s",
    "& .art": { height: "52px", display: "grid", placeItems: "center", fontSize: "20px" },
    "& .name": { fontSize: "13px", fontWeight: 700, textAlign: "center" },
    "& .price": { display: "inline-flex", alignItems: "center", gap: "4px", fontSize: "12px", fontWeight: 600, color: "var(--md-sys-color-on-surface-variant)" },
    "&[data-active]": { boxShadow: "inset 0 0 0 2px #7c5cff", background: "rgba(124, 92, 255, 0.14)" },
    "&[data-locked]": { opacity: 0.45 },
  },
});

const Empty = styled("div", {
  base: { padding: "24px", textAlign: "center", fontSize: "14px", color: "var(--md-sys-color-outline)" },
});

const ErrorText = styled("div", {
  base: { fontSize: "13px", fontWeight: 600, color: "var(--md-sys-color-error)" },
});

const Note = styled("div", {
  base: { fontSize: "12px", color: "var(--md-sys-color-outline)" },
});
