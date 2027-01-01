import { loginErrorType } from "@revolt/client/loginError";
import { useLingui } from "@lingui-solid/solid/macro";
import { Match, Show, Switch, createEffect, createSignal, onCleanup } from "solid-js";
import { useSearchParams } from "@solidjs/router";

import { Trans } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { useClientLifecycle } from "@revolt/client";
import { State, TransitionType } from "@revolt/client/Controller";
import { useModals } from "@revolt/modal";
import { Navigate } from "@revolt/routing";
import {
  Button,
  CircularProgress,
  Column,
  Row,
  Text,
  iconSize,
} from "@revolt/ui";

import MdArrowBack from "@material-design-icons/svg/filled/arrow_back.svg?component-solid";

import { useState } from "@revolt/state";
import { Symbol } from "@revolt/ui/components/utils/Symbol";
import { FlowTitle } from "./Flow";
import { Fields, Form } from "./Form";
import { kickBase, useKick } from "@revolt/common/lib/kick";
import { AltLink, Primary, Steam, SteamLogin, openSteamLogin } from "./AuthUI";
import { MfaRequest, MfaStep } from "./MfaStep";

/**
 * Flow for logging into an account
 */
export default function FlowLogin() {
  const state = useState();
  const { t } = useLingui();
  const [problem, setProblem] = createSignal<string>();
  const [pending, setPending] = createSignal(false);

  function describe(type: string) {
    switch (type) {
      case "InvalidCredentials":
      case "UnknownUser":
      case "InvalidPassword":
        return t`Incorrect email or password. Please try again.`;
      case "Banned":
      case "AccountBanned":
      case "BannedAccount":
        return t`This account is banned. Contact support if you think this is a mistake.`;
      case "Blacklisted":
      case "BlockedByShield":
        return t`Sign-in is blocked. Contact support for help.`;
      case "UnverifiedAccount":
        return t`Verify your email first. Use Resend verification if you need a new email.`;
      case "LockedOut":
      case "TooManyRequests":
      case "RateLimited":
        return t`Too many login attempts. Wait a few minutes and try again.`;
      case "DisabledAccount":
      case "AccountDisabled":
      case "Disabled":
        return t`This account is disabled. Contact support for help.`;
      case "InvalidSession":
      case "InvalidTicket":
        return t`Your login expired. Enter your email and password again.`;
      default:
        return t`Could not sign in. Check your connection and try again.`;
    }
  }
  const modals = useModals();
  const { lifecycle, isLoggedIn, login, selectUsername } = useClientLifecycle();
  const [searchParams] = useSearchParams();

  const [kickEnabled, setKickEnabled] = createSignal(false);
  void fetch(kickBase + "/config").then(r => r.json()).then(data => setKickEnabled(data.enabled === true)).catch(() => {});
  const kick = useKick("login", () => undefined, ({session}) => {
    const createdSession = { ...session, valid: false };
    state.auth.setSession(createdSession);
    lifecycle.transition({type: TransitionType.LoginUncached, session: createdSession});
  });
  const steamError = () => searchParams.error === "steam_internal_error";

  // Set while the account asks for a second factor
  const [mfa, setMfa] = createSignal<MfaRequest>();
  // Set when the login came from a new place and has to be approved by email
  const [ipCheck, setIpCheck] = createSignal<FormData>();
  const [retrying, setRetrying] = createSignal(false);
  // Set when the account was disabled by its owner and can still come back
  const [comeback, setComeback] = createSignal<{ data: FormData; until: string }>();
  const [comebackError, setComebackError] = createSignal<string>();

  async function reactivate() {
    const { data } = comeback()!;
    setRetrying(true);
    setComebackError();
    try {
      const res = await fetch("/api/account/public/reactivate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: data.get("email"), password: data.get("password") }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`);
      setComeback(undefined);
      await performLogin(data);
    } catch (e) {
      setComebackError((e as Error).message);
    } finally {
      setRetrying(false);
    }
  }

  // Waiting for the email link: try again every few seconds, and the moment you
  // come back to this tab, so approving it anywhere signs you in on its own
  const waitingForApproval = () => !!ipCheck() && !mfa() && !isLoggedIn() && lifecycle.state() !== State.LoggingIn;
  createEffect(() => {
    if (!waitingForApproval()) return;
    const check = () => {
      if (document.hidden || retrying()) return;
      const data = ipCheck();
      if (data) performLogin(data, true);
    };
    const timer = setInterval(check, 4000);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    onCleanup(() => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
    });
  });

  /**
   * Listen for Steam login messages
   */
  const handleMessage = (event: MessageEvent) => {
    if (event.data?.type === "STEAM_LOGIN_SUCCESS") {
      const { session } = event.data;
      // Mark session as invalid initially so lifecycle can connect
      const createdSession = {
        ...session,
        valid: false,
      };
      state.auth.setSession(createdSession);
      lifecycle.transition({
        type: TransitionType.LoginUncached,
        session: createdSession,
      });
    }
  };

  window.addEventListener("message", handleMessage);
  onCleanup(() => window.removeEventListener("message", handleMessage));

  /**
   * Log into account
   * @param data Form Data
   */
  async function performLogin(data: FormData, silent = false) {
    if (pending()) return;
    setPending(true);
    if (!silent) setProblem();
    const email = (data.get("email") as string).trim();
    const password = data.get("password") as string;

    try {
      await login({ email, password }, modals, (methods, error) =>
        new Promise((resolve) =>
          setMfa({
            methods,
            error,
            resolve: (response) => {
              if (!response) setMfa(undefined);
              else setIpCheck(undefined);
              resolve(response);
            },
          }),
        ),
      );
    } catch (err) {
      // "Back to login" from the 2FA step is not an error
      if (err === "Cancelled") return;
      const errType = loginErrorType(err);
      setMfa(undefined);
      if (errType === "IpAuthorizationRequired") {
        // a quiet re-check that finds it still pending says nothing
        if (ipCheck() && !silent) setProblem(t`Approval is still pending. Open the link in your email, then try again.`);
        setIpCheck(data);
        return;
      }
      // a quiet re-check that hits a hiccup (network, rate limit) just tries again later
      if (silent && (!errType || /TooMany|RateLimit|Network/i.test(String(errType)))) return;
      setIpCheck(undefined);
      // Authifier answers DisabledAccount once the password checks out
      if (/Disabled/.test(String(errType ?? ""))) {
        // turned off by its owner less than 60 days ago? offer to bring it back
        const res = await fetch("/api/account/public/status", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ email }),
        })
          .then((r) => r.json())
          .catch(() => ({}));
        if (res.reactivatable) {
          setComeback({
            data,
            until: new Date(res.delete_after).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" }),
          });
          return;
        }
      }
      setProblem(describe(errType));
    } finally {
      setPending(false);
      setMfa(undefined);
    }
  }

  /**
   * Select a new username
   * @param data Form Data
   */
  async function select(data: FormData) {
    const username = data.get("username") as string;
    await selectUsername(username);
  }

  return (
    <>
      <Switch
        fallback={
          <>
            <div class="login-heading"><FlowTitle subtitle={<Trans>Sign in to pick up where your gang left off.</Trans>}>
              <Trans>Welcome back</Trans>
            </FlowTitle></div>
            <Show when={steamError()}>
              <Column
                style={{
                  background: "rgba(244, 67, 54, 0.1)",
                  padding: "12px",
                  "border-radius": "8px",
                  border: "1px solid rgba(244, 67, 54, 0.3)",
                  margin: "0 0 16px 0",
                }}
                gap="none"
              >
                <div style={{ "font-size": "0.875rem" }}>
                  <span style={{ "font-weight": 600, color: "var(--md-sys-color-error)" }}>
                    <Trans>Steam Login Failed</Trans>
                  </span>
                </div>
                <div style={{ "font-size": "0.875rem" }}>
                  <span style={{ color: "var(--md-sys-color-error)" }}>
                    <Trans>An internal error occurred. Please try linking your account again in user settings if the problem persists.</Trans>
                  </span>
                </div>
              </Column>
            </Show>
            <Form onSubmit={performLogin}>
              <Column gap="md">
                <Fields fields={["email", "password"]} />
                <Row style={{ "justify-content": "space-between", "margin-top": "-2px" }}>
                  <a href="/login/resend" style={{ "font-size": "13px", color: "var(--md-sys-color-on-surface-variant)" }}>
                    <Trans>Resend verification</Trans>
                  </a>
                  <a href="/login/reset" style={{ "font-size": "13px", "font-weight": 700, color: "var(--md-sys-color-primary)" }}>
                    <Trans>Forgot your password?</Trans>
                  </a>
                </Row>
              </Column>
              <Primary type="submit" disabled={pending()}>
                <Trans>Log in</Trans>
              </Primary>
              <Show when={problem()}>
                <div role="alert" style={{ padding: "12px", "border-radius": "12px", background: "#ff99991a", color: "var(--md-sys-color-error)" }}>{problem()}</div>
              </Show>
            </Form>

            <AltLink>
              <Trans>Need an account?</Trans>{" "}
              <a href="/login/create">
                <Trans>Register</Trans>
              </a>
            </AltLink>

            <SteamLogin onClick={openSteamLogin} />
            <Show when={kickEnabled()}>
              <Steam type="button" disabled={kick.waiting() || pending()} onClick={kick.start}>
                <img src="/kick.svg" alt="" /><Trans>Continue with Kick</Trans>
              </Steam>
              <kick.Feedback />
            </Show>
          </>
        }
      >
        <Match when={ipCheck() && !mfa() && !isLoggedIn() && lifecycle.state() !== State.LoggingIn}>
          <IpCheck>
            <span class="mark">
              <Symbol size={34}>mark_email_unread</Symbol>
            </span>
            <FlowTitle>
              <Trans>Check your email</Trans>
            </FlowTitle>
            <p>
              <Trans>
                This login is from a place we haven't seen before. To keep your account safe, we emailed you a link to approve it.
              </Trans>
            </p>
            <p class="small">
              <Trans>Open the email, approve the login, then come back here. The link works for an hour.</Trans>
            </p>
            <div class="waiting" role="status">
              <CircularProgress />
              <span>
                <Trans>Waiting for you to approve it. You'll be signed in automatically.</Trans>
              </span>
            </div>
            <button
              type="button"
              class="back"
              disabled={retrying()}
              onClick={async () => {
                const data = ipCheck()!;
                setRetrying(true);
                try {
                  await performLogin(data);
                } finally {
                  setRetrying(false);
                }
              }}
            >
              <Trans>I approved it, check now</Trans>
            </button>
            <Show when={problem()}><p role="alert">{problem()}</p></Show>
            <button type="button" class="back" disabled={retrying()} onClick={() => { setProblem(); setIpCheck(undefined); }}>
              <Trans>Back to login</Trans>
            </button>
          </IpCheck>
        </Match>
        <Match when={comeback()} keyed>
          {(c) => (
            <IpCheck>
              <span class="mark">
                <Symbol size={34}>restart_alt</Symbol>
              </span>
              <FlowTitle>
                <Trans>Your account is disabled</Trans>
              </FlowTitle>
              <p>
                <Trans>
                  You turned it off yourself. Reactivate it now and everything comes back as it was: your friends, servers
                  and messages.
                </Trans>
              </p>
              <p class="small">
                <Trans>If you don't, it will be deleted on {c.until}.</Trans>
              </p>
              <Show when={comebackError()}>
                <p class="small" style={{ color: "var(--md-sys-color-error)" }}>
                  {comebackError()}
                </p>
              </Show>
              <Primary type="button" disabled={retrying()} onClick={reactivate}>
                <Trans>Reactivate my account</Trans>
              </Primary>
              <button type="button" class="back" onClick={() => setComeback(undefined)}>
                <Trans>Back to login</Trans>
              </button>
            </IpCheck>
          )}
        </Match>
        <Match when={mfa()} keyed>
          {(request) => <MfaStep request={request} />}
        </Match>
        <Match when={isLoggedIn()}>
          <Navigate href={state.layout.popNextPath() ?? "/app"} />
        </Match>
        <Match when={lifecycle.state() === State.LoggingIn}>
          <CenteredProgress>
            <CircularProgress />
          </CenteredProgress>
        </Match>
        <Match when={lifecycle.state() === State.Onboarding}>
          {/* Straight after sign-up: slide the username step in */}
          <div style={{ display: "flex", "flex-direction": "column", gap: "16px", animation: "gangioFadeUp 0.45s cubic-bezier(.22,1,.36,1) both" }}>
          <FlowTitle>
            <Trans>Choose a username</Trans>
          </FlowTitle>

          <Text>
            <Trans>
              Pick a username that you want people to be able to find you by.
              This can be changed later in your user settings.
            </Trans>
          </Text>

          <Form onSubmit={select}>
            <Fields fields={["username"]} />
            <Row align justify>
              <Button
                variant="text"
                onPress={() =>
                  lifecycle.transition({
                    type: TransitionType.Cancel,
                  })
                }
              >
                <MdArrowBack {...iconSize("1.2em")} /> <Trans>Cancel</Trans>
              </Button>
              <Button type="submit">
                <Trans>Confirm</Trans>
              </Button>
            </Row>
          </Form>
          </div>
        </Match>
      </Switch>
    </>
  );
}

