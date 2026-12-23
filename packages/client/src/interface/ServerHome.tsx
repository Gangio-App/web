import { Component, Match, Switch, createMemo, useContext } from "solid-js";

import { useClient } from "@revolt/client";
import { Navigate, useParams } from "@revolt/routing";

import { MobileMenu } from "./navigation/MobileMenu";

/**
 * Server home component
 */
export const ServerHome: Component = () => {
  const params = useParams();
  const client = useClient();
  const phone = useContext(MobileMenu);
  const server = createMemo(() => client()!.servers.get(params.server)!);

  return (
    // TODO: port the nice fallback
    <Switch fallback="No channels!">
      <Match when={!server()}>
        <Navigate href={"/"} />
      </Match>
      {/* phones stop here: the channel list fills the screen until one is picked */}
      <Match when={phone?.mobile()}>{null}</Match>
      <Match when={server().defaultChannel}>
        <Navigate href={`channel/${server().defaultChannel!.id}`} />
      </Match>
    </Switch>
  );
};
