import { For, Show, createSignal, onMount } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import type { API } from "stoat.js";
import { styled } from "styled-system/jsx";

import { CircularProgress } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { Primary } from "./AuthUI";

export interface MfaRequest {
  methods: API.MFAMethod[];
  error?: unknown;
  resolve: (response: API.MFAResponse | undefined) => void;
}

/**
 * Two-factor step shown in the login card right after the password,
 * like any other step of the flow (no popup).
 */
export function MfaStep(props: { request: MfaRequest }) {
  const { t } = useLingui();

  const hasTotp = () => props.request.methods.includes("Totp");
  const hasRecovery = () => props.request.methods.includes("Recovery");

  const [mode, setMode] = createSignal<"Totp" | "Recovery" | "Password">(
    // eslint-disable-next-line solid/reactivity
    hasTotp() ? "Totp" : hasRecovery() ? "Recovery" : "Password",
  );
  const [digits, setDigits] = createSignal<string[]>(Array(6).fill(""));
  const [text, setText] = createSignal("");
  const [busy, setBusy] = createSignal(false);

  const failed = () => !!props.request.error && !busy();

  const boxes: HTMLInputElement[] = [];

  onMount(() => queueMicrotask(() => boxes[0]?.focus()));

  function submit() {
    if (busy()) return;
    let response: API.MFAResponse;
    if (mode() === "Totp") {
      const code = digits().join("");
      if (code.length !== 6) return;
      response = { totp_code: code };
    } else if (mode() === "Recovery") {
      const code = text().trim();
      if (!code) return;
      response = { recovery_code: code };
    } else {
      if (!text()) return;
      response = { password: text() };
    }
    setBusy(true);
    props.request.resolve(response);
  }

  function setDigit(index: number, value: string) {
    const clean = value.replace(/\D/g, "");
    if (clean.length > 1) {
      // pasted or autofilled the whole code
      const next = Array(6).fill("");
      clean
        .slice(0, 6)
        .split("")
        .forEach((d, i) => (next[i] = d));
      setDigits(next);
      boxes[Math.min(clean.length, 6) - 1]?.focus();
    } else {
      const next = [...digits()];
      next[index] = clean;
      setDigits(next);
      if (clean && index < 5) boxes[index + 1]?.focus();
    }
    if (digits().every((d) => d)) submit();
  }

  function onKeyDown(index: number, e: KeyboardEvent) {
    if (e.key === "Backspace" && !digits()[index] && index > 0) {
      boxes[index - 1]?.focus();
    } else if (e.key === "ArrowLeft" && index > 0) {
      boxes[index - 1]?.focus();
    } else if (e.key === "ArrowRight" && index < 5) {
      boxes[index + 1]?.focus();
    } else if (e.key === "Enter") {
      submit();
    }
  }

  function switchTo(next: "Totp" | "Recovery") {
    setMode(next);
    setText("");
    setDigits(Array(6).fill(""));
  }

  return (
    <Step>
      <div class="badge">
        <Symbol size={28}>shield_lock</Symbol>
      </div>
      <h1>
        <Trans>Two-factor authentication</Trans>
      </h1>
      <p class="sub">
        <Show
          when={mode() === "Totp"}
          fallback={
            mode() === "Recovery" ? (
              <Trans>Enter one of the recovery codes you saved.</Trans>
            ) : (
              <Trans>Enter your password to continue.</Trans>
            )
          }
        >
          <Trans>Enter the 6-digit code from your authenticator app.</Trans>
        </Show>
      </p>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <Show
          when={mode() === "Totp"}
          fallback={
            <input
              class="text"
              type={mode() === "Password" ? "password" : "text"}
              autocomplete={mode() === "Password" ? "current-password" : "off"}
              spellcheck={false}
              placeholder={
                mode() === "Password" ? t`Password` : t`Recovery code`
              }
              value={text()}
              ref={(el) => queueMicrotask(() => el.focus())}
              onInput={(e) => setText(e.currentTarget.value)}
            />
          }
        >
          <div class="boxes" data-error={failed() ? "" : undefined}>
            <For each={digits()}>
              {(digit, index) => (
                <input
                  ref={(el) => (boxes[index()] = el)}
                  type="text"
                  inputmode="numeric"
                  autocomplete={index() === 0 ? "one-time-code" : "off"}
                  aria-label={t`Digit`}
                  value={digit}
                  onInput={(e) => setDigit(index(), e.currentTarget.value)}
                  onKeyDown={(e) => onKeyDown(index(), e)}
                  onFocus={(e) => e.currentTarget.select()}
                />
              )}
            </For>
          </div>
        </Show>

        <Show when={failed()}>
          <p class="error" role="alert">
            <Symbol size={16}>error</Symbol>
            <Show
              when={mode() === "Totp"}
              fallback={<Trans>That didn't work. Check it and try again.</Trans>}
            >
              <Trans>That code didn't work. Use the newest code in your app.</Trans>
            </Show>
          </p>
        </Show>

        <Primary type="submit" disabled={busy()}>
          <Show when={!busy()} fallback={<CircularProgress />}>
            <Trans>Verify</Trans>
          </Show>
        </Primary>
      </form>

      <div class="links">
        <Show when={mode() === "Totp" && hasRecovery()}>
          <button type="button" onClick={() => switchTo("Recovery")}>
            <Trans>Use a recovery code instead</Trans>
          </button>
        </Show>
        <Show when={mode() === "Recovery" && hasTotp()}>
          <button type="button" onClick={() => switchTo("Totp")}>
            <Trans>Use your authenticator app</Trans>
          </button>
        </Show>
        <button
          type="button"
          class="muted"
          onClick={() => props.request.resolve(undefined)}
        >
          <Symbol size={16}>arrow_back</Symbol>
          <Trans>Back to login</Trans>
        </button>
      </div>
    </Step>
  );
}

const Step = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "6px",
    animation: "gangioMfaFade 220ms ease-out",

    "& .badge": {
      display: "grid",
      placeItems: "center",
      width: "56px",
      height: "56px",
      marginBottom: "10px",
      borderRadius: "16px",
      color: "var(--md-sys-color-primary)",
      background:
        "color-mix(in srgb, var(--md-sys-color-primary) 14%, transparent)",
    },
    "& h1": {
      margin: 0,
      fontSize: "26px",
      fontWeight: 900,
      letterSpacing: "-0.02em",
      lineHeight: 1.15,
    },
    "& .sub": {
      margin: "0 0 14px",
      fontSize: "14px",
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& form": { display: "flex", flexDirection: "column", gap: "14px" },

    "& .boxes": {
      display: "grid",
      gridTemplateColumns: "repeat(6, 1fr)",
      gap: "8px",
    },
    "& .boxes input": {
      width: "100%",
      minWidth: 0,
      height: "58px",
      padding: 0,
      border: "none",
      outline: "none",
      borderRadius: "12px",
      textAlign: "center",
      font: "inherit",
      fontSize: "24px",
      fontWeight: 800,
      fontVariantNumeric: "tabular-nums",
      color: "var(--md-sys-color-on-surface)",
      caretColor: "var(--md-sys-color-primary)",
      background: "var(--md-sys-color-surface-container-high)",
      boxShadow:
        "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 10%, transparent)",
      transition: "box-shadow 120ms, transform 120ms",
    },
    "& .boxes input:focus": {
      boxShadow: "inset 0 0 0 2px var(--md-sys-color-primary)",
      transform: "translateY(-1px)",
    },
    "& .boxes[data-error] input": {
      boxShadow: "inset 0 0 0 2px var(--md-sys-color-error)",
    },

    "& .text": {
      width: "100%",
      height: "50px",
      padding: "0 16px",
      border: "none",
      outline: "none",
      borderRadius: "12px",
      font: "inherit",
      fontSize: "16px",
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-high)",
      boxShadow:
        "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 10%, transparent)",
    },
    "& .text:focus": {
      boxShadow: "inset 0 0 0 2px var(--md-sys-color-primary)",
    },

    "& .error": {
      display: "flex",
      alignItems: "center",
      gap: "6px",
      margin: 0,
      fontSize: "13px",
      fontWeight: 600,
      color: "var(--md-sys-color-error)",
    },

    "& .links": {
      display: "flex",
      flexDirection: "column",
      alignItems: "flex-start",
      gap: "8px",
      marginTop: "14px",
    },
    "& .links button": {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      padding: 0,
      border: "none",
      cursor: "pointer",
      font: "inherit",
      fontSize: "13.5px",
      fontWeight: 700,
      color: "var(--md-sys-color-primary)",
      background: "transparent",
      _hover: { textDecoration: "underline" },
    },
    "& .links button.muted": {
      color: "var(--md-sys-color-on-surface-variant)",
    },
  },
});
