import { voiceUnread } from "@revolt/ui/components/features/voice/callCard/voiceUnread";
import { BiRegularCheckCircle, BiSolidCheckCircle } from "solid-icons/bi";
import {
  Accessor,
  JSX,
  Match,
  Setter,
  For,
  Show,
  Switch,
  createMemo,
  createSignal,
  onCleanup,
  createEffect,
  on,
} from "solid-js";
import { Portal } from "solid-js/web";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { Permission } from "stoat.js";
import type { API, Channel, Server, ServerFlags } from "stoat.js";
import { css } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { BoostGoal } from "@revolt/app/interface/BoostGoal";
import {
  LockedLinkChannelIcon,
  LockedTextChannelIcon,
  LockedVoiceChannelIcon,
} from "../../../../components/app/ChannelTypeIcon";
import { useClient } from "@revolt/client";
import { previewAt } from "@revolt/common/lib/previewAt";
import {
  canMoveMembers,
  draggedUser,
  endUserDrag,
  moveOrInvite,
  isUserDrag,
} from "@revolt/common/lib/voiceMove";
import { boostFor, channelMetaFor, perksFor, serverBoostLevel } from "@revolt/common/lib/gangio";
import { KeybindAction, createKeybind } from "@revolt/keybinds";
import { TextWithEmoji } from "@revolt/markdown";
import { useModals } from "@revolt/modal";
import { useNavigate, useSearchParams } from "@revolt/routing";
import { useVoice } from "@revolt/rtc";
import { useState } from "@revolt/state";
import {
  Column,
  Draggable,
  Header,
  IconButton,
  MenuButton,
  Unreads,
  OverflowingText,
  Row,
  Tooltip,
  iconSize,
  symbolSize,
  typography,
} from "@revolt/ui";
import { VoiceTime } from "../../VoiceTime";
import { VoiceChannelPreview } from "@revolt/ui/components/features/voice/VoiceChannelPreview";
import { SeatCount } from "./SeatCount";
import { VoiceHoverCard } from "./VoiceHoverCard";
import { createDragHandle } from "@revolt/ui/components/utils/Draggable";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import MdChevronRight from "@material-design-icons/svg/filled/chevron_right.svg?component-solid";

import MdSettings from "@material-symbols/svg-400/outlined/settings-fill.svg?component-solid";

import { SidebarBase, SidebarResize } from "./common";
import { isThread, threadInfo, threadsOf } from "@revolt/common/lib/threads";

interface Props {
  /**
   * Server to display sidebar for
   */
  server: Server;

  /**
   * Currently selected channel ID
   */
  channelId: string | undefined;

  /**
   * Open server information modal
   */
  openServerInfo: () => void;

  /**
   * Open server settings modal
   */
  openServerSettings: (page?: string) => void;

  /**
   * Menu generator
   */
  menuGenerator: (target: Server | Channel) => JSX.Directives["floating"];
}

/**
 * Ordered category data returned from server
 */
type CategoryData = Omit<API.Category, "channels"> & { channels: Channel[] };

type OrderingEvent =
  | {
      type: "categories";
      ids: string[];
    }
  | {
      type: "category";
      id: string;
      channelIds: string[];
      moved: boolean;
    };

/**
 * Display server information and channels
 */
const channelOffsets = new WeakMap<Server, number>();

