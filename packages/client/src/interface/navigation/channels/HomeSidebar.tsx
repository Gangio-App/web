import { channelCount } from "@revolt/client/unread";
import { For, Match, Show, Switch, createMemo, splitProps } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { useQueryClient } from "@tanstack/solid-query";
import { Channel } from "stoat.js";
import { css } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { useState } from "@revolt/state";
import MdPin from "@material-design-icons/svg/outlined/push_pin.svg?component-solid";
import { ChannelContextMenu } from "@revolt/app";
import { useClient } from "@revolt/client";
import { GENNIE_ID, OFFICIAL_ACCOUNT_ID, frameFor } from "@revolt/common/lib/gangio";
import { messageRequests } from "@revolt/common/lib/messageRequests";
import { GangCoin } from "@revolt/app/interface/GangCoin";
import { Nameplate } from "@revolt/app/interface/Nameplate";
import { GenesisIcon } from "@revolt/app/interface/GenesisIcon";
import { BotTag } from "@revolt/app/interface/BotTag";
import { OfficialTag } from "@revolt/app/interface/OfficialTag";
import { ServerTag } from "@revolt/app/interface/ServerTag";
import { TextWithEmoji } from "@revolt/markdown";
import { useModals } from "@revolt/modal";
import { useVoice } from "@revolt/rtc";
import { useLocation, useNavigate } from "@revolt/routing";
import {
  Avatar,
  Deferred,
  FitText,
  MenuButton,
  NameGlow,
  OverflowingText,
  Tooltip,
  UserStatus,
  iconSize,
  typography,
} from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import MdClose from "@material-design-icons/svg/outlined/close.svg?component-solid";

import { SidebarBase, SidebarResize } from "./common";

interface Props {
  /**
   * Ordered list of conversations
   */
  conversations: () => Channel[];

  /**
   * Current channel ID
   */
  channelId?: string;

  /**
   * Open the saved notes channel
   */
  openSavedNotes: (
    navigate?: ReturnType<typeof useNavigate>,
  ) => string | undefined;
}

/**
 * Display home navigation and conversations
 */
