import { Match, Show, Switch, createSignal, onCleanup } from "solid-js";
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
import { FlowTitle } from "./Flow";
import { Fields, Form } from "./Form";
import { AltLink, Primary, SteamLogin, openSteamLogin } from "./AuthUI";
import { MfaRequest, MfaStep } from "./MfaStep";

/**
 * Flow for logging into an account
 */
export default function FlowLogin() {
  const state = useState();
  const modals = useModals();
  const { lifecycle, isLoggedIn, login, selectUsername } = useClientLifecycle();
  const [searchParams] = useSearchParams();

  const steamError = () => searchParams.error === "steam_internal_error";

  // Set while the account asks for a second factor
  const [mfa, setMfa] = createSignal<MfaRequest>();

  /**
   * Listen for Steam login messages
   */
  const handleMessage = (event: MessageEvent) => {
    console.debug("Received message from popup:", event.data);
    if (event.data?.type === "STEAM_LOGIN_SUCCESS") {
      console.info("Steam login success, setting session:", event.data.session);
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
  async function performLogin(data: FormData) {
    const email = data.get("email") as string;
    const password = data.get("password") as string;

    try {
      await login({ email, password }, modals, (methods, error) =>
        new Promise((resolve) =>
          setMfa({
            methods,
            error,
            resolve: (response) => {
              if (!response) setMfa(undefined);
              resolve(response);
            },
          }),
        ),
      );
    } catch (err) {
      // "Back to login" from the 2FA step is not an error
      if (err === "Cancelled") return;
      throw err;
    } finally {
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
            <FlowTitle subtitle={<Trans>We're so excited to see you again!</Trans>} emoji="wave">
              <Trans>Welcome back!</Trans>
            </FlowTitle>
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
              <Column gap="sm">
                <Fields fields={["email", "password"]} />
                <Row justify>
                  <a href="/login/reset" style={{ "font-size": "13px", "font-weight": 700, color: "var(--md-sys-color-primary)" }}>
                    <Trans>Forgot your password?</Trans>
                  </a>
                  <a href="/login/resend" style={{ "font-size": "13px", color: "var(--md-sys-color-outline)" }}>
                    <Trans>Resend verification</Trans>
                  </a>
                </Row>
              </Column>
              <Primary type="submit">
                <Trans>Log in</Trans>
              </Primary>
            </Form>

            <AltLink>
              <Trans>Need an account?</Trans>{" "}
              <a href="/login/create">
                <Trans>Register</Trans>
              </a>
            </AltLink>

            <SteamLogin onClick={openSteamLogin} />
          </>
        }
      >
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

const CenteredProgress = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: "40px",
  },
});
