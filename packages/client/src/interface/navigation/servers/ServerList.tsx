import { Accessor, For, JSX, Show, createMemo, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { Channel, Server, User } from "stoat.js";
import { cva } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { unreadOfficialMessages } from "@revolt/common/lib/gangio";
import { useClient } from "@revolt/client";
import { CONFIGURATION } from "@revolt/common";
import { KeybindAction, createKeybind } from "@revolt/keybinds";
import { useModals } from "@revolt/modal";
import { useNavigate } from "@revolt/routing";
import { useState } from "@revolt/state";
import { Avatar, Column, Text, Time, Unreads, UserStatus } from "@revolt/ui";


import { Tooltip } from "../../../../components/ui/components/floating";
import { FolderRail, DownloadMenu } from "./FolderRail";

import { UserMenu } from "./UserMenu";
import { frameFor } from "@revolt/common/lib/gangio";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

const MOD_KEY = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl";

interface Props {
  /**
   * Ordered server list
   */
  orderedServers: Server[];

  /**
   * Set server ordering
   * @param ids List of IDs
   */
  setServerOrder: (ids: string[]) => void;

  /**
   * Unread conversations list
   */
  unreadConversations: Channel[];

  /**
   * Current logged in user
   */
  user: User;

  /**
   * Selected server id
   */
  selectedServer: Accessor<string | undefined>;

  /**
   * Create or join server
   */
  onCreateOrJoinServer(): void;

  /**
   * Menu generator
   */
  menuGenerator: (target: Server | Channel) => JSX.Directives["floating"];
}

/**
 * Server list sidebar component
 */
export const ServerList = (props: Props) => {
  const state = useState();
  // fetch hover-card counts up front so the first hover already has them
  setTimeout(() => loadServerCounts(state.auth.getSession()?.token, props.orderedServers.map((s) => s.id)), 1500);
  const client = useClient();
  const navigate = useNavigate();
  const { openModal } = useModals();
  const { t } = useLingui();

  const navigateServer = (byOffset: number) => {
    const serverId = props.selectedServer();
    if (serverId == null && props.orderedServers.length) {
      if (byOffset === 1) {
        navigate(`/server/${props.orderedServers[0].id}`);
      } else {
        navigate(
          `/server/${props.orderedServers[props.orderedServers.length - 1].id}`,
        );
      }
      return;
    }

    const currentServerIndex = props.orderedServers.findIndex(
      (server) => server.id === serverId,
    );

    const nextIndex = currentServerIndex + byOffset;

    if (nextIndex === -1) {
      return navigate("/app");
    }

    // this will wrap the index around
    const nextServer = props.orderedServers.at(
      nextIndex % props.orderedServers.length,
    );

    if (nextServer) {
      navigate(`/server/${nextServer.id}`);
    }
  };

  createKeybind(KeybindAction.NAVIGATION_SERVER_UP, () => navigateServer(-1));
  createKeybind(KeybindAction.NAVIGATION_SERVER_DOWN, () => navigateServer(1));

  const homeNotifications = createMemo(() => {
    return client().users.filter((user) => user.relationship === "Incoming")
      .length;
  });

  const inboxState = createMemo(() => {
    let mentions = 0;
    let unread = false;
    for (const channel of client().channels.toList()) {
      const channelMentions = channel.mentions?.size ?? 0;
      mentions += channelMentions;

      if (!unread) {
        if (!state.notifications.isMuted(channel) && channel.unread) {
          const config = state.notifications.computeForChannel(channel);
          if (config !== "none") {
            if (config === "mention") {
              if (channelMentions > 0) unread = true;
            } else {
              unread = true;
            }
          }
        }
      }
    }
    
    const hasReward = client().user && (client().user!.badges ?? 0) & 256 && !localStorage.getItem("reward_early_adopter_seen");
    const rewards = hasReward ? 1 : 0;

    const official = unreadOfficialMessages().length;

    return {
      mentions,
      rewards,
      unread: unread || mentions > 0 || hasReward || official > 0,
      total: mentions + rewards + official,
    };
  });

  // Ref for floating menu
  const [menuButton, setMenuButton] = createSignal<HTMLDivElement>();

  return (
    <ServerListBase>
      <div use:invisibleScrollable={{ direction: "y", class: listBase() }}>
        <a
          class={entryContainer({
            indicator: !props.selectedServer() ? "selected" : undefined,
          })}
          href="/app"
          use:floating={{
            contextMenu: !window.native ? () => <DownloadMenu /> : undefined,
            tooltip: {
              content: homeNotifications() ? t`You have ${homeNotifications()} pending friend requests.` : "Home",
              placement: "right",
            },
          }}
        >
          <RailTile data-on={!props.selectedServer() ? "" : undefined}>
            <Symbol size={24} fill={!props.selectedServer()}>home</Symbol>
            <Show when={homeNotifications()}>
              <span class="badge">{homeNotifications()}</span>
            </Show>
          </RailTile>
        </a>
        <Tooltip
          placement="right"
          content={() => (
            <Column>
              <span>{props.user.username}</span>
              <Text class="label" size="small">
                {props.user.presence}
              </Text>
            </Column>
          )}
          aria={props.user.username}
        >
          <a ref={setMenuButton} class={entryContainer()}>
            <Avatar
              size={42}
              src={props.user.avatarURL}
              frame={frameFor(props.user.id)}
              holepunch={"bottom-right"}
              overlay={<UserStatus.Graphic status={props.user.presence} userId={props.user?.id} />}
              interactive
            />
          </a>
          <UserMenu anchor={menuButton} />
        </Tooltip>
        <For each={props.unreadConversations.slice(0, 9)}>
          {(conversation) => (
            <Tooltip placement="right" content={conversation.displayName}>
              <a
                class={entryContainer()}
                use:floating={props.menuGenerator(conversation)}
                href={`/channel/${conversation.id}`}
              >
                <Avatar
                  size={42}
                  // TODO: fix this
                  src={conversation.iconURL}
                  holepunch={conversation.unread ? "top-right" : "none"}
                  overlay={
                    <>
                      <Show when={conversation.unread}>
                        <Unreads.Graphic
                          count={conversation.mentions?.size ?? 0}
                          unread
                        />
                      </Show>
                    </>
                  }
                  fallback={
                    conversation.name ?? conversation.recipient?.username
                  }
                  interactive
                />
              </a>
            </Tooltip>
          )}
        </For>
        <Show when={props.unreadConversations.length > 9}>
          <a class={entryContainer()} href={`/`}>
            <Avatar
              shape="rounded-square"
              size={42}
              fallback={<>+{props.unreadConversations.length - 9}</>}
            />
          </a>
        </Show>
        <LineDivider />
        <FolderRail servers={props.orderedServers} selected={props.selectedServer()}>
          {(entry) => (
            <Tooltip
              placement="right"
              content={() => (
                <Column>
                  <Text class="label" size="large">
                    <span style={{ display: "inline-flex", "align-items": "center", gap: "6px" }}>
                      <Show when={(entry.item.flags & 3) !== 0}>
                        <Symbol size={18} fill style={{ color: "var(--md-sys-color-primary)" }}>
                          verified
                        </Symbol>
                      </Show>
                      {entry.item.name}
                    </span>
                  </Text>{" "}
                  <ServerHoverInfo server={entry.item} />
                  <Show when={state.notifications.isMuted(entry.item)}>
                    <Text class="label" size="small">
                      <Show
                        when={
                          state.notifications.getServerMute(entry.item)!.until
                        }
                        fallback={<Trans>Muted</Trans>}
                      >
                        <Trans>
                          Muted until{" "}
                          <Time
                            format="datetime"
                            value={
                              state.notifications.getServerMute(entry.item)!
                                .until
                            }
                          />
                        </Trans>
                      </Show>
                    </Text>
                  </Show>
                </Column>
              )}
              aria={entry.item.name}
            >
              <div
                class={entryContainer({
                  indicator:
                    props.selectedServer() === entry.item.id
                      ? "selected"
                      : entry.item.unread &&
                          !state.notifications.isMuted(entry.item)
                        ? "alert"
                        : undefined,
                })}
                use:floating={props.menuGenerator(entry.item)}
              >
                <a draggable={false} href={state.layout.getLastActiveServerPath(entry.item.id)}>
                  <Avatar
                    shape="rounded-square"
                    size={42}
                    src={entry.item.iconURL}
                    holepunch={
                      entry.item.mentions.length ? "top-right" : "none"
                    }
                    overlay={
                      <>
                        <Show
                          when={
                            entry.item.mentions
                              .length /* as opposed to item.unread */
                          }
                        >
                          <Unreads.Graphic
                            count={entry.item.mentions.length}
                            unread
                          />
                        </Show>
                      </>
                    }
                    fallback={entry.item.name}
                    interactive
                  />
                </a>
              </div>
            </Tooltip>
          )}
        </FolderRail>
        <Tooltip placement="right" content={t`Create or join a server`}>
          <a
            class={entryContainer({ tool: true })}
            onClick={() => props.onCreateOrJoinServer()}
          >
            <RailTile data-kind="add">
              <Symbol size={26}>add</Symbol>
            </RailTile>
          </a>
        </Tooltip>
        <Show when={CONFIGURATION.IS_STOAT}>
          <Tooltip placement="right" content={t`Find new servers to join`}>
            <a
              href={state.layout.getLastActiveDiscoverPath()}
              class={entryContainer({ tool: true })}
            >
              <RailTile>
                <Symbol size={24}>explore</Symbol>
              </RailTile>
            </a>
          </Tooltip>
        </Show>
      </div>
      <Shadow>
        <div />
      </Shadow>
      <Tooltip placement="right" content={t`Inbox`} keys={[MOD_KEY, "I"]}>
        <a
          class={entryContainer({
            indicator: inboxState().unread ? "alert" : undefined,
          })}
          onClick={() => openModal({ type: "inbox" })}
        >
          <RailTile>
            <Symbol size={24} fill={inboxState().unread}>inbox</Symbol>
            <Show when={inboxState().unread}>
              <span class="badge">{inboxState().total > 99 ? "99+" : inboxState().total}</span>
            </Show>
          </RailTile>
        </a>
      </Tooltip>
      {/* settings live in the user panel; on the web, a way to the desktop app instead */}
      <Show when={!window.native && !state.ordering.hiddenDownload()}>
        <Tooltip placement="right" content={t`Download the app`}>
          <a class={entryContainer()} href="/download" use:floating={{contextMenu:()=> <DownloadMenu />}}>
            <RailTile data-kind="download">
              <Symbol size={24}>download</Symbol>
            </RailTile>
          </a>
        </Tooltip>
      </Show>
    </ServerListBase>
  );
};

/**
 * Server list container
 */
const ServerListBase = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    background: "var(--md-sys-color-surface-container-lowest)",

    fill: "var(--md-sys-color-on-surface)",
  },
});

