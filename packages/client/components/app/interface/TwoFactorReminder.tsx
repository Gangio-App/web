import { Show, createEffect, createSignal, on, onCleanup, onMount } from "solid-js";
import { Portal } from "solid-js/web";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { createMfaResource } from "@revolt/client/resources";
import { useModals } from "@revolt/modal";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

const SNOOZE_DAYS = 7;
const DELAY_MS = 7000;

type Choice = { until?: number; never?: boolean };

/**
 * A calm, one-time nudge after login: turn on two-factor authentication.
 * "Not now" snoozes it for a week, "Don't remind me" silences it for good.
 */
export function TwoFactorReminder() {
  const { t } = useLingui();
  const client = useClient();
  const mfa = createMfaResource();
  const { openModal, mfaFlow, mfaEnableTOTP, showError } = useModals();

  const key = () => `gangio:2fa_reminder:${client().user?.id}`;
  const [open, setOpen] = createSignal(false);
  const [busy, setBusy] = createSignal(false);

  function read(): Choice {
    try {
      return JSON.parse(localStorage.getItem(key()) ?? "{}") as Choice;
    } catch {
      return {};
    }
  }

  function remember(choice: Choice) {
    localStorage.setItem(key(), JSON.stringify(choice));
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => clearTimeout(timer));

  // Decide once we know whether 2FA is already on
  createEffect(
    on(
      () => mfa.data,
      (data) => {
        if (!data || client().user?.bot) return;
        if (data.authenticatorEnabled) return;

        const choice = read();
        if (choice.never) return;
        if (choice.until && choice.until > Date.now()) return;

        timer = setTimeout(() => setOpen(true), DELAY_MS);
      },
    ),
  );

  onMount(() => {
    const keydown = (e: KeyboardEvent) => {
      if (open() && e.key === "Escape") {
        e.stopPropagation();
        later();
      }
    };
    document.addEventListener("keydown", keydown, true);
    onCleanup(() => document.removeEventListener("keydown", keydown, true));
  });

  function later() {
    remember({ until: Date.now() + SNOOZE_DAYS * 24 * 60 * 60 * 1000 });
    setOpen(false);
  }

  function never() {
    remember({ never: true });
    setOpen(false);
  }

  async function setup() {
    setBusy(true);
    // get out of the way: the setup dialogs open on the normal modal layer
    setOpen(false);
    let done = false;
    try {
      const data = mfa.data!;
      const ticket = await mfaFlow(data);
      if (!ticket) return;

      const secret = await ticket.generateAuthenticatorSecret();

      let success = false;
      while (!success) {
        try {
          const code = await mfaEnableTOTP(secret, client().user!.username);
          if (!code) return; // cancelled
          await data.enableAuthenticator(code);
          success = true;
        } catch (err) {
          showError(err);
        }
      }

      done = true;
      await mfa.refetch();

      // the setup dialog promises recovery codes next
      const next = await mfaFlow(mfa.data!);
      const codes = await next?.generateRecoveryCodes();
      if (codes) openModal({ type: "mfa_recovery", mfa: mfa.data!, codes });
    } catch (err) {
      showError(err);
    } finally {
      setBusy(false);
      // cancelled half way: show the card again
      if (!done) setOpen(true);
    }
  }

  return (
    <Show when={open()}>
      <Portal mount={document.getElementById("floating") ?? document.body}>
        <Scrim onClick={(e) => e.target === e.currentTarget && later()}>
          <Card role="dialog" aria-modal="true" aria-label={t`Two-factor authentication`}>
            <div class="icon">
              <Symbol size={34}>shield_lock</Symbol>
            </div>
            <h2>
              <Trans>Keep your account safe</Trans>
            </h2>
            <p>
              <Trans>
                Turn on two-factor authentication. Even if someone gets your
                password, they can't log in without your phone.
              </Trans>
            </p>

            <ul>
              <li>
                <Symbol size={18}>timer</Symbol>
                <Trans>Takes about a minute</Trans>
              </li>
              <li>
                <Symbol size={18}>phonelink_lock</Symbol>
                <Trans>Works with any authenticator app</Trans>
              </li>
              <li>
                <Symbol size={18}>key</Symbol>
                <Trans>Recovery codes if you lose your phone</Trans>
              </li>
            </ul>

            <button type="button" class="primary" disabled={busy()} onClick={setup}>
              <Trans>Turn on 2FA</Trans>
            </button>
            <button type="button" class="ghost" onClick={later}>
              <Trans>Remind me later</Trans>
            </button>
            <button type="button" class="link" onClick={never}>
              <Trans>Don't remind me again</Trans>
            </button>
          </Card>
        </Scrim>
      </Portal>
    </Show>
  );
}

const Scrim = styled("div", {
  base: {
    position: "fixed",
    inset: 0,
    zIndex: 10001,
    display: "grid",
    placeItems: "center",
    padding: "20px",
    background: "rgba(0, 0, 0, 0.6)",
    animation: "gangioFadeUp 0.18s ease-out both",
  },
});

const Card = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    width: "min(400px, 100%)",
    padding: "28px 24px 18px",
    borderRadius: "18px",
    textAlign: "center",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container)",
    boxShadow:
      "0 24px 64px rgba(0, 0, 0, 0.5), 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
    animation: "gangioPopIn 0.38s cubic-bezier(.22,1,.36,1) both",
    "& .icon": {
      display: "grid",
      placeItems: "center",
      width: "76px",
      height: "76px",
      marginBottom: "14px",
      borderRadius: "50%",
      color: "var(--md-sys-color-primary)",
      background:
        "color-mix(in srgb, var(--md-sys-color-primary) 14%, transparent)",
    },
    "& h2": { margin: "0 0 6px", fontSize: "20px", fontWeight: 800 },
    "& p": {
      margin: 0,
      fontSize: "14px",
      lineHeight: 1.5,
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& ul": {
      display: "flex",
      flexDirection: "column",
      gap: "2px",
      width: "100%",
      margin: "16px 0 18px",
      padding: "6px",
      listStyle: "none",
      textAlign: "left",
      borderRadius: "14px",
      background: "var(--md-sys-color-surface-container-high)",
    },
    "& li": {
      display: "flex",
      alignItems: "center",
      gap: "10px",
      padding: "8px 10px",
      fontSize: "13.5px",
      fontWeight: 600,
      color: "var(--md-sys-color-on-surface)",
    },
    "& li > :first-child": { color: "var(--md-sys-color-on-surface-variant)" },
    "& button": {
      width: "100%",
      border: "none",
      cursor: "pointer",
      font: "inherit",
    },
    "& button:disabled": { opacity: 0.6, cursor: "default" },
    "& .primary": {
      height: "42px",
      borderRadius: "10px",
      fontSize: "14px",
      fontWeight: 800,
      color: "var(--md-sys-color-on-primary)",
      background: "var(--md-sys-color-primary)",
      _hover: { filter: "brightness(1.08)" },
    },
    "& .ghost": {
      height: "40px",
      marginTop: "6px",
      borderRadius: "10px",
      fontSize: "13.5px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface)",
      background: "transparent",
      _hover: {
        background:
          "color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
      },
    },
    "& .link": {
      height: "30px",
      fontSize: "12px",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "transparent",
      _hover: { color: "var(--md-sys-color-on-surface)" },
    },
  },
});
