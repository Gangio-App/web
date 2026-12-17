import { For, JSX, Match, Switch } from "solid-js";

import { Trans } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { AvatarFrameSettings } from "@revolt/app/interface/settings/user/profile/AvatarFrameSettings";
import { BadgeSettings } from "@revolt/app/interface/settings/user/profile/BadgeSettings";
import { NameStyleSettings } from "@revolt/app/interface/settings/user/profile/NameStyleSettings";
import { TypingVibeSettings } from "@revolt/app/interface/vibes/TypingVibeSettings";
import { useClient } from "@revolt/client";
import { Avatar, Dialog, DialogProps } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { useModals } from "..";
import { Modals } from "../types";

/**
 * One profile customisation (frame, name style, typing vibe, server profiles) in its own window
 */
export function ProfileCustomizeModal(props: DialogProps & Modals & { type: "profile_customize" }) {
  const client = useClient();
  const { openModal } = useModals();

  const title = (): JSX.Element => {
    switch (props.section) {
      case "frame":
        return <Trans>Avatar frame</Trans>;
      case "name":
        return <Trans>Name style</Trans>;
      case "vibe":
        return <Trans>Typing Vibe</Trans>;
      case "servers":
        return <Trans>Server profiles</Trans>;
      case "badges":
        return <Trans>Customize your badges</Trans>;
    }
  };

  return (
    <Dialog show={props.show} onClose={props.onClose} title={title()} minWidth={props.section === "badges" ? 660 : 560}>
      <Body>
        <Switch>
          <Match when={props.section === "frame"}>
            <AvatarFrameSettings />
          </Match>
          <Match when={props.section === "name"}>
            <NameStyleSettings />
          </Match>
          <Match when={props.section === "vibe"}>
            <TypingVibeSettings />
          </Match>
          <Match when={props.section === "badges"}>
            <BadgeSettings />
          </Match>
          <Match when={props.section === "servers"}>
            <p class="lead">
              <Trans>Use a different name and avatar in each server.</Trans>
            </p>
            <div class="list">
              <For each={client().servers.toList()}>
                {(server) => (
                  <button
                    type="button"
                    onClick={() => openModal({ type: "server_identity", member: server.member! })}
                  >
                    <Avatar src={server.animatedIconURL} size={32} fallback={server.name} shape="rounded-square" />
                    <span>{server.name}</span>
                    <Symbol size={20}>chevron_right</Symbol>
                  </button>
                )}
              </For>
            </div>
          </Match>
        </Switch>
      </Body>
    </Dialog>
  );
}

const Body = styled("div", {
  base: {
    maxHeight: "70vh",
    overflowY: "auto",
    paddingRight: "4px",
    "& .lead": { margin: "0 0 12px", fontSize: "13px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .list": { display: "flex", flexDirection: "column", gap: "4px" },
    "& .list button": {
      display: "flex",
      alignItems: "center",
      gap: "12px",
      padding: "8px 10px",
      border: "none",
      borderRadius: "12px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "14px",
      fontWeight: 700,
      textAlign: "left",
      color: "var(--md-sys-color-on-surface)",
      background: "transparent",
      _hover: { background: "var(--md-sys-color-surface-container-high)" },
    },
    "& .list span": { flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
  },
});
