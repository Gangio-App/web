import { For, Show, createSignal, onCleanup, onMount } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { confirmEmailAddress, confirmEmailCode, sendEmailCode } from "@revolt/common/lib/emailConfirm";
import { useState } from "@revolt/state";
import { Dialog, DialogProps } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { Modals } from "../types";

const LENGTH = 6;

/**
 * Enter the 6-digit code we emailed. Six boxes, paste works, resend has a
 * cooldown.
 */
export function ConfirmEmailModal(props: DialogProps & Modals & { type: "confirm_email" }) {
  const { t } = useLingui();
  const state = useState();
  const token = () => state.auth.getSession()?.token;
  const [digits, setDigits] = createSignal<string[]>(Array(LENGTH).fill(""));
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal<string>();
  const [cooldown, setCooldown] = createSignal(0);
  const [sent, setSent] = createSignal(false);
  const [done, setDone] = createSignal(false);
  const inputs: HTMLInputElement[] = [];

  const timer = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
  onCleanup(() => clearInterval(timer));
  onMount(() => inputs[0]?.focus());

  async function resend() {
    setError(undefined);
    try {
      setCooldown(await sendEmailCode(token()));
      setSent(true);
    } catch (e) {
      const err = e as Error & { retryIn?: number };
      if (err.retryIn) setCooldown(err.retryIn);
      setError(err.message);
    }
  }

  async function submit(code = digits().join("")) {
    if (code.length !== LENGTH || busy()) return;
    setBusy(true);
    setError(undefined);
    try {
      await confirmEmailCode(token(), code);
      setDone(true);
    } catch (e) {
      setError((e as Error).message);
      setDigits(Array(LENGTH).fill(""));
      inputs[0]?.focus();
    } finally {
      setBusy(false);
    }
  }

  function put(index: number, value: string) {
    const clean = value.replace(/\D/g, "");
    if (!clean) {
      setDigits((d) => d.map((x, i) => (i === index ? "" : x)));
      return;
    }
    // typing one digit, or pasting several
    const next = [...digits()];
    for (let i = 0; i < clean.length && index + i < LENGTH; i++) next[index + i] = clean[i];
    setDigits(next);
    const focus = Math.min(index + clean.length, LENGTH - 1);
    inputs[focus]?.focus();
    if (next.every(Boolean)) void submit(next.join(""));
  }

  return (
    <Show
      when={!done()}
      fallback={
        <Dialog show={props.show} onClose={props.onClose} actions={[{ text: <Trans>Let's go</Trans> }]}>
          <Done>
            <span class="check">
              <Symbol size={40} fill>
                verified
              </Symbol>
            </span>
            <h2>
              <Trans>Your account is verified</Trans>
            </h2>
            <p>
              <Show when={confirmEmailAddress()} fallback={<Trans>Thanks for confirming your email.</Trans>}>
                {t`${confirmEmailAddress()!} is confirmed. Thanks!`}
              </Show>
            </p>
            <ul>
              <li>
                <Symbol size={20}>forum</Symbol>
                <Trans>Talk in every community you've joined</Trans>
              </li>
              <li>
                <Symbol size={20}>add_circle</Symbol>
                <Trans>Create your own communities</Trans>
              </li>
              <li>
                <Symbol size={20}>badge</Symbol>
                <Trans>Edit your profile, avatar and banner</Trans>
              </li>
              <li>
                <Symbol size={20}>lock_reset</Symbol>
                <Trans>Get back into your account by email if you lose access</Trans>
              </li>
            </ul>
          </Done>
        </Dialog>
      }
    >
    <Dialog
      show={props.show}
      onClose={props.onClose}
      title={<Trans>Confirm your email</Trans>}
      actions={[
        { text: <Trans>Close</Trans> },
        {
          text: <Trans>Confirm</Trans>,
          isDisabled: busy() || digits().some((d) => !d),
          onClick: () => {
            void submit();
            return false;
          },
        },
      ]}
    >
      <Body>
        <span class="icon">
          <Symbol size={30} fill>
            mail
          </Symbol>
        </span>
        <p>
          <Show when={confirmEmailAddress()} fallback={<Trans>Enter the 6-digit code we emailed you.</Trans>}>
            {t`Enter the 6-digit code we sent to ${confirmEmailAddress()!}.`}
          </Show>
        </p>
        <div class="boxes">
          <For each={digits()}>
            {(digit, i) => (
              <input
                ref={(el) => (inputs[i()] = el)}
                inputMode="numeric"
                autocomplete={i() === 0 ? "one-time-code" : "off"}
                maxLength={LENGTH}
                value={digit}
                aria-label={t`Digit ${i() + 1}`}
                disabled={busy()}
                onInput={(e) => put(i(), e.currentTarget.value)}
                onKeyDown={(e) => {
                  if (e.key === "Backspace" && !digits()[i()] && i() > 0) inputs[i() - 1]?.focus();
                  if (e.key === "Enter") void submit();
                }}
              />
            )}
          </For>
        </div>
        <Show when={error()}>
          <p class="error">{error()}</p>
        </Show>
        <button type="button" class="resend" disabled={cooldown() > 0} onClick={() => void resend()}>
          <Show
            when={cooldown() > 0}
            fallback={sent() ? <Trans>Send another code</Trans> : <Trans>Didn't get it? Send a new code</Trans>}
          >
            {t`Send a new code in ${cooldown()}s`}
          </Show>
        </button>
      </Body>
    </Dialog>
    </Show>
  );
}

const Done = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "10px",
    textAlign: "center",
    minWidth: "min(380px, 80vw)",
    "& .check": {
      width: "72px",
      height: "72px",
      borderRadius: "50%",
      display: "grid",
      placeItems: "center",
      color: "#10b981",
      background: "color-mix(in srgb, #10b981 14%, transparent)",
      animation: "gangioBadgePop 0.5s cubic-bezier(.34,1.56,.64,1)",
    },
    "& h2": { margin: "6px 0 0", fontSize: "20px", fontWeight: 800, color: "var(--md-sys-color-on-surface)" },
    "& p": { margin: 0, color: "var(--md-sys-color-on-surface-variant)" },
    "& ul": {
      listStyle: "none",
      margin: "8px 0 0",
      padding: 0,
      width: "100%",
      display: "flex",
      flexDirection: "column",
      gap: "6px",
      textAlign: "left",
    },
    "& li": {
      display: "flex",
      alignItems: "center",
      gap: "10px",
      padding: "10px 12px",
      borderRadius: "12px",
      fontSize: "14px",
      fontWeight: 600,
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-high)",
      animation: "gangioFadeUp 0.4s ease both",
    },
    "& li:nth-child(2)": { animationDelay: "0.06s" },
    "& li:nth-child(3)": { animationDelay: "0.12s" },
    "& li:nth-child(4)": { animationDelay: "0.18s" },
    "& li .material-symbols-outlined": { color: "#10b981" },
  },
});

