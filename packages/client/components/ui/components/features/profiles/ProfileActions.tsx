import { Show } from "solid-js";
import { Trans, useLingui } from "@lingui-solid/solid/macro";

import { useNavigate } from "@revolt/routing";
import { ServerMember, User, UserPermission } from "stoat.js";
import { styled } from "styled-system/jsx";
import { useState } from "@revolt/state";

import { UserContextMenu } from "@revolt/app";
import { useModals } from "@revolt/modal";

import MdCancel from "@material-design-icons/svg/filled/cancel.svg?component-solid";
import MdEdit from "@material-design-icons/svg/filled/edit.svg?component-solid";
import MdMoreVert from "@material-design-icons/svg/filled/more_vert.svg?component-solid";

import { Button, IconButton } from "../../design";
import { dismissFloatingElements } from "../../floating";
import { iconSize } from "../../utils";
import { Symbol } from "../../utils/Symbol";

/**
 * Actions shown on profile cards
 */
export function ProfileActions(props: {
  width: 2 | 3;

  user: User;
  member?: ServerMember;
}) {
  const { t } = useLingui();
  const navigate = useNavigate();
  const { openModal } = useModals();
  const dmError = () => t`Couldn't open a DM. They may only accept messages from friends.`;
  const state = useState();

  /**
   * Open direct message channel
   */
  function openDm() {
    props.user.openDM().then((channel) => {
      navigate(channel.path ?? `/channel/${channel.id}`);
      dismissFloatingElements();
    }).catch(() => {
      openModal({ type: "error2", error: new Error(dmError()) });
    });
  }

  /**
   * Open the gift window in a DM with this user
   */
  function openGift() {
    props.user
      .openDM()
      .then((channel) => {
        dismissFloatingElements();
        openModal({ type: "send_gift", user: props.user, channel });
      })
      .catch((err) => console.error("Failed to open DM:", err));
  }

  /**
   * Open edit menu
   */
  function openEdit() {
    if (props.member) {
      openModal({ type: "server_identity", member: props.member });
    } else {
      openModal({ type: "settings", config: "user" });
    }

    dismissFloatingElements();
  }

  return (
    <Actions width={props.width}>
      <Show when={props.user.relationship === "None" && !props.user.bot}>
        <Button onPress={() => props.user.addFriend()}>
          <Trans>Add Friend</Trans>
        </Button>
      </Show>
      <Show when={props.user.relationship === "Incoming"}>
        <Button onPress={() => props.user.addFriend()}>
          <Trans>Accept friend request</Trans>
        </Button>
        <IconButton onPress={() => props.user.removeFriend()}>
          <MdCancel />
        </IconButton>
      </Show>
      <Show when={props.user.relationship === "Outgoing"}>
        <Button onPress={() => props.user.removeFriend()}>
          <Trans>Cancel friend request</Trans>
        </Button>
      </Show>
      <Show
        when={
          !props.user.bot &&
          !props.user.self &&
          (props.user.permission & UserPermission.SendMessage) !== 0
        }
      >
        <Button onPress={openDm}>
          <Trans>Message</Trans>
        </Button>
        <span
          style={{ display: "inline-flex" }}
          use:floating={{ tooltip: { placement: "top", content: t`Send a gift` } }}
        >
          <IconButton onPress={openGift}>
            <Symbol size={20}>redeem</Symbol>
          </IconButton>
        </span>
      </Show>

      <Show
        when={
          props.member
            ? props.user.self
              ? props.member.server!.havePermission("ChangeNickname") ||
                props.member.server!.havePermission("ChangeAvatar")
              : (props.member.server!.havePermission("ManageNicknames") ||
                  props.member.server!.havePermission("RemoveAvatars")) &&
                props.member.inferiorTo(props.member!.server!.member!)
            : props.user.self
        }
      >
        <IconButton onPress={openEdit}>
          <MdEdit {...iconSize(16)} />
        </IconButton>
      </Show>

      <IconButton
        use:floating={{
          contextMenu: () => (
            <UserContextMenu user={props.user} member={props.member} />
          ),
          contextMenuHandler: "click",
        }}
      >
        <MdMoreVert />
      </IconButton>
    </Actions>
  );
}

const Actions = styled("div", {
  base: {
    display: "flex",
    gap: "var(--gap-md)",
    justifyContent: "flex-end",
  },
  variants: {
    width: {
      3: {
        gridColumn: "1 / 4",
      },
      2: {
        gridColumn: "1 / 3",
      },
    },
  },
});