const IpCheck = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "12px",
    textAlign: "center",
    animation: "gangioFadeUp 0.4s cubic-bezier(.22,1,.36,1) both",
    "& .mark": {
      width: "68px",
      height: "68px",
      borderRadius: "50%",
      display: "grid",
      placeItems: "center",
      color: "var(--md-sys-color-primary)",
      background: "color-mix(in srgb, var(--md-sys-color-primary) 14%, transparent)",
    },
    "& p": { margin: 0, lineHeight: 1.5, color: "var(--md-sys-color-on-surface-variant)" },
    "& .small": { fontSize: "13px" },
    "& .waiting": {
      display: "flex",
      alignItems: "center",
      gap: "12px",
      width: "100%",
      marginTop: "6px",
      padding: "12px 14px",
      borderRadius: "12px",
      textAlign: "left",
      fontSize: "14px",
      color: "var(--md-sys-color-on-surface)",
      background: "color-mix(in srgb, var(--md-sys-color-primary) 12%, transparent)",
      "& > :first-child": { flexShrink: 0, width: "22px", height: "22px" },
    },
    "& > button[type=button]:not(.back)": { width: "100%", marginTop: "6px" },
    "& .back": {
      border: "none",
      background: "none",
      cursor: "pointer",
      font: "inherit",
      fontSize: "13px",
      fontWeight: 700,
      color: "var(--md-sys-color-primary)",
    },
  },
});

const CenteredProgress = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: "40px",
  },
});
