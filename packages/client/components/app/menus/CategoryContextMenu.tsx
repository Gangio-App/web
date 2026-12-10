import { For, Show } from "solid-js";

import { Trans } from "@lingui-solid/solid/macro";
import dayjs from "dayjs";
import type { API } from "stoat.js";
import { Channel, Server } from "stoat.js";

import { useModals } from "@revolt/modal";
import { useState } from "@revolt/state";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import {
  ContextMenu,
  ContextMenuButton,
  ContextMenuDivider,
  ContextMenuSubMenu,
} from "./ContextMenu";

export type CategoryData = Omit<API.Category, "channels"> & {
  channels: Channel[];
};

/**
 * Context menu for categories
 */
export function CategoryContextMenu(props: {
  server: Server;
  category: CategoryData;
}) {
  const state = useState();
  const { openModal } = useModals();

  const canManage = () => props.server.havePermission("ManageChannel");
  const hasUnread = () => props.category.channels.some((channel) => channel?.unread);
  const collapsed = () => !state.layout.getSectionState(props.category.id, true);
  const allMuted = () =>
    props.category.channels.length > 0 &&
    props.category.channels.every((channel) => state.notifications.isChannelMuted(channel));

  function markAsRead() {
    props.category.channels.filter((channel) => channel.unread).forEach((channel) => channel.ack());
  }

  function collapseAll() {
    for (const category of props.server.categories ?? []) {
      state.layout.setSectionState(category.id, false, true);
    }
  }

  function mute(minutes?: number) {
    const until = minutes ? +dayjs().add(minutes, "minutes") : undefined;
    for (const channel of props.category.channels) {
      state.notifications.setChannelMute(channel, { until });
    }
  }

  function unmute() {
    for (const channel of props.category.channels) {
      state.notifications.setChannelMute(channel, undefined);
    }
  }

  function openSettings(page?: string) {
    openModal({
      type: "settings",
      config: "category",
      context: { server: props.server, categoryId: props.category.id },
      page: page ?? (canManage() ? "overview" : "permissions"),
    });
  }

  return (
    <ContextMenu>
      <ContextMenuButton
        icon={<Symbol size={18}>mark_chat_read</Symbol>}

        style={{ opacity: hasUnread() ? 1 : 0.45, "pointer-events": hasUnread() ? undefined : "none" }}
        onClick={markAsRead}
      >
        <Trans>Mark as read</Trans>
      </ContextMenuButton>

      <ContextMenuDivider />

      <ContextMenuButton
        icon={<Symbol size={18}>unfold_less</Symbol>}
        actionIcon={<Symbol size={18}>{collapsed() ? "check_box" : "check_box_outline_blank"}</Symbol>}
        onClick={() => state.layout.toggleSectionState(props.category.id, true)}
      >
        <Trans>Collapse category</Trans>
      </ContextMenuButton>
      <ContextMenuButton icon={<Symbol size={18}>compress</Symbol>} onClick={collapseAll}>
        <Trans>Collapse all categories</Trans>
      </ContextMenuButton>

      <ContextMenuDivider />

      <Show
        when={!allMuted()}
        fallback={
          <ContextMenuButton icon={<Symbol size={18}>notifications_active</Symbol>} onClick={unmute}>
            <Trans>Unmute category</Trans>
          </ContextMenuButton>
        }
      >
        <ContextMenuSubMenu
          icon={<Symbol size={18}>notifications_off</Symbol>}
          buttonContent={<Trans>Mute category</Trans>}
        >
          <For
              each={
                [
                  [15, <Trans>For 15 minutes</Trans>],
                  [60, <Trans>For 1 hour</Trans>],
                  [180, <Trans>For 3 hours</Trans>],
                  [480, <Trans>For 8 hours</Trans>],
                  [1440, <Trans>For 24 hours</Trans>],
                  [undefined, <Trans>Until I turn it back on</Trans>],
                ] as const
              }
            >
              {([minutes, label]) => (
                <ContextMenuButton onClick={() => mute(minutes)} _titleCase={false}>
                  {label}
                </ContextMenuButton>
              )}
            </For>
        </ContextMenuSubMenu>
      </Show>

      <Show when={canManage() || props.server.havePermission("ManagePermissions")}>
        <ContextMenuDivider />
        <ContextMenuButton icon={<Symbol size={18}>settings</Symbol>} onClick={() => openSettings()}>
          <Trans>Edit category</Trans>
        </ContextMenuButton>
      </Show>
      <Show when={canManage()}>
        <ContextMenuButton
          icon={<Symbol size={18}>create_new_folder</Symbol>}
          onClick={() => openModal({ type: "create_category", server: props.server })}
        >
          <Trans>Create category</Trans>
        </ContextMenuButton>
        <ContextMenuButton
          icon={<Symbol size={18}>delete</Symbol>}
          destructive
          onClick={() => openModal({ type: "delete_category", server: props.server, categoryId: props.category.id })}
        >
          <Trans>Delete category</Trans>
        </ContextMenuButton>
      </Show>

      <Show when={state.settings.getValue("advanced:copy_id")}>
        <ContextMenuDivider />
        <ContextMenuButton
          icon={<Symbol size={18}>badge</Symbol>}
          onClick={() => navigator.clipboard.writeText(props.category.id)}
        >
          <Trans>Copy category ID</Trans>
        </ContextMenuButton>
      </Show>
    </ContextMenu>
  );
}
