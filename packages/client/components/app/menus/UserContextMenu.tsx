import { For, JSX, Match, Show, Switch } from "solid-js";

import { Trans } from "@lingui-solid/solid/macro";
import { useNavigate } from "@solidjs/router";
import {
  Channel,
  Message,
  PublicBot,
  ServerMember,
  User,
  UserPermission,
} from "stoat.js";

import { useClient } from "@revolt/client";
import { useModals } from "@revolt/modal";
import { useSmartParams } from "@revolt/routing";
import { useState } from "@revolt/state";
import { Slider, Text } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import MdAddCircleOutline from "@material-design-icons/svg/outlined/add_circle_outline.svg?component-solid";
import MdAdminPanelSettings from "@material-design-icons/svg/outlined/admin_panel_settings.svg?component-solid";
import MdAlternateEmail from "@material-design-icons/svg/outlined/alternate_email.svg?component-solid";
import MdAssignmentInd from "@material-design-icons/svg/outlined/assignment_ind.svg?component-solid";
import MdPin from "@material-design-icons/svg/outlined/push_pin.svg?component-solid";
import MdBadge from "@material-design-icons/svg/outlined/badge.svg?component-solid";
import MdBlock from "@material-design-icons/svg/outlined/block.svg?component-solid";
import MdCancel from "@material-design-icons/svg/outlined/cancel.svg?component-solid";
import MdChat from "@material-design-icons/svg/outlined/chat.svg?component-solid";
import MdClose from "@material-design-icons/svg/outlined/close.svg?component-solid";
import MdDoNotDisturbOn from "@material-design-icons/svg/outlined/do_not_disturb_on.svg?component-solid";
import MdFace from "@material-design-icons/svg/outlined/face.svg?component-solid";
import MdMicOff from "@material-design-icons/svg/outlined/mic_off.svg?component-solid";
import MdPersonAddAlt from "@material-design-icons/svg/outlined/person_add_alt.svg?component-solid";
import MdPersonRemove from "@material-design-icons/svg/outlined/person_remove.svg?component-solid";
import MdTimer from "@material-design-icons/svg/outlined/timer.svg?component-solid";
import MdReport from "@material-design-icons/svg/outlined/report.svg?component-solid";

import MdChecked from "@material-symbols/svg-400/outlined/check_box.svg?component-solid";
import MdUnchecked from "@material-symbols/svg-400/outlined/check_box_outline_blank.svg?component-solid";

import {
  ContextMenu,
  ContextMenuButton,
  ContextMenuDivider,
  ContextMenuSubMenu,
} from "./ContextMenu";
import { canMoveMembers, moveOrInvite, voiceChannelOf } from "@revolt/common/lib/voiceMove";
import { dmDialog } from "./dmDialog";
import { NotificationContextMenu } from "./shared/NotificationContextMenu";

/**
 * Context menu for users
 */
