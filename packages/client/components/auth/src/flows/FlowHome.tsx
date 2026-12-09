import { Match, Show, Switch } from "solid-js";

import { Trans } from "@lingui-solid/solid/macro";

import { useClientLifecycle } from "@revolt/client";
import { TransitionType } from "@revolt/client/Controller";
import { Navigate } from "@revolt/routing";
import { Button, Column } from "@revolt/ui";

import { useState } from "@revolt/state";
import { Primary } from "./AuthUI";
import { FlowTitle } from "./Flow";

/**
 * Flow for logging into an account
 */
export default function FlowHome() {
  const state = useState();
  const { lifecycle, isLoggedIn, isError } = useClientLifecycle();

  return (
    <Switch
      fallback={
        <>
          <Show when={isLoggedIn()}>
            <Navigate href={state.layout.popNextPath() ?? "/app"} />
          </Show>

          <Column gap="lg">
            <FlowTitle subtitle={<Trans>Gangio is the best way to stay connected with your friends and community, anywhere, anytime.</Trans>}>
              <Trans>Your space, your community.</Trans>
            </FlowTitle>
            <Column gap="sm">
              <a href="/login/auth">
                <Primary type="button">
                  <Trans>Log In</Trans>
                </Primary>
              </a>
              <a href="/login/create">
                <Primary type="button" style={{ color: "var(--md-sys-color-on-surface)", background: "var(--md-sys-color-surface-container-highest)", "box-shadow": "none" }}>
                  <Trans>Sign Up</Trans>
                </Primary>
              </a>
            </Column>
          </Column>
        </>
      }
    >
      <Match when={isError()}>
        <Switch fallback={<Trans>an unknown error occurred</Trans>}>
          <Match when={lifecycle.permanentError === "InvalidSession"}>
            <h1>
              <Trans>You were logged out!</Trans>
            </h1>
          </Match>
        </Switch>

        <Button
          variant="filled"
          onPress={() =>
            lifecycle.transition({
              type: TransitionType.Dismiss,
            })
          }
        >
          <Trans>OK</Trans>
        </Button>
      </Match>
    </Switch>
  );
}