const Body = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "14px",
    textAlign: "center",
    minWidth: "min(380px, 80vw)",

    "& .icon": {
      width: "56px",
      height: "56px",
      borderRadius: "18px",
      display: "grid",
      placeItems: "center",
      background: "var(--md-sys-color-surface-container-highest)",
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& p": { margin: 0, color: "var(--md-sys-color-on-surface-variant)" },
    "& .boxes": { display: "flex", gap: "8px" },
    "& input": {
      width: "46px",
      height: "56px",
      borderRadius: "14px",
      border: "1.5px solid color-mix(in srgb, var(--md-sys-color-outline) 45%, transparent)",
      background: "var(--md-sys-color-surface-container-highest)",
      color: "var(--md-sys-color-on-surface)",
      fontSize: "24px",
      fontWeight: 800,
      textAlign: "center",
      outline: "none",
    },
    "& input:focus": { borderColor: "var(--md-sys-color-primary)" },
    "& .error": { color: "var(--md-sys-color-error)", fontWeight: 600 },
    "& .resend": {
      all: "unset",
      cursor: "pointer",
      fontWeight: 700,
      fontSize: "14px",
      color: "var(--md-sys-color-primary)",
    },
    "& .resend:disabled": { cursor: "default", color: "var(--md-sys-color-on-surface-variant)" },
  },
});