/**
 * Container around list of servers
 */
const listBase = cva({
  base: {
    flexGrow: 1,
  },
});

/**
 * Server entries
 */
const entryContainer = cva({
  base: {
    width: "56px",
    height: "56px",
    position: "relative",
    display: "grid",
    flexShrink: 0,
    placeItems: "center",

    "&:before": {
      content: "' '",
      position: "absolute",
      width: "12px",
      height: "0px",
      transition: "var(--transitions-fast) all",
      left: "-8px",
      borderRadius: "4px",
      background: "var(--md-sys-color-on-surface)",
    },

    "&:hover:before": {
      height: "16px",
    },

    "& > a > svg, & > svg": {
      transition: "transform var(--transitions-fast)",
    },
    "&:active > a > svg, &:active > svg": {
      transform: "scale(0.94)",
    },
  },
  variants: {
    // create / shop / discover: grouped tools drawn with a dashed outline
    tool: {
      true: {
        "& > svg": {
          borderRadius: "16px",
          outline: "2px dashed color-mix(in srgb, var(--md-sys-color-on-surface) 28%, transparent)",
          outlineOffset: "-2px",
          transition: "outline-color var(--transitions-fast)",
        },
        "&:hover > svg": {
          outlineColor: "var(--md-sys-color-primary)",
        },
      },
    },
    indicator: {
      selected: {
        "&:before": {
          height: "32px !important",
        },
      },
      alert: {
        "&:before": {
          height: "8px",
        },
      },
    },
  },
});