export const ServerSidebar = (props: Props) => {
  let list!: HTMLDivElement;
  const state = useState();
  /** Remember where the list was; the server is gone while its page closes */
  const keepOffset = () => props.server && channelOffsets.set(props.server, list.scrollTop);
  const hideMuted = () => state.layout.getSectionState("hide-muted:" + props.server.id);
  createEffect(on(() => [props.server, props.channelId] as const, ([server]) => {
    const top = channelOffsets.get(server) ?? 0;
    const frame = requestAnimationFrame(() => { list.scrollTop = top; });
    onCleanup(() => cancelAnimationFrame(frame));
  }));
  const navigate = useNavigate();
  const { openModal } = useModals();

  // Users can manage certain parts of the server individually, regardless of their ManageServer Permission
  const canManageServer = () =>
    props.server.orPermission(
      "ManageServer",
      "ManageCustomisation",
      "ManageRole",
      "ManagePermissions",
    );

  // Category visibility is applied inside each Category.
  /** Gets a list of channels that are currently not hidden inside a closed category */
  const orderedChannels = createMemo(() => props.server.orderedChannels);
  const visibleChannels = () =>
    orderedChannels().flatMap((category) => category.channels);

  // TODO: when navigating channels, we want to add aria-keyshortcuts={localized-shortcut} to the next/previous channels
  // https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Attributes/aria-keyshortcuts
  // TODO: issue warning if nothing is found somehow? warnings can be nicer than flat out not working
  // TODO: we want it to feel smooth when navigating through channels, so we'll want to select channels immediately but not actually navigate until we're done moving through them
  /** Navigates to the channel offset from the current one, wrapping around if needed */
  const _navigateChannel = (byOffset: number) => {
    if (props.channelId == null) {
      return;
    }

    const channels = visibleChannels();

    const currentChannelIndex = channels.findIndex(
      (channel) => channel.id === props.channelId,
    );

    // this will wrap the index around
    const nextChannel = channels.at(
      (currentChannelIndex + byOffset) % channels.length,
    );

    if (nextChannel) {
      navigate(`/server/${props.server.id}/channel/${nextChannel.id}`);
    }
  };

  // Alt+↑/↓ (and Alt+Shift for unread only) from the shortcuts module
  const onChannelNav = (e: Event) => {
    const { offset, unread } = (e as CustomEvent<{ offset: number; unread: boolean }>).detail;
    const channels = visibleChannels();
    const at = channels.findIndex((channel) => channel.id === props.channelId);
    for (let step = 1; step <= channels.length; step++) {
      const next = channels.at((at + offset * step) % channels.length);
      if (!next || next.id === props.channelId) break;
      if (!unread || next.unread) {
        navigate(`/server/${props.server.id}/channel/${next.id}`);
        break;
      }
    }
  };
  window.addEventListener("gangio:channel-nav", onChannelNav);
  onCleanup(() => window.removeEventListener("gangio:channel-nav", onChannelNav));

  // todo: I think these cause the infinite hang bug:

  // createKeybind(KeybindAction.NAVIGATION_CHANNEL_UP, () => navigateChannel(-1));

  // createKeybind(KeybindAction.NAVIGATION_CHANNEL_DOWN, () =>
  //   navigateChannel(1),
  // );

  createKeybind(KeybindAction.CHAT_MARK_SERVER_AS_READ, () => {
    if (props.server.unread) {
      props.server.ack();
    }
  });

  const noOrdering = () => hideMuted() || !props.server.havePermission("ManageChannel");

  let heldEvent: OrderingEvent & { type: "category" } = null!;
  function handleOrdering(event: OrderingEvent) {
    if (event.type === "category" && event.moved && !heldEvent) {
      heldEvent = event;
      return;
    }

    const normalisedCategories = orderedChannels().map(
      (category) => ({
        ...category,
        channels: category.channels.map((channel) => channel.id),
      }),
    );

    if (event.type === "categories") {
      props.server.edit({
        categories: event.ids
          .map((id) => normalisedCategories.find((cat) => cat.id === id)!)
          .filter((cat) => cat),
      });
    } else {
      props.server.edit({
        categories: normalisedCategories.map((category) => {
          if (heldEvent && category.id === heldEvent.id) {
            return {
              ...category,
              channels: heldEvent.channelIds,
            };
          } else if (category.id === event.id) {
            return {
              ...category,
              channels: event.channelIds,
            };
          } else {
            return category;
          }
        }),
      });

      heldEvent = null!;
    }
  }

  return (
    <SidebarBase use:floating={props.menuGenerator(props.server)}>
      <Switch
        fallback={
          <Header placement="secondary">
            <ServerInfo
              server={props.server}
              canManageServer={canManageServer()}
              openServerInfo={props.openServerInfo}
              openServerSettings={props.openServerSettings}
              menuGenerator={props.menuGenerator}
            />
          </Header>
        }
      >
        <Match when={props.server.banner}>
          <Header
            image
            placement="secondary"
           
            style={{
              background: `url('${previewAt(props.server.bannerURL, 512)}')`,
            }}
          >
            <ServerInfo
              server={props.server}
              canManageServer={canManageServer()}
              openServerInfo={props.openServerInfo}
              openServerSettings={props.openServerSettings}
              menuGenerator={props.menuGenerator}
            />
          </Header>
        </Match>
      </Switch>
      <Show when={perksFor(props.server.id)?.progress_bar ? perksFor(props.server.id) : undefined}>
        {(perks) => <BoostGoal perks={perks()} onClick={() => openModal({ type: "server_boost", server: props.server })} />}
      </Show>
      <div
        ref={list}
        class={channelListScroll}
        use:invisibleScrollable
        onScroll={keepOffset}
        onPointerDown={keepOffset}
        style={{ "flex-grow": 1, "min-height": "0", "overflow-anchor": "none" }}
        use:floating={props.menuGenerator(props.server)}
      >
        <Draggable
          dragHandles
          type="category"
          disabled={noOrdering()}
          items={orderedChannels()}
          onChange={(ids) => handleOrdering({ type: "categories", ids })}
        >
          {(entry) => (
            <Category
              server={props.server}
              category={entry.item}
              channelId={props.channelId}
              menuGenerator={props.menuGenerator}
              dragDisabled={entry.dragDisabled}
              setDragDisabled={entry.setDragDisabled}
              noOrdering={noOrdering}
              handleOrdering={handleOrdering}
            />
          )}
        </Draggable>
      </div>
      <SidebarResize />
    </SidebarBase>
  );
};

/**
 * Server Information
 */
function ServerInfo(
  props: Pick<Props, "server" | "openServerInfo" | "openServerSettings" | "menuGenerator"> & {
    canManageServer: boolean;
  },
) {
  const { t } = useLingui();
  const { openModal } = useModals();

  // the header row opens a menu that drops down right under it
  const [open, setOpen] = createSignal(false);
  const [rect, setRect] = createSignal<DOMRect>();
  let row!: HTMLDivElement;
  let panel: HTMLDivElement | undefined;
  const toggle = (e: MouseEvent) => {
    e.stopPropagation();
    const header = (row.closest("header") ?? row) as HTMLElement;
    setRect(header.getBoundingClientRect());
    setOpen(!open());
  };
  const onDown = (e: MouseEvent) => {
    if (!open()) return;
    const target = e.target as Node;
    if (panel?.contains(target) || row.contains(target)) return;
    setOpen(false);
  };
  const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
  document.addEventListener("mousedown", onDown);
  document.addEventListener("keydown", onKey);
  onCleanup(() => {
    document.removeEventListener("mousedown", onDown);
    document.removeEventListener("keydown", onKey);
  });

  return (
    <Row align grow minWidth={0} ref={row}>
      <ServerBadge flags={props.server.flags} />
      <ServerName onClick={toggle} title={props.server.name}>
        <TextWithEmoji content={props.server.name} />
      </ServerName>
      <ServerMenuButton
        type="button"
        aria-label={t`Server menu`}
        aria-expanded={open()}
        data-open={open() ? "" : undefined}
        data-banner={props.server.banner ? "" : undefined}
        onClick={toggle}
      >
        <Symbol size={20}>expand_more</Symbol>
      </ServerMenuButton>
      <Show when={open() && rect()}>
        {(r) => (
          <Portal>
            <HeaderMenu
              ref={panel}
              style={{ top: `${r().bottom + 6}px`, left: `${r().left + 8}px`, width: `${r().width - 16}px` }}
              // a picked item does its thing, then the menu goes away
              onClick={() => setTimeout(() => setOpen(false))}
            >
              <ServerHeaderMenu server={props.server} canManageServer={props.canManageServer} />
            </HeaderMenu>
          </Portal>
        )}
      </Show>
      <Show when={!perksFor(props.server.id)?.progress_bar}>
      <BoostChip
        type="button"
        data-boosted={boostFor(props.server.id) ? "" : undefined}
        data-banner={props.server.banner ? "" : undefined}
        title={boostFor(props.server.id) ? t`Boosted` : t`Boost this server`}
        onClick={(e) => {
          e.stopPropagation();
          openModal({ type: "server_boost", server: props.server });
        }}
      >
        <img src="/assets/web/boost.svg" alt="" draggable={false} />
        <Show
          when={serverBoostLevel(props.server.id)}
          fallback={
            <span class="label">
              <Trans>Boost</Trans>
            </span>
          }
        >
          {(level) => (
            <span class="label">
              <Trans>Boosted</Trans>
              <span class="lvl">· {level()}</span>
            </span>
          )}
        </Show>
        <i class="sheen" />
      </BoostChip>
      </Show>
      <Show when={props.canManageServer}>
        <IconButton
          size="xs"
          width="narrow"
          variant={props.server.banner ? "_header" : "standard"}
          onPress={() => props.openServerSettings()}
        >
          <MdSettings {...symbolSize(24)} />
        </IconButton>
      </Show>
    </Row>
  );
}

