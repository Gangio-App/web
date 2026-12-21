import { Match, Show, Switch } from "solid-js";

import { Trans } from "@lingui-solid/solid/macro";

import { useClientLifecycle } from "@revolt/client";
import { TransitionType } from "@revolt/client/Controller";
import { Navigate } from "@revolt/routing";
import { Button } from "@revolt/ui";

import { useState } from "@revolt/state";
import FlowLogin from "./FlowLogin";


/**
 * Flow for logging into an account
 */
export default function FlowHome() {
  const state = useState();
  const { lifecycle, isLoggedIn, isError } = useClientLifecycle();

  return (
    <Switch
      fallback={
        <Show when={isLoggedIn()} fallback={<FlowLogin />}>
          <Navigate href={state.layout.popNextPath() ?? "/app"} />
        </Show>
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