/**
 * Home, add, discover, inbox and download: flat tiles that turn into the
 * accent on hover, rounder at rest and squarer when active
 */
const RailTile = styled("span", {
  base: {
    position: "relative",
    display: "grid",
    placeItems: "center",
    width: "42px",
    height: "42px",
    borderRadius: "14px",
    color: "var(--md-sys-color-on-surface-variant)",
    background: "var(--md-sys-color-surface-container-high)",
    transition: "background 0.15s, color 0.15s, border-radius 0.2s cubic-bezier(.2,.8,.2,1), transform 0.12s",
    "a:active > &": { transform: "scale(0.94)" },
    "&[data-on]": { color: "var(--md-sys-color-on-primary)", background: "var(--md-sys-color-primary)", borderRadius: "12px" },
    "&[data-kind=add]": {
      background: "transparent",
      boxShadow: "inset 0 0 0 1.5px color-mix(in srgb, var(--md-sys-color-on-surface) 18%, transparent)",
    },
    "a:hover > &": { color: "var(--md-sys-color-on-primary)", background: "var(--md-sys-color-primary)", borderRadius: "12px", boxShadow: "none" },
    "& .badge": {
      position: "absolute",
      right: "-4px",
      bottom: "-3px",
      minWidth: "18px",
      height: "18px",
      padding: "0 5px",
      display: "grid",
      placeItems: "center",
      borderRadius: "9px",
      fontSize: "11px",
      fontWeight: 800,
      lineHeight: 1,
      color: "#fff",
      background: "#e5484d",
      boxShadow: "0 0 0 3px var(--md-sys-color-surface-container-highest)",
      fontVariantNumeric: "tabular-nums",
    },
  },
});

