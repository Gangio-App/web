import { Match, Show, Switch } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { useNavigate } from "@solidjs/router";
import { useMutation } from "@tanstack/solid-query";
import { ServerPublicInvite } from "stoat.js";
import { styled } from "styled-system/jsx";

import { inviteBgURL, perksFor } from "@revolt/common/lib/gangio";
import { Avatar, Dialog, DialogProps } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { useModals } from "..";
import { Modals } from "../types";

/**
 * Modal to join a server
 */
export function InviteModal(props: DialogProps & Modals & { type: "invite" }) {
  const { t } = useLingui();
  const navigate = useNavigate();
  const { showError } = useModals();

  const join = useMutation(() => ({
    mutationFn: () => (props.invite as ServerPublicInvite).join(),
    onSuccess(server) {
      navigate(server.path);
    },
    onError: showError,
  }));

  /** Boosted servers can set their own invite background; otherwise the banner */
  const inviteBackground = () => {
    if (!(props.invite instanceof ServerPublicInvite)) return undefined;
    const v = perksFor(props.invite.serverId)?.invite_bg_v;
    return v ? inviteBgURL(props.invite.serverId, v) : props.invite.serverBanner?.originalUrl;
  };

  const members = (count: number) => {
    const n = count.toLocaleString();
    return t`${n} members`;
  };

  const alreadyIn = () =>
    props.invite.type === "Server" &&
    !!(props.invite as ServerPublicInvite).server;

  return (
    <Dialog
      show={props.show}
      onClose={props.onClose}
      title={
        <Switch>
          <Match when={props.invite.type === "Server"}>
            <Header>
              <Avatar
                size={48}
                src={(props.invite as ServerPublicInvite).serverIcon?.previewUrl}
                fallback={(props.invite as ServerPublicInvite).serverName}
              />
              <div class="text">
                <span class="label">
                  <Trans>Server invite</Trans>
                </span>
                <span class="name">
                  {(props.invite as ServerPublicInvite).serverName}
                </span>
                <span class="meta">
                  <Symbol size={13}>group</Symbol>
                  {(props.invite as ServerPublicInvite).memberCount !== undefined
                    ? members((props.invite as ServerPublicInvite).memberCount!)
                    : null}
                </span>
              </div>
            </Header>
          </Match>
        </Switch>
      }
      actions={[
        { text: <Trans>Cancel</Trans> },
        {
          text: (
            <Show when={!alreadyIn()} fallback={<Trans>Open</Trans>}>
              <Trans>Join server</Trans>
            </Show>
          ),
          onClick: join.mutateAsync,
          isDisabled: join.isPending,
        },
      ]}
      isDisabled={join.isPending}
      scrimBackground={inviteBackground()}
    >
      <Switch>
        <Match when={props.invite.type === "Server"}>
          <Body>
            <Show
              when={!alreadyIn()}
              fallback={
                <span class="note">
                  <Symbol size={16}>check_circle</Symbol>
                  <Trans>You're already part of this server.</Trans>
                </span>
              }
            >
              <span class="note">
                <Trans>
                  You've been invited to join this server. Would you like to
                  join?
                </Trans>
              </span>
            </Show>
          </Body>
        </Match>
      </Switch>
    </Dialog>
  );
}

const Header = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    textAlign: "left",
    "& .text": { display: "flex", flexDirection: "column", gap: "1px", minWidth: 0 },
    "& .label": {
      fontSize: "10.5px",
      fontWeight: 800,
      letterSpacing: "0.07em",
      textTransform: "uppercase",
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& .name": {
      fontSize: "18px",
      fontWeight: 800,
      color: "var(--md-sys-color-on-surface)",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
    "& .meta": {
      display: "inline-flex",
      alignItems: "center",
      gap: "4px",
      fontSize: "12.5px",
      fontWeight: 500,
      color: "var(--md-sys-color-on-surface-variant)",
    },
  },
});

const Body = styled("div", {
  base: {
    "& .note": {
      display: "inline-flex",
      alignItems: "flex-start",
      gap: "8px",
      fontSize: "13.5px",
      lineHeight: 1.5,
      color: "var(--md-sys-color-on-surface-variant)",
    },
  },
});