const BoostChip = styled("button", {
  base: {
    position: "relative",
    overflow: "hidden",
    flexShrink: 0,
    display: "inline-flex",
    alignItems: "center",
    height: "28px",
    padding: "0 5px",
    border: "none",
    borderRadius: "999px",
    cursor: "pointer",
    color: "#d1fae5",
    background: "transparent",
    transition: "background 0.2s, box-shadow 0.2s, transform 0.15s",
    "& img": {
      width: "18px",
      height: "18px",
      flexShrink: 0,
      filter: "grayscale(1) opacity(0.6)",
      transition: "filter 0.2s, transform 0.3s cubic-bezier(.34,1.56,.64,1)",
    },
    "& .label": {
      display: "inline-flex",
      alignItems: "center",
      gap: "4px",
      maxWidth: 0,
      opacity: 0,
      overflow: "hidden",
      whiteSpace: "nowrap",
      fontSize: "11px",
      fontWeight: 800,
      letterSpacing: "0.02em",
      transition: "max-width 0.3s cubic-bezier(.22,1,.36,1), opacity 0.2s, padding 0.3s",
    },
    "& .lvl": { opacity: 0.75, fontWeight: 700 },
    "& .sheen": { display: "none" },
    _hover: {
      background: "rgba(52, 211, 153, 0.16)",
      "& img": { filter: "none", transform: "scale(1.12) rotate(-6deg)" },
      "& .label": { maxWidth: "120px", opacity: 1, padding: "0 4px 0 5px" },
    },
    _active: { transform: "scale(0.94)" },
    "&[data-boosted]": {
      "& img": { filter: "none" },
      _hover: {
        background: "rgba(6, 40, 30, 0.6)",
      },
    },
    // On a banner: sits in the top right corner as a glass button
    "&[data-banner]": {
      position: "absolute",
      top: "10px",
      right: "10px",
      zIndex: 2,
      height: "30px",
      padding: "0 6px",
      background: "rgba(0, 0, 0, 0.32)",
      backdropFilter: "blur(10px)",
      boxShadow: "inset 0 0 0 1px rgba(255, 255, 255, 0.08)",
    },
    "&[data-banner][data-boosted]": {
      background: "rgba(6, 40, 30, 0.55)",
      boxShadow: "inset 0 0 0 1px rgba(52, 211, 153, 0.35)",
    },
    "@media (prefers-reduced-motion: reduce)": { "& img, & .sheen": { animation: "none !important" } },
  },
});

/**
 * Server name
 */
const ServerMenuButton = styled("button", {
  base: {
    flexShrink: 0,
    display: "grid",
    placeItems: "center",
    width: "28px",
    height: "28px",
    padding: 0,
    border: "none",
    borderRadius: "8px",
    cursor: "pointer",
    color: "inherit",
    background: "transparent",
    transition: "background 0.15s, transform 0.2s cubic-bezier(.34, 1.56, .64, 1)",
    _hover: { background: "color-mix(in srgb, var(--md-sys-color-on-surface) 10%, transparent)" },
    _active: { transform: "scale(0.9)" },
    "&[data-banner]": { _hover: { background: "rgba(0, 0, 0, 0.35)" } },
    "& span": { transition: "transform 0.22s cubic-bezier(.22,1,.36,1)" },
    "&[data-open] span": { transform: "rotate(180deg)" },
  },
});

/** The server menu, under the header and as wide as it */
/**
 * Everything you can do with a server, under its name (like micup and Discord)
 */