/**
 * Divider line between two lists
 */
const LineDivider = styled("div", {
  base: {
    height: "1px",
    flexShrink: 0,
    margin: "6px auto",
    width: "calc(100% - 24px)",
    background: "var(--md-sys-color-outline-variant)",
  },
});

/**
 * Shadow at the bottom of the list
 */
const Shadow = styled("div", {
  base: {
    height: 0,
    zIndex: 1,
    position: "relative",

    "& div": {
      height: "12px",
      marginTop: "-12px",
      position: "absolute",
      background:
        "linear-gradient(to bottom, transparent, var(--md-sys-color-surface-container-highest))",
    },
  },
});

/**
 * Extra lines in a server's tooltip: who is online and who is in voice
 */
/** Online and member counts from the server, refreshed while hovering */
const [serverCounts, setServerCounts] = createSignal<Record<string, { online: number; total: number }>>({});
let countsAt = 0;
async function loadServerCounts(token: string | undefined, ids: string[]) {
  if (!token || !ids.length || Date.now() - countsAt < 30_000) return;
  countsAt = Date.now();
  try {
    const res = await fetch("/api/social/public/server-counts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, ids }),
    });
    if (res.ok) setServerCounts((await res.json()).counts ?? {});
  } catch {
    countsAt = 0;
  }
}

function ServerHoverInfo(props: { server: Server }) {
  const client = useClient();
  const state = useState();
  loadServerCounts(
    state.auth.getSession()?.token,
    [...client().servers.values()].map((s) => s.id),
  );

  // from the server when we have it, else from the members this client has loaded
  const counts = createMemo(() => {
    const fetched = serverCounts()[props.server.id];
    if (fetched) return fetched;
    const members = client().serverMembers.filter((m) => m.id.server === props.server.id);
    return { online: members.filter((m) => !!m.user?.online).length, total: members.length };
  });
  const online = () => counts().online;

  const inVoice = createMemo(() => {
    const ids = new Set<string>();
    for (const channel of props.server.channels) {
      channel.voiceParticipants?.forEach((_, id) => ids.add(id));
    }
    return [...ids];
  });

  return (
    <>
      <Show when={counts().total > 1}>
        <HoverLine>
          <Show when={online()}>
            <i class="dot" />
            <span>
              <Trans>{online().toLocaleString()} online</Trans>
            </span>
          </Show>
          <i class="dot" data-muted="" />
          <span>
            <Trans>{counts().total.toLocaleString()} members</Trans>
          </span>
        </HoverLine>
      </Show>
      <Show when={inVoice().length}>
        <HoverLine>
          <Symbol size={16}>volume_up</Symbol>
          <span class="faces">
            <For each={inVoice().slice(0, 4)}>
              {(id) => (
                <Avatar size={20} src={client().users.get(id)?.animatedAvatarURL} fallback={client().users.get(id)?.displayName ?? "?"} />
              )}
            </For>
          </span>
          <Show when={inVoice().length > 4}>
            <span>+{inVoice().length - 4}</span>
          </Show>
        </HoverLine>
      </Show>
    </>
  );
}

const HoverLine = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "6px",
    fontSize: "12.5px",
    fontWeight: 500,
    color: "var(--md-sys-color-on-surface-variant)",
    "& .dot": {
      width: "8px",
      height: "8px",
      borderRadius: "50%",
      background: "#10b981",
      "&[data-muted]": {
        marginLeft: "6px",
        background: "color-mix(in srgb, var(--md-sys-color-on-surface) 40%, transparent)",
      },
    },
    "& span:first-child + .dot[data-muted], & .dot:first-child[data-muted]": { marginLeft: 0 },
    "& .faces": { display: "flex", "& > svg:not(:first-child)": { marginLeft: "-6px" } },
  },
});