export const HomeSidebar = (props: Props) => {
  const { t } = useLingui();
  const client = useClient();
  const navigate = useNavigate();
  const location = useLocation();
  const { openModal } = useModals();

  const savedNotesChannelId = createMemo(() => props.openSavedNotes());

  let scrollTargetElement!: HTMLDivElement;

  const pendingRequests = createMemo(() => {
    const cl = client();
    if (!cl || !cl.users) return 0;
    return cl.users.filter((user) => user.relationship === "Incoming").length;
  });

  return (
    <SidebarBase>
      <div data-dm-search="">
          <FindButton type="button" onClick={() => window.dispatchEvent(new Event("gangio:quick-switcher"))}>
            <Symbol size={18}>search</Symbol>
            <span class="text">
              <Trans>Find or start a conversation</Trans>
            </span>
            <kbd>{/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl"}</kbd>
            <kbd>K</kbd>
          </FindButton>
      </div>
      <div ref={scrollTargetElement} use:invisibleScrollable>
        <List data-inbox-nav="">
          <SidebarTitle>
            <Trans>Conversations</Trans>
          </SidebarTitle>

          <a href="/app">
            <MenuButton
              size="normal"
              icon={<Symbol>home</Symbol>}
              attention={location.pathname === "/app" ? "selected" : "normal"}
            >
              <ButtonTitle>
                <Trans>Home</Trans>
              </ButtonTitle>
            </MenuButton>
          </a>

          <div style={{ height: "3px" }} />

          <a href="/friends">
            <MenuButton
              size="normal"
              icon={<Symbol>group</Symbol>}
              attention={
                location.pathname === "/friends" ? "selected" : "normal"
              }
            >
              <ButtonTitle>
                <Trans>Friends</Trans>
                <div style={{ flex: "1 1 auto" }} />
                <Show when={pendingRequests()}>
                  <PendingBadge>{pendingRequests()}</PendingBadge>
                </Show>
              </ButtonTitle>
            </MenuButton>
          </a>

          <div style={{ height: "3px" }} />

          <a href="/message-requests">
            <MenuButton
              size="normal"
              icon={<Symbol>mark_email_unread</Symbol>}
              attention={location.pathname === "/message-requests" ? "selected" : "normal"}
            >
              <ButtonTitle>
                <Trans>Message requests</Trans>
                <div style={{ flex: "1 1 auto" }} />
                <Show when={messageRequests().length}>
                  <PendingBadge>{messageRequests().length}</PendingBadge>
                </Show>
              </ButtonTitle>
            </MenuButton>
          </a>

          <div style={{ height: "3px" }} />

          {/* paid things stand out a little: a faint violet wash behind the row */}
          <a href="/genesis" class={highlight} data-shine="">
            <MenuButton
              size="normal"
              icon={<span class="hl-icon"><img src="/assets/web/genesis-icon.svg" alt="" width={20} height={20} /></span>}
              attention={location.pathname === "/genesis" ? "selected" : "normal"}
            >
              <ButtonTitle>Genesis</ButtonTitle>
            </MenuButton>
          </a>

          <div style={{ height: "3px" }} />

          <a href="/shop" class={highlight}>
            <MenuButton
              size="normal"
              icon={<span class="hl-icon"><GangCoin size={20} /></span>}
              attention={location.pathname === "/shop" ? "selected" : "normal"}
            >
              <ButtonTitle>
                <Trans>Gang Shop</Trans>
              </ButtonTitle>
            </MenuButton>
          </a>

          <div style={{ height: "3px" }} />

          <Switch
            fallback={
              <MenuButton
                size="normal"
                attention={"normal"}
                icon={<Symbol>note_stack</Symbol>}
                onClick={() => props.openSavedNotes(navigate)}
              >
                <ButtonTitle>
                  <Trans>Saved Notes</Trans>
                </ButtonTitle>
              </MenuButton>
            }
          >
            <Match when={savedNotesChannelId()}>
              <a href={`/channel/${savedNotesChannelId()}`}>
                <MenuButton
                  size="normal"
                  icon={<Symbol>note_stack</Symbol>}
                  attention={
                    props.channelId && savedNotesChannelId() === props.channelId
                      ? "selected"
                      : "normal"
                  }
                >
                  <ButtonTitle>
                    <Trans>Saved Notes</Trans>
                  </ButtonTitle>
                </MenuButton>
              </a>
            </Match>
          </Switch>

          <div style={{ height: "3px" }} />

          <Category data-dm-heading="">
            <Trans>Direct Messages</Trans>
            <a
              class={css({
                cursor: "pointer",
              })}
              onClick={() =>
                openModal({
                  type: "create_group",
                  client: client(),
                })
              }
              use:floating={{
                tooltip: {
                  placement: "right",
                  content: t`Create a new group`,
                },
              }}
            >
              <Symbol size={20} marginTop="2px">
                add
              </Symbol>
            </a>
          </Category>

          <Deferred>
            {/* a plain list: the virtual one measured its place in the sidebar once,
                so when rows above it appeared later (requests, Genesis, Shop) it
                stopped drawing the DMs further down and they looked gone */}
            <For each={props.conversations()}>
              {(channel) => (
                <div style={{ width: "100%", "padding-block": "3px" }}>
                  <Entry
                    // @ts-expect-error missing type on Entry
                    role="listitem"
                    channel={channel}
                    active={channel.id === props.channelId}
                  />
                </div>
              )}
            </For>
          </Deferred>
        </List>
      </div>
      <SidebarResize />
    </SidebarBase>
  );
};

/**
 * Sidebar title
 */
const SidebarTitle = styled("p", {
  base: {
    paddingBlock: "14px 9px",
    paddingInline: "var(--gap-md)",

    ...typography.raw({ class: "title" }),
  },
});

/**
 * Button title
 */
const ButtonTitle = styled("div", {
  base: {
    gap: "var(--gap-md)",
    height: "100%",
    display: "flex",
    alignItems: "center",
  },
});

const PendingBadge = styled("div", {
  base: {
    minWidth: "20px",
    height: "20px",
    padding: "0 6px",
    display: "grid",
    placeItems: "center",
    fontSize: "11px",
    fontWeight: 900,
    color: "#fff",
    background: "#ef4444",
    borderRadius: "999px",
  },
});

const Category = styled("div", {
  base: {
    display: "flex",
    paddingInline: "var(--gap-lg)",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: "calc(var(--gap-xl) - 5px)",
    paddingBottom: "var(--gap-md)",

    ...typography.raw({ class: "label", size: "small" }),
    fontSize: "13px",
  },
});

/**
 * Styles required to correctly display name and status
 */
const NameStatusStack = styled("div", {
  base: {
    height: "100%",
    display: "flex",
    flexDirection: "column",
    justifyContent: "center",
  },
});

/**
 * Single conversation entry
 */
function Entry(
  props: { channel: Channel; active: boolean } /*& Omit<
    ComponentProps<typeof Link>,
    "href"
  >*/,
) {
  const state = useState();
  const [local, remote] = splitProps(props, ["channel", "active"]);

  const { t } = useLingui();
  const { openModal } = useModals();
  const client = useClient();
  const voice = useVoice();
  const queryClient = useQueryClient();

  // load their profile before the click, so the panel beside the chat is ready at once
  const warm = () => {
    const user = local.channel.recipient;
    if (user)
      void queryClient.prefetchQuery({
        queryKey: ["profile", user.id],
        queryFn: () => user.fetchProfile(),
        staleTime: 5 * 60_000,
      });
  };

  const isSharing = () =>
    [...local.channel.voiceParticipants.values()].some(
      (p) =>
        p.userId === local.channel.recipient?.id && p.isScreensharing(),
    );

  const voiceRoom = createMemo(() => {
    const recipientId = local.channel.recipient?.id;
    if (!recipientId) return;

    // We search across all channels to find where the recipient is
    // We access voiceParticipants.size to ensure reactivity when people join/leave
    const cl = client();
    if (!cl || !cl.channels) return;
    const vChannel = cl.channels.find((channel) => {
      return channel.voiceParticipants.has(recipientId);
    });

    if (vChannel) {
      const participant = vChannel.voiceParticipants.get(recipientId);
      const isSharing = participant?.isScreensharing();

      // If it's a DM or Group call that we are currently in
      if (
        (vChannel.type === "DirectMessage" || vChannel.type === "Group") &&
        voice.channel()?.id === vChannel.id
      ) {
        return { type: "with_you" as const, isSharing };
      }

      // If it's a server channel (even if we are in it)
      if (vChannel.server) {
        return {
          type: "mutual" as const,
          serverName: vChannel.server.name,
          channelName: vChannel.name,
          isSharing,
        };
      }
    }
  });

  /**
   * Determine user status if present
   */
  const status = () => {
    const vr = voiceRoom();
    if (vr) {
      if (vr.isSharing) {
        if (vr.type === "with_you") return t`Sharing screen with you`;
        return t`Sharing screen in ${vr.channelName} in ${vr.serverName}`;
      }

      if (vr.type === "with_you") return t`In a voice chat with you`;
      if (vr.type === "mutual") {
        const channelName = vr.channelName;
        const serverName = vr.serverName;
        return t`In ${channelName} in ${serverName}`;
      }
    }

    if (isSharing()) return t`Sharing Screen`;

    return local.channel.recipient?.statusMessage((s) =>
      s === "Online"
        ? t`Online`
        : s === "Busy"
          ? t`Busy`
          : s === "Focus"
            ? t`Focus`
            : s === "Idle"
              ? t`Idle`
              : t`Offline`,
    );
  };

  return (
    <a {...remote} href={`/channel/${local.channel.id}`} class={plated} onPointerEnter={warm} onFocus={warm}>
      <MenuButton
        size="normal"
        alert={
          !local.active &&
          local.channel.unread &&
          (channelCount(client(), local.channel) || 1)
        }
        attention={
          local.active
            ? "selected"
            : local.channel.muted
              ? "muted"
              : local.channel.unread
                ? "active"
                : "normal"
        }
        icon={
          <Switch>
            <Match when={local.channel.type === "Group"}>
              <Avatar
                size={32}
                shape="rounded-square"
                fallback={local.channel.name}
                src={local.channel.iconURL}
                primaryContrast
              />
            </Match>
            <Match when={local.channel.type === "DirectMessage"}>
              <Avatar
                size={32}
                src={local.channel.iconURL}
                frame={frameFor(local.channel.recipient?.id)}
                holepunch="bottom-right"
                overlay={
                  <UserStatus.Graphic
                    status={local.channel?.recipient?.presence}
                    userId={local.channel?.recipient?.id}
                  />
                }
              />
            </Match>
          </Switch>
        }
        actions={
          <a
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              openModal({
                type: "delete_channel",
                channel: local.channel,
              });
            }}
          >
            <MdClose {...iconSize("18px")} />
          </a>
        }
        use:floating={{
          contextMenu: () =>
            <ChannelContextMenu channel={local.channel} />,
        }}
      >
        <Show when={local.channel.type === "DirectMessage"}>
          <Nameplate userId={local.channel.recipient?.id} dim hoverHost="a" />
        </Show>
        <NameStatusStack>
          <Switch>
            <Match when={local.channel.type === "Group"}>
              <OverflowingText>
                <TextWithEmoji content={local.channel.name!} />
              </OverflowingText>
              <span class={typography({ class: "_status" })}>
                {/* <Plural
                  value={local.channel.recipientIds.size}
                  one="# Member"
                  other="# Members"
                /> */}
                {local.channel.recipientIds.size}{" "}
                {local.channel.recipientIds.size > 1 ? `Members` : "Member"}
              </span>
            </Match>
            <Match when={local.channel.type === "DirectMessage"}>
              <div class={css({ display: "flex", alignItems: "center", gap: "5px", minWidth: 0 })}>
                {/* styled name fonts are wide: shrink the name to fit next to the tag and gem */}
                <FitText style={{ "font-size": "13px", "line-height": "1.25" }}>
                  <Show when={state.ordering.isPinnedDM(local.channel.id)}><MdPin {...iconSize("15px")} aria-label="Pinned DM" /></Show>
                  <NameGlow userId={local.channel?.recipient?.id}>
                    {local.channel?.recipient?.displayName}
                  </NameGlow>
                </FitText>
                <Show
                  when={local.channel?.recipient?.id === OFFICIAL_ACCOUNT_ID}
                  fallback={
                    <>
                      <Show when={local.channel?.recipient?.id === GENNIE_ID}>
                        <BotTag userId={GENNIE_ID} />
                      </Show>
                      <GenesisIcon userId={local.channel?.recipient?.id} size={14} />
                      <ServerTag userId={local.channel?.recipient?.id} />
                    </>
                  }
                >
                  <OfficialTag />
                </Show>
              </div>
              <Show when={status()}>
                <Tooltip
                  content={() => <TextWithEmoji content={status()!} />}
                  placement="top-start"
                  aria={status()!}
                >
                  <OverflowingText class={typography({ class: "_status" })}>
                    <div
                      class={css({
                        display: "flex",
                        alignItems: "center",
                        gap: "2px",
                      })}
                    >
                      <Show when={isSharing()}>
                        <Symbol size={12}>screen_share</Symbol>
                      </Show>
                      <TextWithEmoji content={status()!} />
                    </div>
                  </OverflowingText>
                </Tooltip>
              </Show>
            </Match>
          </Switch>
        </NameStatusStack>
      </MenuButton>
    </a>
  );
}