function ServerHeaderMenu(props: { server: Server; canManageServer: boolean }) {
  const { openModal } = useModals();
  const client = useClient();
  const owner = () => props.server.ownerId === client().user?.id;
  const inviteChannel = () => props.server.channels.find((c) => c.havePermission("InviteOthers"));
  const can = (p: Parameters<Server["havePermission"]>[0]) => props.server.havePermission(p);
  const unread = () => props.server.channels.some((c) => c.unread);

  const Item = (p: { icon: string; label: JSX.Element; onClick: () => void; tone?: "boost" | "accent" | "danger" }) => (
    <button class="item" data-tone={p.tone} onClick={p.onClick}>
      <span>{p.label}</span>
      <Symbol size={20}>{p.icon}</Symbol>
    </button>
  );

  return (
    <div class="menu">
      <Item icon="notifications" label="Privacy and notifications" onClick={() => openModal({type:"settings",config:"server",context:props.server,page:"preferences"})} />
      <Item
        tone="boost"
        icon="rocket_launch"
        label={<Trans>Boost this server</Trans>}
        onClick={() => openModal({ type: "server_boost", server: props.server })}
      />
      <Show when={inviteChannel()}>
        <Item
          tone="accent"
          icon="person_add"
          label={<Trans>Invite people</Trans>}
          onClick={() => openModal({ type: "create_invite", channel: inviteChannel()! })}
        />
      </Show>
      <Show when={props.canManageServer || can("ManageRole") || can("ManageCustomisation") || can("BanMembers")}>
        <Item
          icon="settings"
          label={<Trans>Server settings</Trans>}
          onClick={() => openModal({ type: "settings", config: "server", context: props.server })}
        />
      </Show>
      <Show when={can("ManageChannel")}>
        <Item
          icon="add_circle"
          label={<Trans>Create channel</Trans>}
          onClick={() => openModal({ type: "create_channel", server: props.server })}
        />
        <Item
          icon="create_new_folder"
          label={<Trans>Create category</Trans>}
          onClick={() => openModal({ type: "create_category", server: props.server })}
        />
      </Show>
      <i class="sep" />
      <Show when={unread()}>
        <Item icon="mark_chat_read" label={<Trans>Mark as read</Trans>} onClick={() => props.server.ack()} />
      </Show>
      <Show when={props.server.member}>
        <Item
          icon="account_circle"
          label={<Trans>Edit server profile</Trans>}
          onClick={() => openModal({ type: "server_identity", member: props.server.member! })}
        />
      </Show>
      <Item
        icon="badge"
        label={<Trans>Copy server ID</Trans>}
        onClick={() => navigator.clipboard.writeText(props.server.id)}
      />
      <Show when={!owner()}>
        <i class="sep" />
        <Item
          tone="danger"
          icon="flag"
          label={<Trans>Report server</Trans>}
          onClick={() => openModal({ type: "report_content", target: props.server, client: client() })}
        />
        <Item
          tone="danger"
          icon="logout"
          label={<Trans>Leave server</Trans>}
          onClick={() => openModal({ type: "leave_server", server: props.server })}
        />
      </Show>
    </div>
  );
}

// slim pill scrollbar that only appears while the pointer is over the channel list
const channelListScroll = css({
  overflowY: "auto",
  overflowX: "hidden",
  "&::-webkit-scrollbar": { width: "10px" },
  "&::-webkit-scrollbar-button": { display: "none" },
  "&::-webkit-scrollbar-track": { background: "transparent" },
  "&::-webkit-scrollbar-thumb": {
    minHeight: "40px",
    border: "3px solid transparent",
    borderRadius: "999px",
    backgroundClip: "padding-box",
    backgroundColor: "transparent",
  },
  "&:hover::-webkit-scrollbar-thumb": {
    backgroundColor: "color-mix(in srgb, var(--md-sys-color-on-surface) 30%, transparent)",
  },
  "&::-webkit-scrollbar-thumb:hover": {
    backgroundColor: "color-mix(in srgb, var(--md-sys-color-primary) 70%, transparent)",
  },
});

const HeaderMenu = styled("div", {
  base: {
    position: "fixed",
    zIndex: 120,
    maxHeight: "calc(100vh - 120px)",
    overflowY: "auto",
    padding: "6px",
    borderRadius: "14px",
    background: "var(--md-sys-color-surface-container-high)",
    boxShadow: "0 18px 44px -14px rgba(0, 0, 0, 0.65), inset 0 0 0 1px var(--gangio-divider)",
    transformOrigin: "top center",
    animation: "gangioTipPop 0.2s cubic-bezier(.2, .9, .3, 1) both",
    "& .menu": { display: "flex", flexDirection: "column", gap: "1px" },
    "& .item": {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: "12px",
      width: "100%",
      height: "38px",
      padding: "0 10px 0 12px",
      border: "none",
      borderRadius: "9px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "14px",
      fontWeight: 600,
      textAlign: "left",
      color: "var(--md-sys-color-on-surface)",
      background: "transparent",
      opacity: 0,
      animation: "gangioFadeUp 0.2s cubic-bezier(.2, .8, .2, 1) forwards",
      transition: "background 0.1s, color 0.1s",
      "& svg, & .material-symbols-outlined": { color: "var(--md-sys-color-on-surface-variant)", transition: "color 0.1s" },
      _hover: { color: "var(--md-sys-color-on-primary)", background: "var(--md-sys-color-primary)" },
      "&:hover svg, &:hover .material-symbols-outlined": { color: "inherit" },
    },
    // items drop in one after another
    "& .item:nth-child(2)": { animationDelay: "0.02s" },
    "& .item:nth-child(3)": { animationDelay: "0.04s" },
    "& .item:nth-child(4)": { animationDelay: "0.06s" },
    "& .item:nth-child(5)": { animationDelay: "0.08s" },
    "& .item:nth-child(n+6)": { animationDelay: "0.1s" },
    "& .item[data-tone=boost]": { color: "#10b981" },
    "& .item[data-tone=boost] svg, & .item[data-tone=boost] .material-symbols-outlined": { color: "#10b981" },
    "& .item[data-tone=boost]:hover": { color: "#fff", background: "#10b981" },
    "& .item[data-tone=accent]": { color: "var(--md-sys-color-primary)" },
    "& .item[data-tone=accent] svg, & .item[data-tone=accent] .material-symbols-outlined": { color: "var(--md-sys-color-primary)" },
    "& .item[data-tone=accent]:hover": { color: "var(--md-sys-color-on-primary)" },
    "& .item[data-tone=danger]": { color: "var(--md-sys-color-error)" },
    "& .item[data-tone=danger] svg, & .item[data-tone=danger] .material-symbols-outlined": { color: "var(--md-sys-color-error)" },
    "& .item[data-tone=danger]:hover": { color: "#fff", background: "var(--md-sys-color-error)" },
    "& .item:hover svg, & .item:hover .material-symbols-outlined": { color: "inherit !important" },
    "& .sep": { display: "block", height: "1px", margin: "4px 8px", background: "var(--gangio-divider)" },
  },
});

