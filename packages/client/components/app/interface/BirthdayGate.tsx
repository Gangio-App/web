import { Match, Show, Switch, createSignal, onMount } from "solid-js";
import { Portal } from "solid-js/web";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import {
  DateOfBirth,
  MIN_AGE,
  PENDING_DOB_KEY,
  Primary,
  ageOf,
  dobFrom,
} from "@revolt/auth/src/flows/AuthUI";
import { useClientLifecycle } from "@revolt/client";
import { birthdayStatus, saveBirthday } from "@revolt/common/lib/gangio";
import { useState } from "@revolt/state";

/**
 * Gangio is 13+: every account needs a birthday on file.
 * The one picked at sign-up is saved silently on first login;
 * anyone else (older accounts, Steam sign-ups) is asked once.
 */
export function BirthdayGate() {
  const { t } = useLingui();
  const state = useState();
  const { logout } = useClientLifecycle();
  const token = () => state.auth.getSession()?.token;

  const [mode, setMode] = createSignal<"hidden" | "ask" | "underage">("hidden");
  const [error, setError] = createSignal<string>();
  const [saving, setSaving] = createSignal(false);

  async function save(dob: string) {
    try {
      await saveBirthday(token(), dob);
      localStorage.removeItem(PENDING_DOB_KEY);
      setMode("hidden");
    } catch (e) {
      localStorage.removeItem(PENDING_DOB_KEY);
      if ((e as { underage?: boolean }).underage) setMode("underage");
      else throw e;
    }
  }

  onMount(async () => {
    try {
      const status = await birthdayStatus(token());
      if (status.underage) return setMode("underage");
      if (status.set) return localStorage.removeItem(PENDING_DOB_KEY);

      const pending = localStorage.getItem(PENDING_DOB_KEY);
      if (pending) {
        try {
          return await save(pending);
        } catch {
          /* fall through and ask */
        }
      }
      setMode("ask");
    } catch {
      /* the check is best effort: never lock people out on a network error */
    }
  });

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    setError();
    const dob = dobFrom(new FormData(e.currentTarget as HTMLFormElement));
    if (!dob) return setError(t`Please enter a valid date of birth.`);
    if (ageOf(dob) > 120) return setError(t`Please enter a valid date of birth.`);
    setSaving(true);
    try {
      await save(dob);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Show when={mode() !== "hidden"}>
      <Portal>
        <Scrim>
          <Card>
            <Switch>
              <Match when={mode() === "ask"}>
                <span class="emoji">🎂</span>
                <h2>
                  <Trans>When's your birthday?</Trans>
                </h2>
                <p>
                  <Trans>
                    Gangio is for people aged {MIN_AGE} and up. We only ask once, and it's never
                    shown on your profile.
                  </Trans>
                </p>
                <form onSubmit={submit}>
                  <DateOfBirth />
                  <Show when={error()}>
                    <div class="error">{error()}</div>
                  </Show>
                  <Primary type="submit" disabled={saving()}>
                    <Trans>Continue</Trans>
                  </Primary>
                </form>
                <button class="link" onClick={() => logout()}>
                  <Trans>Log out</Trans>
                </button>
              </Match>
              <Match when={mode() === "underage"}>
                <span class="emoji">🔒</span>
                <h2>
                  <Trans>You can't use Gangio yet</Trans>
                </h2>
                <p>
                  <Trans>
                    You need to be {MIN_AGE} or older to use Gangio, so this account has been
                    disabled. If you entered your birthday by mistake, contact our support team.
                  </Trans>
                </p>
                <Primary onClick={() => logout()}>
                  <Trans>Log out</Trans>
                </Primary>
              </Match>
            </Switch>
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
    zIndex: 1000,
    display: "grid",
    placeItems: "center",
    padding: "16px",
    background: "rgba(0, 0, 0, 0.7)",
    backdropFilter: "blur(10px)",
    animation: "gangioFadeUp 0.3s ease-out both",
  },
});

const Card = styled("div", {
  base: {
    width: "min(420px, 100%)",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "10px",
    padding: "32px 28px 22px",
    borderRadius: "28px",
    textAlign: "center",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container)",
    boxShadow: "0 30px 80px -30px rgba(0, 0, 0, 0.7)",
    "& .emoji": { fontSize: "42px", lineHeight: 1 },
    "& h2": { margin: 0, fontSize: "22px", fontWeight: 900, letterSpacing: "-0.01em" },
    "& p": { margin: 0, fontSize: "14px", lineHeight: 1.5, color: "var(--md-sys-color-on-surface-variant)" },
    "& form": { width: "100%", display: "flex", flexDirection: "column", gap: "14px", marginTop: "8px", textAlign: "left" },
    "& .error": {
      padding: "10px 12px",
      borderRadius: "12px",
      fontSize: "13px",
      fontWeight: 600,
      color: "var(--md-sys-color-error)",
      background: "color-mix(in srgb, var(--md-sys-color-error) 12%, transparent)",
    },
    "& .link": {
      marginTop: "4px",
      border: "none",
      background: "transparent",
      cursor: "pointer",
      font: "inherit",
      fontSize: "13px",
      color: "var(--md-sys-color-outline)",
      _hover: { color: "var(--md-sys-color-on-surface)", textDecoration: "underline" },
    },
  },
});