/**
 * Inner scrollable list
 * We fix the width in order to prevent scrollbar from moving stuff around
 */
const List = styled("div", {
  base: {
    paddingLeft: "var(--gap-md)",
    width: "var(--gangio-nav-width, var(--layout-width-channel-sidebar))",
  },
});

/**
 * Genesis and the shop stand out a little, like micup: a faint violet wash on
 * the row and the icon in a violet chip. The selected row keeps the normal
 * selected look. Genesis also gets a soft light sweeping across on hover.
 */
const highlight = css({
  position: "relative",
  display: "block",
  borderRadius: "10px",
  overflow: "hidden",
  background: "color-mix(in srgb, #7C5CFF 8%, transparent)",
  transition: "background 0.15s",
  "&:hover": { background: "color-mix(in srgb, #7C5CFF 13%, transparent)" },
  "& .hl-icon": {
    display: "grid",
    placeItems: "center",
    width: "28px",
    height: "28px",
    borderRadius: "9px",
    background: "color-mix(in srgb, #7C5CFF 22%, transparent)",
    transition: "transform 0.3s cubic-bezier(.34, 1.56, .64, 1)",
  },
  "& .hl-icon img, & .hl-icon > *": { width: "20px !important", height: "20px !important" },
  "&:hover .hl-icon": { transform: "scale(1.08) rotate(-6deg)" },
  "&[data-shine]::after": {
    content: '""',
    position: "absolute",
    top: 0,
    bottom: 0,
    left: "-60%",
    width: "45%",
    zIndex: 1,
    background: "linear-gradient(100deg, transparent, rgba(200, 185, 255, 0.18), transparent)",
    transform: "skewX(-20deg)",
    opacity: 0,
    pointerEvents: "none",
  },
  "&[data-shine]:hover::after": { animation: "gangioSweep 0.85s cubic-bezier(.4, 0, .2, 1)" },
});