const ServerName = styled("a", {
  base: {
    flexGrow: 1,
    minWidth: 0,
    cursor: "pointer",

    overflow: "hidden",
    whiteSpace: "nowrap",
    textOverflow: "ellipsis",
  },
});

/**
 * Server badge
 */
function ServerBadge(props: { flags: ServerFlags }) {
  const { t } = useLingui();

  return (
    <Show when={props.flags}>
      <Tooltip
        content={props.flags === 1 ? t`Official Server` : t`Verified`}
        placement="top"
      >
        {props.flags === 1 ? (
          <BiSolidCheckCircle size={12} />
        ) : (
          <BiRegularCheckCircle size={12} />
        )}
      </Tooltip>
    </Show>
  );
}

/**
 * Single category entry
 */
function Category(
  props: {
    server: Server;
    category: CategoryData;
    channelId: string | undefined;
    noOrdering: Accessor<boolean>;
    handleOrdering: (event: OrderingEvent) => void;
  } & Pick<Props, "menuGenerator"> & {
      dragDisabled: Accessor<boolean>;
      setDragDisabled: Setter<boolean>;
    },
) {
  const state = useState();
  const client = useClient();
  const isOpen = () => state.layout.getSectionState(props.category.id, true);

  const channels = createMemo(() =>
    props.category.channels.filter(
      (channel) =>
        !isThread(channel) &&
        (!state.layout.getSectionState("hide-muted:" + props.server.id) ||
          !state.notifications.isChannelMuted(channel) || channel.id === props.channelId ||
          threadInfo(client().channels.get(props.channelId ?? ""))?.parent === channel.id) &&
        (props.category.id === "default" ||
        isOpen() ||
        channel.unread ||
        channel.id === props.channelId ||
        threadInfo(client().channels.get(props.channelId ?? ""))?.parent === channel.id),
    ),
  );

  const { openModal } = useModals();
  const { t } = useLingui();
  const canManage = () => props.server.havePermission("ManageChannel");
  const unreadInside = () =>
    !isOpen() && props.category.channels.some((channel) => channel.unread);

  const catMeta = () => channelMetaFor(props.server.id)?.[props.category.id];

  return (
    <CategorySection data-default={props.category.id === "default" ? "" : undefined}>
      <Show when={props.category.id !== "default"}>
        <div use:floating={props.menuGenerator(props.category as never)}>
          <CategoryBase
            open={isOpen()}
            onClick={() => {
              state.layout.toggleSectionState(props.category.id, true);
            }}
            {...createDragHandle(props.dragDisabled, props.setDragDisabled)}
          >
            <span class="chev">
              <Symbol size={16}>expand_more</Symbol>
            </span>
            <Show when={catMeta()?.icon}>
              {(ic) =>
                ic().startsWith("emoji:") ? (
                  <span style={{ "font-size": "13px", "line-height": 1 }}>{ic().slice(6)}</span>
                ) : (
                  <Symbol size={14} style={catMeta()?.color ? { color: catMeta()!.color } : undefined}>
                    {ic()}
                  </Symbol>
                )
              }
            </Show>
            <span class="title" style={catMeta()?.color ? { color: catMeta()!.color } : undefined}>
              {props.category.title}
            </span>
            <Show when={unreadInside()}>
              <span class="dot" />
            </Show>
            <Show when={canManage()}>
              <button
                class="add"
                aria-label={t`Create channel`}
                use:floating={{ tooltip: { placement: "top", content: t`Create channel` } }}
                onMouseDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  openModal({
                    type: "create_channel",
                    server: props.server,
                    category: props.category.id,
                  });
                }}
              >
                <Symbol size={16}>add</Symbol>
              </button>
            </Show>
          </CategoryBase>
        </div>
      </Show>
      <div class="rail">
      <Draggable
        type="channels"
        items={channels()}
        onChange={(channelIds) => {
          const current = channels();
          props.handleOrdering({
            type: "category",
            id: props.category.id,
            channelIds,
            moved: channelIds.length !== current.length,
          });
        }}
        disabled={props.noOrdering() || !isOpen()}
        minimumDropAreaHeight="32px"
      >
        {(entry) => (
          <Entry
            channel={entry.item}
            active={entry.item.id === props.channelId}
            currentId={props.channelId}
            menuGenerator={props.menuGenerator}
          />
        )}
      </Draggable>
      </div>
    </CategorySection>
  );
}

const CategorySection = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "2px",
    paddingBlock: "10px 2px",

    // channels sit straight under the category header, no rail
    "& > .rail": {
      position: "relative",
      "& .chrow": { marginLeft: "8px" },
    },
  },
});

/**
 * Category title styling
 */