export function UserContextMenu(props: {
  user: User;
  channel?: Channel;
  member?: ServerMember;
  contextMessage?: Message;
  inVoice?: boolean;
  dmList?: boolean;
}) {
  // TODO: if we take serverId instead, we could dynamically fetch server member here
  // same for the floating menu I guess?
  const state = useState();
  const client = useClient();
  const navigate = useNavigate();
  const { openModal, showError } = useModals();

  // server context
  const params = useSmartParams();

  /**
   * Voice channels we can move this person to (they must already be in voice here)
   */
  const inServerVoice = () => {
    const server = props.member?.server;
    return (
      !!server &&
      !props.user.self &&
      canMoveMembers(server) &&
      !!voiceChannelOf(server, props.user.id)
    );
  };

  const moveTargets = () => {
    const server = props.member?.server;
    if (!server || !canMoveMembers(server)) return [];
    const current = voiceChannelOf(server, props.user.id);
    if (!current) return [];
    return server.orderedChannels
      .flatMap((category) => category.channels)
      .filter((channel) => channel.isVoice && channel.id !== current.id);
  };

  /**
   * Open direct message channel
   */
  function openDm() {
    props.user
      .openDM()
      .then((channel) => navigate(channel.path ?? `/channel/${channel.id}`));
  }

  /**
   * Open the gift window in a DM with this user
   */
  function sendGift() {
    props.user
      .openDM()
      .then((channel) => openModal({ type: "send_gift", user: props.user, channel }))
      .catch(showError);
  }

  /**
   * Delete channel
   */
  function closeDm() {
    openModal({
      type: "delete_channel",
      channel: props.channel!,
    });
  }

  /**
   * Mention the user
   */
  function mention() {
    if (!state.draft._setNodeReplacement) return;
    state.draft._setNodeReplacement([props.user.toString()]);
  }

  /**
   * Edit server identity for user
   */
  function editIdentity() {
    openModal({
      type: "server_identity",
      member: props.member!,
    });
  }

  /**
   * Report the user
   */
  function reportUser() {
    openModal({
      type: "report_content",
      target: props.user!,
      client: client(),
      contextMessage: props.contextMessage,
    });
  }

  /**
   * Edit this user's roles
   */
  function editRoles() {
    openModal({
      type: "user_profile_roles",
      member: props.member!,
    });
  }

  /**
   * Kick the member
   */
  function kickMember() {
    openModal({
      type: "kick_member",
      member: props.member!,
    });
  }

  /**
   * Ban the member
   */
  function timeoutMember() {
    openModal({
      type: "timeout_member",
      member: props.member!,
    });
  }

  function banMember() {
    openModal({
      type: "ban_member",
      member: props.member!,
    });
  }

  /**
   * Ban the user
   */
  function banUser() {
    openModal({
      type: "ban_non_member",
      user: props.user!,
      server: client().servers.get(params().serverId!)!,
    });
  }

  /**
   * Add friend
   */
  function addFriend() {
    props.user.addFriend();
  }

  /**
   * Remove friend
   */
  function removeFriend() {
    props.user.removeFriend();
  }

  /**
   * Block user
   */
  function blockUser() {
    props.user.blockUser();
  }

  /**
   * Unblock user
   */
  function unblockUser() {
    props.user.unblockUser();
  }

  /**
   * Open user in Stoat Admin Panel
   */
  function openAdminPanel() {
    window.open(
      `https://old-admin.stoatinternal.com/panel/inspect/user/${props.user.id}`,
      "_blank",
    );
  }

  /**
   * Copy user id to clipboard
   */
  function copyId() {
    navigator.clipboard.writeText(props.user.id);
  }

  function inviteBot() {
    client()
      // TODO: add a helper to stoat.js for this
      .api.get(`/bots/${props.user.id as ""}/invite`)
      .then((invite) => new PublicBot(client(), invite))
      .then((invite) => openModal({ type: "add_bot", invite }))
      .catch(showError);
  }

  const actions = () => (
    <>
      <Show when={props.inVoice && !props.user.self}>
        <ContextMenuButton
          onMouseDown={(e) => e.stopImmediatePropagation()}
          onClick={(e) => e.stopImmediatePropagation()}
        >
          <Text class="label">
            <Trans>Volume</Trans>
          </Text>
          <Slider
            min={0}
            max={3}
            step={0.1}
            value={state.voice.getUserVolume(props.user.id)}
            onInput={(event) =>
              state.voice.setUserVolume(
                props.user.id,
                event.currentTarget.value,
              )
            }
            labelFormatter={(label) => (label * 100).toFixed(0) + "%"}
          />
        </ContextMenuButton>
        <ContextMenuButton
          icon={MdMicOff}
          onClick={() =>
            state.voice.setUserMuted(
              props.user.id,
              !state.voice.getUserMuted(props.user.id),
            )
          }
          actionSymbol={
            state.voice.getUserMuted(props.user.id) ? MdChecked : MdUnchecked
          }
        >
          <Trans>Mute</Trans>
        </ContextMenuButton>

        <ContextMenuDivider />
      </Show>

      <Show when={inServerVoice()}>
        <Show when={moveTargets().length}>
        <ContextMenuSubMenu
          icon={<Symbol size={16}>move_down</Symbol>}
          buttonContent={<Trans>Move to</Trans>}
        >
          <For each={moveTargets()}>
            {(channel) => (
              <ContextMenuButton
                icon={
                  <Symbol size={16}>
                    {channel.havePermission("Connect") ? "headset_mic" : "lock"}
                  </Symbol>
                }
                onClick={() =>
                  moveOrInvite(client(), channel, props.user.id, "").catch(showError)
                }
              >
                {channel.name}
              </ContextMenuButton>
            )}
          </For>
        </ContextMenuSubMenu>
        </Show>
        <ContextMenuButton
          icon={<Symbol size={16}>call_end</Symbol>}
          destructive
          onClick={() =>
            client()
              .api.patch(
                `/servers/${props.member!.id.server as ""}/members/${props.user.id as ""}`,
                { remove: ["VoiceChannel" as never] },
              )
              .catch(showError)
          }
        >
          <Trans>Disconnect from voice</Trans>
        </ContextMenuButton>
        <ContextMenuDivider />
      </Show>

      <Show when={!props.dmList}>
      <ContextMenuButton
        icon={<Symbol size={18}>account_circle</Symbol>}
        onClick={() => openModal({ type: "user_profile", user: props.user })}
      >
        <Trans>View profile</Trans>
      </ContextMenuButton>
      <Show when={props.channel?.type === "DirectMessage"}>
        <ContextMenuButton icon={MdClose} onClick={closeDm}>
          <Trans>Close chat</Trans>
        </ContextMenuButton>
      </Show>
      </Show>
      <Show when={props.channel?.type === "TextChannel"}>
        <ContextMenuButton icon={MdAlternateEmail} onClick={mention}>
          <Trans>Mention</Trans>
        </ContextMenuButton>
      </Show>

      <Show when={props.user.bot && !props.user.self}>
        <ContextMenuButton icon={MdAssignmentInd} onClick={inviteBot}>
          <Trans>Invite bot to server</Trans>
        </ContextMenuButton>
        <ContextMenuDivider />
      </Show>

      <Show
        when={
          !props.user.bot &&
          !props.user.self &&
          (props.user.permission & UserPermission.SendMessage) !== 0
        }
      >
        <Show when={!props.dmList}><ContextMenuButton icon={MdChat} onClick={openDm}>
          <Trans>Message</Trans>
        </ContextMenuButton></Show>
        <ContextMenuButton icon={<Symbol size={16}>redeem</Symbol>} onClick={sendGift}>
          <Trans>Send a gift</Trans>
        </ContextMenuButton>
      </Show>
      <Show when={!props.user.self}>
        {/* TODO: #286 show profile / message */}
        <Show when={props.user.relationship === "None" && !props.user.bot}>
          <ContextMenuButton icon={MdPersonAddAlt} onClick={addFriend}>
            <Trans>Add friend</Trans>
          </ContextMenuButton>
        </Show>
        <Show when={props.user.relationship === "Friend"}>
          <ContextMenuButton icon={MdPersonRemove} onClick={removeFriend}>
            <Trans>Remove friend</Trans>
          </ContextMenuButton>
        </Show>
        <Show when={props.user.relationship === "Incoming"}>
          <ContextMenuButton icon={MdPersonAddAlt} onClick={addFriend}>
            <Trans>Accept friend request</Trans>
          </ContextMenuButton>
        </Show>
        <Show when={props.user.relationship === "Incoming"}>
          <ContextMenuButton icon={MdCancel} onClick={removeFriend}>
            <Trans>Reject friend request</Trans>
          </ContextMenuButton>
        </Show>
        <Show when={props.user.relationship === "Outgoing"}>
          <ContextMenuButton icon={MdCancel} onClick={removeFriend}>
            <Trans>Cancel friend request</Trans>
          </ContextMenuButton>
        </Show>
      </Show>

      <Show
        when={
          props.user.relationship === "Friend" ||
          (props.channel &&
            (props.channel.type === "DirectMessage" ||
              props.channel.type === "TextChannel"))
        }
      >
        <ContextMenuDivider />
      </Show>

      <Show when={!props.dmList && props.channel?.type === "DirectMessage"}>
        <NotificationContextMenu channel={props.channel!} />
        <ContextMenuDivider />
      </Show>

      <Show
        when={
          props.member &&
          (props.user.self
            ? props.member!.server!.havePermission("ChangeNickname") ||
              props.member!.server!.havePermission("ChangeAvatar")
            : (props.member!.server!.havePermission("ManageNicknames") ||
                props.member!.server!.havePermission("RemoveAvatars")) &&
              props.member!.inferiorTo(props.member!.server!.member!))
        }
      >
        <ContextMenuButton icon={MdFace} onClick={editIdentity}>
          <Switch fallback={<Trans>Edit identity</Trans>}>
            <Match when={props.user.self}>
              <Trans>Edit your identity</Trans>
            </Match>
          </Switch>
        </ContextMenuButton>
      </Show>

      <Show when={props.member}>
        <Show
          when={
            props.member?.server?.owner?.self ||
            (props.member?.server?.havePermission("AssignRoles") &&
              props.member.inferiorTo(props.member.server.member!))
          }
        >
          <ContextMenuButton icon={MdAssignmentInd} onClick={editRoles}>
            <Trans>Edit roles</Trans>
          </ContextMenuButton>
        </Show>
        <Show
          when={
            !props.user.self &&
            !props.user.bot &&
            props.member?.server?.havePermission("TimeoutMembers") &&
            props.member.inferiorTo(props.member.server.member!)
          }
        >
          <ContextMenuButton icon={MdTimer} onClick={timeoutMember} destructive>
            <Show
              when={(props.member?.timeout?.getTime() ?? 0) > Date.now()}
              fallback={<Trans>Time out member</Trans>}
            >
              <Trans>Change timeout</Trans>
            </Show>
          </ContextMenuButton>
        </Show>
        <Show
          when={
            !props.user.self &&
            props.member?.server?.havePermission("KickMembers") &&
            props.member.inferiorTo(props.member.server.member!)
          }
        >
          <ContextMenuButton
            icon={MdPersonRemove}
            onClick={kickMember}
            destructive
          >
            <Trans>Kick member</Trans>
          </ContextMenuButton>
        </Show>
        <Show
          when={
            !props.user.self &&
            props.member?.server?.havePermission("BanMembers") &&
            props.member.inferiorTo(props.member.server.member!)
          }
        >
          <ContextMenuButton
            icon={MdDoNotDisturbOn}
            onClick={banMember}
            destructive
          >
            <Trans>Ban member</Trans>
          </ContextMenuButton>
        </Show>
      </Show>

      <Show
        when={
          !props.user.self &&
          props.member?.server?.havePermission("BanMembers") &&
          params().serverId &&
          !props.member
        }
      >
        <ContextMenuButton
          icon={MdDoNotDisturbOn}
          onClick={banUser}
          destructive
        >
          <Trans>Ban user</Trans>
        </ContextMenuButton>
      </Show>

      <ContextMenuDivider />
      <Show when={!props.user.self}>
        <Show when={props.user.relationship !== "Blocked"}>
          <ContextMenuButton icon={MdBlock} onClick={blockUser} destructive>
            <Trans>Block user</Trans>
          </ContextMenuButton>
        </Show>
        <Show when={props.user.relationship === "Blocked"}>
          <ContextMenuButton icon={MdAddCircleOutline} onClick={unblockUser}>
            <Trans>Unblock user</Trans>
          </ContextMenuButton>
        </Show>
        <ContextMenuButton icon={MdReport} onClick={reportUser} destructive>
          <Trans>Report user</Trans>
        </ContextMenuButton>
      </Show>
      <Show
        when={
          state.settings.getValue("advanced:admin_panel") ||
          state.settings.getValue("advanced:copy_id")
        }
      >
        <ContextMenuDivider />
      </Show>

      <Show when={state.settings.getValue("advanced:admin_panel")}>
        <ContextMenuButton icon={MdAdminPanelSettings} onClick={openAdminPanel}>
          <Trans>Admin Panel</Trans>
        </ContextMenuButton>
      </Show>
      <Show when={!props.dmList && state.settings.getValue("advanced:copy_id")}>
        <ContextMenuButton icon={MdBadge} onClick={copyId}>
          <Trans>Copy user ID</Trans>
        </ContextMenuButton>
      </Show>
    </>
  );

  const dm = props.channel;
  if (!props.dmList || !dm) return <ContextMenu class="UserContextMenu">{actions()}</ContextMenu>;
  const user = props.user;
  const icon = (name: string) => <Symbol size={18}>{name}</Symbol>;
  const prompt = (kind: "note" | "delete") =>
    dmDialog(kind, dm, user, client().user!.id, state.auth.getSession()?.token, () => client().user?.id);
  return (
    <ContextMenu class="UserContextMenu">
      <ContextMenuButton icon={icon("person")} onClick={() => openModal({type:"user_profile",user})}>View profile</ContextMenuButton>
      <ContextMenuButton icon={icon("edit_note")} onClick={() => prompt("note")}>Add or edit note</ContextMenuButton>
      <ContextMenuSubMenu buttonContent="User actions" icon={icon("more_horiz")}>{actions()}</ContextMenuSubMenu>
      <ContextMenuDivider />
      <ContextMenuButton icon={MdPin} onClick={() => state.ordering.toggleDM(dm.id)}>{state.ordering.isPinnedDM(dm.id) ? "Unpin DM" : "Pin DM"}</ContextMenuButton>
      <ContextMenuDivider />
      <ContextMenuButton destructive icon={icon("delete")} onClick={() => prompt("delete")}>Delete my messages</ContextMenuButton>
      <ContextMenuButton destructive icon={MdClose} onClick={closeDm}>Close DM</ContextMenuButton>
      <ContextMenuDivider />
      <ContextMenuButton icon={MdBadge} onClick={copyId}>Copy user ID</ContextMenuButton>
      <ContextMenuButton icon={icon("tag")} onClick={() => navigator.clipboard.writeText(dm.id).catch(showError)}>Copy channel ID</ContextMenuButton>
      <ContextMenuDivider />
      <NotificationContextMenu channel={dm} dmName={user.username} />
    </ContextMenu>
  );
}

/**
 * Provide floating user menus on this element
 * @param user User
 * @param member Server Member
 */
export function floatingUserMenus(
  user: User,
  member?: ServerMember,
  contextMessage?: Message,
): JSX.Directives["floating"] & object {
  return {
    userCard: {
      user,
      member,
      // we could use message to display masquerade info in user card
    },
    /**
     * Build user context menu
     */
    contextMenu() {
      return (
        <UserContextMenu
          user={user}
          member={member}
          contextMessage={contextMessage}
          channel={contextMessage?.channel}
        />
      );
    },
  };
}

export function floatingUserMenusFromMessage(message: Message) {
  return message.author
    ? floatingUserMenus(message.author!, message.member, message)
    : {}; // TODO: webhook menu
}