/** DM rows can carry the other person's nameplate behind them */
const plated = css({
  display: "block",
  "& > div": { isolation: "isolate", overflow: "hidden" },
  "& > div:has([data-nameplate])": {
    "--color": "#fff",
    color: "#fff",
    "--md-sys-color-on-surface": "#fff",
    "--md-sys-color-on-surface-variant": "rgba(255, 255, 255, 0.78)",
  },
});

const FindButton = styled("button", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    width: "100%",
    height: "36px",
    margin: "0",
    padding: "0 8px 0 10px",
    border: "none",
    borderRadius: "10px",
    cursor: "pointer",
    font: "inherit",
    fontSize: "13.5px",
    textAlign: "left",
    color: "var(--md-sys-color-on-surface-variant)",
    background: "var(--md-sys-color-surface-container-high)",
    transition: "color 0.15s, background 0.15s",
    _hover: { color: "var(--md-sys-color-on-surface)", background: "var(--md-sys-color-surface-container-highest)" },
    "& .text": { flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
    "& kbd": {
      height: "20px",
      minWidth: "20px",
      padding: "0 5px",
      display: "inline-grid",
      placeItems: "center",
      borderRadius: "5px",
      fontFamily: "inherit",
      fontSize: "11px",
      fontWeight: 700,
      background: "var(--md-sys-color-surface-container-lowest)",
    },
  },
});