const CategoryBase = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "4px",
    height: "28px",
    padding: "0 13px 0 16px",

    cursor: "pointer",
    userSelect: "none",
    fontSize: "13px",
    fontWeight: 600,
    color: "var(--gangio-nav-label)",
    transition: "color 0.12s",

    "& .chev": {
      order: 1,
      marginInlineStart: "4px",
      display: "grid",
      placeItems: "center",
      width: "16px",
      flexShrink: 0,
      transition: "transform 0.18s ease",
      transform: "rotate(-90deg)",
    },
    "& .title": {
      flex: 1,
      minWidth: 0,
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
    "& .dot": {
      width: "6px",
      height: "6px",
      flexShrink: 0,
      marginLeft: "2px",
      borderRadius: "50%",
      background: "var(--md-sys-color-on-surface)",
    },
    "& .line": {
      flex: 1,
      minWidth: "12px",
      height: "1px",
      marginLeft: "6px",
      background: "color-mix(in srgb, var(--md-sys-color-outline-variant) 70%, transparent)",
      transition: "background 0.12s",
    },
    "& .add": {
      display: "grid",
      placeItems: "center",
      width: "22px",
      height: "22px",
      flexShrink: 0,
      marginLeft: "2px",
      border: "none",
      borderRadius: "6px",
      cursor: "pointer",
      color: "inherit",
      background: "transparent",
      opacity: 0,
      transition: "opacity 0.12s, background 0.12s",
      _hover: { background: "color-mix(in srgb, var(--md-sys-color-on-surface) 10%, transparent)" },
    },

    "&:is(:hover, :focus-within)": {
      color: "var(--md-sys-color-on-surface)",
      "& .add": { opacity: 1 },
      "& .line": { background: "var(--md-sys-color-outline-variant)" },
    },
  },
  variants: {
    open: {
      true: {
        "& .chev": { transform: "none" },
      },
    },
  },
});

/**
 * Server channel entry
 */
function Entry(
  props: { channel: Channel; active: boolean; currentId?: string } & Pick<Props, "menuGenerator">,
) {
  const state = useState();
  const voice = useVoice();
  const { openModal, showError } = useModals();

  const canEditChannel = createMemo(() =>
    (["ManageChannel", "ManagePermissions", "ManageWebhooks"] as const).some(
      (perm) => props.channel.server?.havePermission(perm),
    ),
  );

  const canInvite = createMemo(() =>
    props.channel.server?.havePermission("InviteOthers"),
  );

  const client = useClient();
  const alertState = createMemo(
    () => props.channel.isVoice ? voiceUnread(client, props.channel) :
      !props.active &&
      props.channel.unread &&
      (props.channel.mentions?.size || true),
  );

  const inCall = () => props.channel.id === voice.channel()?.id;


  const { t } = useLingui();

  const meta = () => channelMetaFor(props.channel.serverId)?.[props.channel.id];

  const typeName = () => {
    if (props.channel.isVoice) return t`Voice channel`;
    if (meta()?.kind === "media") return t`Media channel`;
    if (meta()?.kind === "link") return t`Link channel`;
    return t`Text channel`;
  };

  /** Small tooltip on the row's icons: which channel this is, and what kind */
  const iconTip = () =>
    // a voice channel with people in it opens its hover card instead
    props.channel.isVoice && props.channel.voiceParticipants.size > 0
      ? {}
      : { tooltip: { placement: "top" as const, content: `${props.channel.name} · ${typeName()}` } };

  // a color picked without an extra icon goes on the channel's own icon
  const ownIconColor = () =>
    meta()?.color && !meta()?.icon && !props.channel.icon && !inCall() ? { color: meta()!.color } : undefined;

  const locked = () => {
    const channel = props.channel;
    if (!channel.server) return false;
    const restricted = (bit: bigint) =>
      !!((channel.defaultPermissions?.d ?? 0n) & bit) ||
      !((BigInt(channel.server!.defaultPermissions) | (channel.defaultPermissions?.a ?? 0n)) & bit);
    return restricted(BigInt(Permission.ViewChannel)) ||
      (channel.isVoice && (restricted(BigInt(Permission.Connect)) || !channel.havePermission("Connect")));
  };

  // drop someone here to move them in (or invite them if they aren't in voice)
  const droppable = () => {
    const dragged = draggedUser();
    return (
      props.channel.isVoice &&
      !!dragged &&
      dragged.serverId === props.channel.serverId &&
      dragged.sourceChannelId !== props.channel.id &&
      props.channel.havePermission("Connect") &&
      canMoveMembers(props.channel.server)
    );
  };
  const [over, setOver] = createSignal(false);
  const [note, setNote] = createSignal<string>();
  let noteTimer: ReturnType<typeof setTimeout> | undefined;
  const flash = (text: string) => {
    setNote(text);
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => setNote(), 2400);
  };
  onCleanup(() => clearTimeout(noteTimer));

  async function onDrop(event: DragEvent) {
    const dragged = draggedUser();
    if (!dragged || !droppable() || !isUserDrag(event)) return;
    event.preventDefault();
    setOver(false);
    endUserDrag();
    const name = dragged.name;
    try {
      if (dragged.sourceChannelId && dragged.id === client().user?.id) {
        await voice.connect(props.channel);
        return;
      }
      const result = await moveOrInvite(
        client(),
        props.channel,
        dragged.id,
        t`Come hang out with us in voice:`,
        dragged.sourceChannelId,
      );
      flash(
        result === "moved"
          ? t`Moved ${name}`
          : result === "invited"
            ? t`Invited ${name} to join`
            : t`${name} is already here`,
      );
    } catch {
      flash(t`Couldn't move ${name} here`);
    }
  }

  const attentionState = createMemo(() =>
    props.active
      ? "selected"
      : inCall()
        ? "active"
        : state.notifications.isChannelMuted(props.channel)
          ? "muted"
          : props.channel.unread
            ? "active"
            : "normal",
  );

  return (
    <div
      class={dropZone}
      data-drop={droppable() ? "" : undefined}
      data-over={droppable() && over() ? "" : undefined}
      onDragOver={(event) => {
        if (!droppable() || !isUserDrag(event)) return;
        // The layout and document file collector otherwise overwrite "move".
        event.stopPropagation();
        event.preventDefault();
        if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
        setOver(true);
      }}
      onDragLeave={(event) => {
        const next = event.relatedTarget as Node | null;
        if (!next || !(event.currentTarget as HTMLElement).contains(next)) setOver(false);
      }}
      onDrop={onDrop}
    >
    <a
      href={`/server/${props.channel.serverId}/channel/${props.channel.id}`}
      aria-current={props.active ? "page" : undefined}
      onClick={(e) => {
        const meta = channelMetaFor(props.channel.serverId)?.[props.channel.id];
        if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
        if (props.channel.isVoice && meta?.kind !== "link" && !inCall() &&
            props.channel.havePermission("Connect") && !props.channel.mature && !props.channel.server?.mature) {
          void voice.connect(props.channel).catch(showError);
        }
        if (meta?.kind === "link" && meta.url) {
          e.preventDefault();
          try {
            const url = new URL(meta.url);
            if (state.linkSafety.isTrusted(url)) {
              window.open(meta.url, "_blank", "noopener,noreferrer");
            } else {
              openModal({
                type: "link_warning",
                url,
                display: url.toString(),
              });
            }
          } catch {
            window.open(meta.url, "_blank", "noopener,noreferrer");
          }
        }
      }}
    >
      <div class={channelStack}>
        <div
          class={`chrow ${channelRow}`}
          data-state={
            inCall() && !props.active && !props.channel.unread
              ? "normal"
              : attentionState()
          }
          data-call={inCall() ? "" : undefined}
          use:floating={{
            ...props.menuGenerator(props.channel),
            // voice with people in it: who's there and what they're doing
            ...(props.channel.isVoice && props.channel.voiceParticipants.size > 0
              ? {
                  tooltip: {
                    placement: "right" as const,
                    content: () => <VoiceHoverCard channel={props.channel} />,
                    aria: props.channel.name ?? "",
                  },
                }
              : {}),
          }}
        >
          <span class="icon" style={ownIconColor()} use:floating={iconTip()}>
            <Switch fallback={
              <Symbol size={20}>{props.channel.isVoice ? "volume_up" :
                meta()?.kind === "media" ? "photo_library" : meta()?.kind === "link" ? "link" : "tag"}</Symbol>
            }>
              <Match when={locked() && props.channel.isVoice}><LockedVoiceChannelIcon size={20} /></Match>
              <Match when={locked() && meta()?.kind === "link"}><LockedLinkChannelIcon size={20} /></Match>
              <Match when={locked()}><LockedTextChannelIcon size={20} /></Match>
            </Switch>
          </span>
          <Show when={meta()?.icon || props.channel.icon}>
            <span class="custom-channel-icon" style={{ color: meta()?.color ?? "inherit" }} use:floating={iconTip()}>
              <Show when={meta()?.icon} fallback={<ChannelIcon src={props.channel.iconURL} />}>
                {(ic) => ic().startsWith("emoji:") ? ic().slice(6) : <Symbol size={17}>{ic()}</Symbol>}
              </Show>
            </span>
          </Show>
          <span class="name">
            <span class={nameWithLock}>
              <OverflowingText>
                <TextWithEmoji content={props.channel.name!} />
              </OverflowingText>
            </span>
          </span>
          <Show when={props.channel.isVoice && props.channel.voiceParticipants.size > 0}>
            <VoiceTime channel={props.channel} />
          </Show>
          <Show when={props.channel.isVoice && props.channel.voiceLimit}>
            <SeatCount used={props.channel.voiceParticipants.size} limit={props.channel.voiceLimit!} />
          </Show>
          <Show when={alertState()}>
            <span class="alert">
              <Unreads
                count={typeof alertState() === "number" ? (alertState() as number) : 0}
                size={typeof alertState() === "number" ? "0.85rem" : "0.4rem"}
                unread
              />
            </span>
          </Show>
          <span class="actions" onClick={(e) => e.stopPropagation()}>
              <Show when={canInvite()}>
                <a
                  use:floating={{
                    tooltip: { placement: "top", content: "Create Invite" },
                  }}
                  onClick={(e) => {
                    e.preventDefault();
                    openModal({
                      type: "create_invite",
                      channel: props.channel,
                    });
                  }}
                >
                  <Symbol size={16} fill>
                    person_add
                  </Symbol>
                </a>
              </Show>

              <Show when={canEditChannel()}>
                <a
                  use:floating={{
                    tooltip: { placement: "top", content: "Edit Channel" },
                  }}
                  onClick={(e) => {
                    e.preventDefault();
                    openModal({
                      type: "settings",
                      config: "channel",
                      context: props.channel,
                    });
                  }}
                >
                  <Symbol size={16} fill>
                    settings
                  </Symbol>
                </a>
              </Show>
          </span>
        </div>
      </div>
    </a>
      <VoiceChannelPreview channel={props.channel} />
      <Show when={props.channel.type === "TextChannel"}>
        <Show when={meta()?.kind === "media" && props.currentId === props.channel.id}>
          <MediaPostRow parent={props.channel} />
        </Show>
        <ThreadRows parent={props.channel} currentId={props.currentId} />
      </Show>
      <Show when={note()}>
        <div class="note">{note()}</div>
      </Show>
    </div>
  );
}

