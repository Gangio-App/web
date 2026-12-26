import { Show, createSignal, onMount } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { GangCoin } from "@revolt/app/interface/GangCoin";
import { markGenesis } from "@revolt/app/interface/GenesisIcon";
import { useClient } from "@revolt/client";
import { useState } from "@revolt/state";
import { Dialog, DialogProps } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import type { Modals } from "../types";

type RedeemResult = { kind: string; days?: number; coins?: number };

/**
 * Redeem a Genesis or Gang Coins code without leaving the shop.
 */
export function RedeemCodeModal(
  props: DialogProps & Modals & { type: "redeem_code" },
) {
  const { t } = useLingui();
  const state = useState();
  const client = useClient();
  const token = () => state.auth.getSession()?.token;

  const [code, setCode] = createSignal("");
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal<string>();
  const [done, setDone] = createSignal<RedeemResult>();
  let inputRef!: HTMLInputElement;

  onMount(() => {
    setTimeout(() => inputRef?.focus(), 60);
  });

  async function submit(e: Event) {
    e.preventDefault();
    const value = code().trim();
    if (!value || busy()) return;
    setBusy(true);
    setError(undefined);
    try {
      const res = await fetch("/api/billing/public/redeem", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: token(), code: value }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Request failed");
      const result = data as RedeemResult;
      setDone(result);
      setCode("");
      if (result.kind !== "coins") {
        const meId = client().user?.id;
        if (meId) markGenesis(meId);
      }
      props.onRedeemed?.();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const resultMessage = () => {
    const r = done();
    if (!r) return "";
    if (r.kind === "coins") {
      const coins = (r.coins ?? 0).toLocaleString();
      return t`${coins} Gang Coins added to your wallet`;
    }
    return t`Genesis added for ${r.days} days`;
  };

  return (
    <Dialog show={props.show} onClose={props.onClose} padding={0} minWidth={440}>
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
          <div class="badge" data-done={done() ? "" : undefined}>
            <Show
              when={done()}
              fallback={<Symbol size={34}>confirmation_number</Symbol>}
            >
              {(r) => (
                <Show
                  when={r().kind === "coins"}
                  fallback={
                    <img
                      src="/assets/badges/genesis-tier-1.svg"
                      alt=""
                      class="genesis-img"
                    />
                  }
                >
                  <GangCoin size={42} />
                </Show>
              )}
            </Show>
          </div>
          <span class="kicker">
            <Trans>Gang Shop</Trans>
          </span>
          <h2>
            <Trans>Redeem a code</Trans>
          </h2>
        </Hero>

        <Body>
          <Show
            when={!done()}
            fallback={
              <DoneBox>
                <span class="check">
                  <Symbol size={26} fill>check</Symbol>
                </span>
                <strong>{resultMessage()}</strong>
                <button type="button" class="primary" onClick={props.onClose}>
                  <Trans>Done</Trans>
                </button>
              </DoneBox>
            }
          >
            <form onSubmit={submit}>
              <InputWrap data-error={error() ? "" : undefined}>
                <Symbol size={18}>confirmation_number</Symbol>
                <input
                  ref={inputRef}
                  type="text"
                  value={code()}
                  placeholder={t`Enter code`}
                  aria-label={t`Enter code`}
                  autocomplete="off"
                  spellcheck={false}
                  disabled={busy()}
                  onInput={(e) => {
                    setCode(e.currentTarget.value);
                    if (error()) setError(undefined);
                  }}
                />
                <Show when={code()}>
                  <button
                    type="button"
                    class="clear"
                    aria-label={t`Close`}
                    onClick={() => setCode("")}
                  >
                    <Symbol size={16}>close</Symbol>
                  </button>
                </Show>
              </InputWrap>

              <Show when={error()}>
                <ErrorText>{error()}</ErrorText>
              </Show>

              <Actions>
                <button type="button" class="ghost" onClick={props.onClose}>
                  <Trans>Cancel</Trans>
                </button>
                <button
                  type="submit"
                  class="primary"
                  disabled={!code().trim() || busy()}
                >
                  <Symbol size={17} fill>redeem</Symbol>
                  <Trans>Redeem</Trans>
                </button>
              </Actions>
            </form>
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
    borderRadius: "22px",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container)",
  },
});

