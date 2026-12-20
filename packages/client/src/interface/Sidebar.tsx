import { useMessageCache } from "@revolt/app/interface/channels/text/MessageCache";
import { channelMetaFor } from "@revolt/common/lib/gangio";
import { isRequestChannel } from "@revolt/common/lib/messageRequests";
import { Component, JSX, Match, Show, Switch, createMemo, onCleanup } from "solid-js";

import { Channel, Server as ServerI } from "stoat.js";

import {
  CategoryContextMenu,
  ChannelContextMenu,
  ServerSidebarContextMenu,
} from "@revolt/app";
import { useClient, useUser } from "@revolt/client";
import { useModals } from "@revolt/modal";
import { useLocation, useParams, useSmartParams } from "@revolt/routing";
import { useState } from "@revolt/state";
import { LAYOUT_SECTIONS } from "@revolt/state/stores/Layout";

import { WelcomeGate } from "@revolt/app/interface/WelcomeScreen";

import { HomeSidebar, ServerList, ServerSidebar } from "./navigation";
import { UserPanel } from "./navigation/UserPanel";

/**
 * Left-most channel navigation sidebar
 */
export const Sidebar = (props: {
  mobile: boolean;
  onSelect: () => void;
  /**
   * Menu generator TODO FIXME: remove
   */
  menuGenerator: (t: ServerI | Channel) => JSX.Directives["floating"];
}) => {
  const user = useUser();
  const state = useState();
  const client = useClient();
  const { openModal } = useModals();

  const params = useParams<{ server: string }>();
  const location = useLocation();
  const messages = useMessageCache();
  const servers = createMemo(() => state.ordering.orderedServers(client()));
  let timer: ReturnType<typeof setTimeout> | undefined;
  let target: HTMLAnchorElement | undefined;
  function cancel() {
    clearTimeout(timer);
    target = undefined;
  }
  onCleanup(cancel);

  // The server rail also links to the last active channel in each server.
  function intent(event: PointerEvent | FocusEvent) {
    const link = (event.target as Element).closest("a");
    const immediate = event.type === "pointerdown";
    if (!immediate && target === link) return;
    cancel();
    if (!(link instanceof HTMLAnchorElement) || link.origin !== window.location.origin ||
        link.pathname === location.pathname || document.hidden ||
        (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
    const match = /^\/(?:server\/([^/]+)\/)?channel\/([^/]+)\/?$/.exec(link.pathname);
    if (!match) return;
    target = link;
    const warm = () => {
      if (document.hidden || !link.isConnected) return;
      const channel = client().channels.get(match[2]);
      if (!channel || (channel.serverId || undefined) !== match[1] ||
          (channel.type === "DirectMessage" && isRequestChannel(channel.id))) return;
      const kind = channelMetaFor(channel.serverId)?.[channel.id]?.kind;
      if (kind === "link" || kind === "media") return;
      messages?.preload(channel);
      void import("./channels/ChannelPage").catch(() => {});
    };
    if (immediate) warm();
    else timer = setTimeout(warm, 80);
  }


  return (
    <div data-navigation-rail="" style={{ display: "flex", "flex-direction": "column", "flex-shrink": 0, "min-height": 0, height: "100%" }}>
    <div onPointerOver={intent} onPointerDown={intent} onPointerLeave={cancel}
      onFocusIn={intent} onFocusOut={cancel}
      style={{ display: "flex", flex: 1, "min-height": 0 }}>
      <ServerList
        orderedServers={servers()}
        setServerOrder={state.ordering.setServerOrder}
        unreadConversations={state.ordering
          .orderedConversations(client())
          .filter(
            // TODO: muting channels
            (channel) => channel.unread,
          )}
        user={user()!}
        selectedServer={() => params.server}
        onCreateOrJoinServer={() =>
          openModal({
            type: "create_server",
            client: client(),
          })
        }
        menuGenerator={props.menuGenerator}
      />
      <Show
        when={
          props.mobile || state.layout.getSectionState(LAYOUT_SECTIONS.PRIMARY_SIDEBAR, true) &&
          !location.pathname.startsWith("/discover")
        }
      >
        <div data-channel-column="" onClick={e => {
          if (props.mobile && e.target instanceof Element && e.target.closest("a[href]")) props.onSelect();
        }}>
        <Switch fallback={<Home />}>
          <Match when={params.server}>
            <Server />
          </Match>
        </Switch>

        </div>
      </Show>
    </div>
    <Show when={props.mobile || (state.layout.getSectionState(LAYOUT_SECTIONS.PRIMARY_SIDEBAR, true) && !location.pathname.startsWith("/discover"))}>
          <div data-account-dock="" style={{ "flex-shrink": 0, "min-width": 0, contain: "inline-size" }}>
            <UserPanel />
          </div>
    </Show>
    </div>
  );
};

/**
 * Render sidebar for home
 */
const Home: Component = () => {
  const params = useSmartParams();
  const client = useClient();
  const state = useState();
  // message requests stay out of the DM list until accepted (unless you're looking at one)
  const conversations = createMemo(() =>
    state.ordering
      .orderedConversations(client())
      .filter((c) => c.id === params().channelId || !isRequestChannel(c.id)),
  );

  return (
    <HomeSidebar
      conversations={conversations}
      channelId={params().channelId}
      openSavedNotes={(navigate) => {
        // Check whether the saved messages channel exists already
        const channelId = [...client()!.channels.values()].find(
          (channel) => channel.type === "SavedMessages",
        )?.id;

        if (navigate) {
          if (channelId) {
            // Navigate if exists
            navigate(`/channel/${channelId}`);
          } else {
            // If not, try to create one but only if navigating
            client()!
              .user!.openDM()
              .then((channel) => navigate(`/channel/${channel.id}`));
          }
        }

        // Otherwise return channel ID if available
        return channelId;
      }}
    />
  );
};

/**
 * Render sidebar for a server
 */
const Server: Component = () => {
  const { openModal } = useModals();
  const params = useSmartParams();
  const client = useClient();

  /**
   * Resolve the server
   * @returns Server
   */
  const server = () => client()!.servers.get(params().serverId!)!;

  /**
   * Open the server information modal
   */
  function openServerInfo() {
    openModal({
      type: "server_info",
      server: server(),
    });
  }

  /**
   * Open the server settings modal
   */
  function openServerSettings(page?: string) {
    openModal({
      type: "settings",
      config: "server",
      context: server(),
      page,
    });
  }

  return (
    <Show when={server()}>
      <WelcomeGate server={server()} />
      <ServerSidebar
        server={server()}
        channelId={params().channelId}
        openServerInfo={openServerInfo}
        openServerSettings={openServerSettings}
        menuGenerator={(target) => ({
          contextMenu: () =>
            target instanceof Channel ? (
              <ChannelContextMenu channel={target} />
            ) : target instanceof ServerI ? (
              <ServerSidebarContextMenu server={target} />
            ) : (
              <CategoryContextMenu server={server()} category={target} />
            ),
        })}
      />
    </Show>
  );
};