/**
 * Channel row: compact, like the settings sidebar
 */
const channelStack = css({
  display: "flex",
  flexDirection: "column",
  gap: "2px",
});

const channelRow = css({
  position: "relative",
  display: "flex",
  alignItems: "center",
  gap: "8px",
  height: "34px",
  margin: "0 8px",
  padding: "0 8px",
  borderRadius: "7px",
  cursor: "pointer",
  userSelect: "none",
  fontSize: "15px",
  fontWeight: 500,
  color: "var(--gangio-nav-label)",
  fill: "currentColor",
  transition: "background var(--transitions-fast), color var(--transitions-fast)",

  "& .icon": {
    display: "grid",
    placeItems: "center",
    width: "20px",
    flexShrink: 0,
    opacity: 0.9,
  },
  "& .name": { flex: 1, minWidth: 0 },
  "& .alert": { display: "flex", flexShrink: 0 },
  "& .actions": {
    display: "none",
    alignItems: "center",
    gap: "2px",
    flexShrink: 0,
    "& > a": {
      display: "grid",
      placeItems: "center",
      width: "24px",
      height: "24px",
      borderRadius: "6px",
      color: "var(--md-sys-color-on-surface-variant)",
      _hover: {
        color: "var(--md-sys-color-on-surface)",
        background: "color-mix(in srgb, var(--md-sys-color-on-surface) 10%, transparent)",
      },
    },
  },

  _hover: {
    color: "var(--md-sys-color-on-surface)",
    background: "var(--gangio-row-hover)",
    "& .actions": { display: "flex" },
    "& .alert": { display: "none" },
  },

  // unread: brighter name and a small marker on the left edge
  "&[data-state=active]": {
    color: "var(--md-sys-color-on-surface)",
    "& .icon": { opacity: 1 },
    "&::before": {
      content: '""',
      position: "absolute",
      left: "-8px",
      top: "50%",
      width: "4px",
      height: "8px",
      marginTop: "-4px",
      borderRadius: "0 4px 4px 0",
      background: "var(--md-sys-color-on-surface)",
    },
  },
  "&[data-state=muted]": {
    color: "var(--md-sys-color-outline-variant)",
  },
  // selected: a calm grey fill, not a coloured block
  "&[data-state=selected]": {
    color: "var(--md-sys-color-on-surface)",
    background: "var(--gangio-row-selected)",
    "& .icon": { opacity: 1 },
  },
  "&[data-call] .icon": {
    color: "var(--brand-presence-online)",
    opacity: 1,
  },
  "&[data-call][data-state=selected] .icon": {
    color: "inherit",
  },
});