const Hero = styled("div", {
  base: {
    position: "relative",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    textAlign: "center",
    gap: "6px",
    padding: "28px 24px 22px",
    background:
      "url('/assets/web/shop/chest.webp') right -18px top 40% / auto 130% no-repeat, url('/assets/web/shop/stars.svg') center / cover no-repeat, linear-gradient(115deg, #2a1670 15%, #6b48e8 100%)",
    overflow: "hidden",
    "&::before": {
      content: '""',
      position: "absolute",
      inset: 0,
      background:
        "linear-gradient(180deg, rgba(20, 12, 52, 0.35) 0%, rgba(18, 19, 30, 0.72) 100%)",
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
      color: "rgba(255,255,255,0.78)",
      background: "rgba(0,0,0,0.32)",
      _hover: { color: "#fff", background: "rgba(0,0,0,0.52)" },
    },
    "& .badge": {
      width: "68px",
      height: "68px",
      borderRadius: "20px",
      marginBottom: "4px",
      display: "grid",
      placeItems: "center",
      color: "#fff",
      background: "rgba(255, 255, 255, 0.14)",
      backdropFilter: "blur(8px)",
      boxShadow:
        "inset 0 0 0 1px rgba(255, 255, 255, 0.24), 0 10px 26px rgba(0, 0, 0, 0.32)",
      transition: "transform 0.25s cubic-bezier(.22,1,.36,1)",
    },
    "& .badge[data-done]": {
      background: "rgba(16, 185, 129, 0.22)",
      boxShadow:
        "inset 0 0 0 1.5px rgba(52, 211, 153, 0.5), 0 10px 28px rgba(16, 185, 129, 0.28)",
      transform: "scale(1.04)",
    },
    "& .genesis-img": {
      width: "44px",
      height: "44px",
      objectFit: "contain",
    },
    "& .kicker": {
      fontSize: "11px",
      fontWeight: 800,
      letterSpacing: "0.08em",
      textTransform: "uppercase",
      color: "#ddd6fe",
    },
    "& h2": {
      margin: 0,
      fontSize: "22px",
      fontWeight: 900,
      letterSpacing: "-0.02em",
      color: "#fff",
    },
  },
});

const Body = styled("div", {
  base: {
    padding: "20px 22px 22px",
    "& form": {
      display: "flex",
      flexDirection: "column",
      gap: "14px",
    },
  },
});

const InputWrap = styled("label", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    height: "48px",
    padding: "0 14px",
    borderRadius: "14px",
    color: "var(--md-sys-color-on-surface-variant)",
    background: "rgba(0, 0, 0, 0.26)",
    boxShadow: "inset 0 0 0 1px rgba(255, 255, 255, 0.1)",
    transition: "box-shadow 0.15s",
    _focusWithin: {
      boxShadow: "inset 0 0 0 2px #7c5cff",
      color: "#c4b5fd",
    },
    "&[data-error]": {
      boxShadow: "inset 0 0 0 1.5px var(--md-sys-color-error)",
    },
    "& input": {
      flex: 1,
      minWidth: 0,
      border: "none",
      outline: "none",
      background: "transparent",
      color: "var(--md-sys-color-on-surface)",
      fontSize: "15px",
      fontWeight: 700,
      letterSpacing: "0.04em",
      textTransform: "uppercase",
      "&::placeholder": {
        textTransform: "none",
        letterSpacing: "normal",
        fontWeight: 600,
        color: "var(--md-sys-color-outline)",
      },
    },
    "& .clear": {
      width: "24px",
      height: "24px",
      borderRadius: "50%",
      border: "none",
      display: "grid",
      placeItems: "center",
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "rgba(255,255,255,0.08)",
      _hover: { color: "#fff", background: "rgba(255,255,255,0.16)" },
    },
  },
});

const ErrorText = styled("div", {
  base: {
    fontSize: "13px",
    fontWeight: 600,
    color: "var(--md-sys-color-error)",
  },
});

const Actions = styled("div", {
  base: {
    display: "flex",
    justifyContent: "flex-end",
    gap: "8px",
    paddingTop: "4px",
    "& .ghost": {
      height: "40px",
      padding: "0 16px",
      borderRadius: "999px",
      border: "none",
      cursor: "pointer",
      fontSize: "14px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface-variant)",
      background: "transparent",
      _hover: {
        background: "rgba(255,255,255,0.08)",
        color: "var(--md-sys-color-on-surface)",
      },
    },
    "& .primary": {
      height: "40px",
      padding: "0 20px",
      borderRadius: "999px",
      border: "none",
      cursor: "pointer",
      display: "inline-flex",
      alignItems: "center",
      gap: "7px",
      fontSize: "14px",
      fontWeight: 800,
      color: "#fff",
      background: "linear-gradient(135deg, #7c5cff 0%, #a855f7 100%)",
      boxShadow: "0 6px 18px rgba(124, 92, 255, 0.35)",
      transition: "transform 0.15s, filter 0.15s",
      _hover: { transform: "translateY(-1px)", filter: "brightness(1.08)" },
      _disabled: { opacity: 0.45, cursor: "default", transform: "none", boxShadow: "none" },
    },
  },
});

const DoneBox = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    textAlign: "center",
    gap: "12px",
    paddingBlock: "6px 2px",
    "& .check": {
      width: "46px",
      height: "46px",
      borderRadius: "50%",
      display: "grid",
      placeItems: "center",
      color: "#fff",
      background: "#10b981",
      boxShadow: "0 8px 22px rgba(16, 185, 129, 0.38)",
    },
    "& strong": {
      fontSize: "16px",
      fontWeight: 800,
      color: "var(--md-sys-color-on-surface)",
    },
    "& .primary": {
      marginTop: "4px",
      height: "40px",
      padding: "0 28px",
      borderRadius: "999px",
      border: "none",
      cursor: "pointer",
      fontSize: "14px",
      fontWeight: 800,
      color: "#fff",
      background: "linear-gradient(135deg, #7c5cff 0%, #a855f7 100%)",
      boxShadow: "0 6px 18px rgba(124, 92, 255, 0.35)",
      _hover: { filter: "brightness(1.08)" },
    },
  },
});
