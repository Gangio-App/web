import { Match, Show, Switch, createResource, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import {
  claimGift,
  giftInfo,
  refreshFrames,
  refreshNames,
} from "@revolt/common/lib/gangio";
import { useState } from "@revolt/state";
import { Avatar, StyledName } from "@revolt/ui";

import { GangCoin } from "../../GangCoin";

/**
 * A Gang Shop gift sent in a DM, claimable by the recipient
 */
export function GiftCard(props: { id: string }) {
  const { t } = useLingui();
  const state = useState();
  const client = useClient();
  const token = () => state.auth.getSession()?.token;

  const [info, { mutate }] = createResource(
    () => props.id,
    (id) => giftInfo(token(), id).catch(() => null),
  );
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal<string>();

  async function claim() {
    setBusy(true);
    setError();
    try {
      await claimGift(token(), props.id);
      mutate((g) => (g ? { ...g, status: "claimed" } : g));
      refreshFrames();
      refreshNames();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const sender = () => {
    const u = client().users.get(info()?.from ?? "");
    return u?.displayName ?? u?.username ?? t`Someone`;
  };
  const coinsText = (n: number) => {
    const amount = n.toLocaleString();
    return t`${amount} Gang Coins`;
  };
  const fromText = () => {
    const name = sender();
    return t`${name} sent you a gift`;
  };

  return (
    <Show
      when={info()}
      fallback={
        <Card data-dim="">
          <Trans>Gift unavailable</Trans>
        </Card>
      }
    >
      {(g) => (
        <Card data-claimed={g().status !== "pending" ? "" : undefined}>
          <Art>
            <Switch>
              <Match when={g().coins}>
                <GangCoin size={44} />
              </Match>
              <Match when={g().item?.type === "frame"}>
                <Avatar
                  size={52}
                  src={client().user?.animatedAvatarURL}
                  fallback={client().user?.displayName}
                  frame={g().item!.image ?? undefined}
                />
              </Match>
              <Match when={g().item}>
                <NameArt>
                  <StyledName
                    style={
                      g().item!.type === "name_effect"
                        ? { effect: g().item!.style as never }
                        : g().item!.type === "name_font"
                          ? { font: g().item!.style as never }
                          : { color: "#a78bfa" }
                    }
                  >
                    Aa
                  </StyledName>
                </NameArt>
              </Match>
            </Switch>
          </Art>

          <Body>
            <Eyebrow>
              {g().mine ? fromText() : <Trans>You sent a gift</Trans>}
            </Eyebrow>
            <Title>
              {g().coins ? coinsText(g().coins!) : g().item?.name}
            </Title>
            <Show when={error()}>
              <ErrorText>{error()}</ErrorText>
            </Show>
          </Body>

          <Switch>
            <Match when={g().status === "claimed"}>
              <Status>
                ✓ <Trans>Claimed</Trans>
              </Status>
            </Match>
            <Match when={g().status === "refunded"}>
              <Status>
                <Trans>Expired</Trans>
              </Status>
            </Match>
            <Match when={g().mine}>
              <ClaimButton disabled={busy()} onClick={claim}>
                <Trans>Claim</Trans>
              </ClaimButton>
            </Match>
            <Match when={!g().mine}>
              <Status>
                <Trans>Waiting</Trans>
              </Status>
            </Match>
          </Switch>
        </Card>
      )}
    </Show>
  );
}

const Card = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "14px",
    width: "min(380px, 100%)",
    marginBlock: "4px",
    padding: "12px 14px 12px 12px",
    borderRadius: "18px",
    color: "var(--md-sys-color-on-surface)",
    background:
      "color-mix(in srgb, var(--md-sys-color-primary) 8%, var(--md-sys-color-surface-container-high))",
    boxShadow:
      "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-primary) 22%, transparent)",
    "&[data-claimed]": {
      background: "var(--md-sys-color-surface-container)",
      boxShadow: "none",
    },
    "&[data-dim]": {
      background: "var(--md-sys-color-surface-container)",
      color: "var(--md-sys-color-outline)",
      fontSize: "13px",
    },
  },
});

const Art = styled("div", {
  base: {
    flexShrink: 0,
    width: "64px",
    height: "64px",
    borderRadius: "14px",
    display: "grid",
    placeItems: "center",
    background: "rgba(0, 0, 0, 0.22)",
  },
});

const NameArt = styled("div", {
  base: { fontSize: "24px", lineHeight: 1.2 },
});

const Body = styled("div", {
  base: { flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "2px" },
});

const Eyebrow = styled("div", {
  base: {
    fontSize: "12px",
    fontWeight: 600,
    color: "var(--md-sys-color-on-surface-variant)",
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
  },
});

const Title = styled("div", {
  base: { fontSize: "16px", fontWeight: 800, letterSpacing: "-0.01em" },
});

const ErrorText = styled("div", {
  base: { fontSize: "12px", color: "var(--md-sys-color-error)" },
});

const ClaimButton = styled("button", {
  base: {
    flexShrink: 0,
    padding: "9px 18px",
    borderRadius: "999px",
    border: "none",
    cursor: "pointer",
    fontWeight: 800,
    fontSize: "14px",
    color: "var(--md-sys-color-on-primary)",
    background: "var(--md-sys-color-primary)",
    transition: "transform 0.15s, filter 0.15s",
    _hover: { transform: "translateY(-1px)", filter: "brightness(1.08)" },
    _disabled: { opacity: 0.6, cursor: "default", transform: "none" },
  },
});

const Status = styled("div", {
  base: {
    flexShrink: 0,
    fontSize: "13px",
    fontWeight: 700,
    color: "var(--md-sys-color-outline)",
    paddingInline: "6px",
  },
});