/**
 * Voice channel drop target while someone is being dragged
 */
const dropZone = css({
  position: "relative",
  borderRadius: "var(--borderRadius-lg)",
  outline: "2px solid transparent",
  outlineOffset: "-2px",
  transition: "outline-color 0.18s ease, background 0.18s ease, transform 0.18s cubic-bezier(.34,1.56,.64,1)",

  "&[data-drop]": {
    outline: "2px dashed color-mix(in srgb, var(--md-sys-color-primary) 45%, transparent)",
  },

  "&[data-over]": {
    outline: "2px solid var(--md-sys-color-primary)",
    background: "color-mix(in srgb, var(--md-sys-color-primary) 14%, transparent)",
    transform: "scale(1.02)",
  },

  "& .note": {
    padding: "2px 14px 6px",
    fontSize: "12px",
    fontWeight: 600,
    color: "var(--md-sys-color-primary)",
    animation: "gangioNoteIn 0.25s ease",
  },
});

const nameWithLock = css({
  display: "flex",
  alignItems: "center",
  gap: "4px",
  minWidth: 0,

  "& .lock": {
    display: "inline-grid",
    flexShrink: 0,
    color: "var(--md-sys-color-on-surface-variant)",
  },
});

/**
 * Channel icon styling
 */
const ChannelIcon = styled("img", {
  base: {
    width: "16px",
    height: "16px",
    objectFit: "contain",
  },
});

/**
 * Open threads under their channel, hooked on with a little corner line
 */
function MediaPostRow(props: {parent: Channel}) {
  const [params] = useSearchParams();
  const client = useClient();
  const post = createMemo(() => {
    if (typeof params.post !== "string") return;
    const message = client().messages.get(params.post);
    return message?.channelId === props.parent.id && message.attachments?.length ? message : undefined;
  });
  return <Show when={post()}>{msg =>
    <div class={threadList}>
      <a class="thread" data-active="true" href={props.parent.path + "?post=" + msg().id}>
        <span class="hook" />
        <span class="name">{msg().content?.split("\n")[0] || msg().attachments?.[0]?.filename}</span>
      </a>
    </div>
  }</Show>;
}

function ThreadRows(props: { parent: Channel; currentId?: string }) {
  const client = useClient();
  const threads = createMemo(() =>
    threadsOf(props.parent, true, client()).filter((c) => !threadInfo(c)!.closed || c.id === props.currentId),
  );
  return (
    <Show when={threads().length}>
      <div class={threadList}>
        <For each={threads()}>
          {(thread) => (
            <a
              href={`/server/${props.parent.serverId}/channel/${thread.id}`}
              class="thread"
              data-active={thread.id === props.currentId ? "" : undefined}
              data-unread={thread.unread && thread.id !== props.currentId ? "" : undefined}
            >
              <span class="hook" />
              <span class="name">{thread.name}</span>
              <Show when={threadInfo(thread)?.private}>
                <Symbol size={14}>lock</Symbol>
              </Show>
            </a>
          )}
        </For>
      </div>
    </Show>
  );
}

const threadList = css({
  display: "flex",
  flexDirection: "column",
  gap: "2px",
  margin: "0 8px 2px 26px",
  "& .thread": {
    position: "relative",
    display: "flex",
    alignItems: "center",
    height: "32px",
    paddingLeft: "22px",
    paddingRight: "8px",
    borderRadius: "7px",
    fontSize: "14px",
    fontWeight: 500,
    textDecoration: "none",
    color: "var(--md-sys-color-on-surface-variant)",
    transition: "background 0.12s, color 0.12s",
    _hover: { color: "var(--md-sys-color-on-surface)", background: "var(--gangio-row-hover)" },
  },
  "& .thread[data-active]": {
    color: "var(--md-sys-color-on-surface)",
    fontWeight: 700,
    background: "var(--gangio-row-selected)",
  },
  "& .thread[data-unread]": { color: "var(--md-sys-color-on-surface)", fontWeight: 700 },
  // the corner that hooks each thread onto its channel
  "& .hook": {
    position: "absolute",
    left: "4px",
    top: "-6px",
    width: "12px",
    height: "22px",
    borderLeft: "1.5px solid color-mix(in srgb, var(--md-sys-color-on-surface) 30%, transparent)",
    borderBottom: "1.5px solid color-mix(in srgb, var(--md-sys-color-on-surface) 30%, transparent)",
    borderBottomLeftRadius: "6px",
    pointerEvents: "none",
  },
  "& .name": { flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
});
