import { Match, Show, Suspense, Switch } from "solid-js";

import { Trans } from "@lingui-solid/solid/macro";
import { useNavigate } from "@solidjs/router";
import { useMutation, useQuery } from "@tanstack/solid-query";
import { PublicChannelInvite, ServerPublicInvite } from "stoat.js";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { inviteBgURL, perksFor } from "@revolt/common/lib/gangio";
import { useModals } from "@revolt/modal";
import {
  Avatar,
  Button,
  CircularProgress,
  Text,
} from "@revolt/ui/components/design";
import { Column } from "@revolt/ui/components/layout";

interface Props {
  code: string;
  hideButton?: boolean;
}

export function Invite(props: Props) {
  const client = useClient();
  const navigate = useNavigate();
  const { showError } = useModals();

  const query = useQuery(() => ({
    queryKey: ["invite", props.code],
    queryFn: () =>
      client()
        .api.get(`/invites/${props.code as ""}`)
        .then((invite) => PublicChannelInvite.from(client(), invite)),

    refetchInterval: false,
    refetchOnMount: false,
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
  }));

  const join = useMutation(() => ({
    mutationFn: () => (query.data as ServerPublicInvite).join(),
    onSuccess(server) {
      navigate(server.path);
    },
    onError: showError,
  }));

  /** Boosted servers can set a background for their invites */
  const background = () => {
    if (!(query.data instanceof ServerPublicInvite)) return undefined;
    const v = perksFor(query.data.serverId)?.invite_bg_v;
    return v ? inviteBgURL(query.data.serverId, v) : undefined;
  };

  return (
    <Base
      data-bg={background() ? "" : undefined}
      style={background() ? { "--bg": `url('${background()}')` } : undefined}
    >
      <Suspense fallback={<CircularProgress />}>
        <Avatar
          size={42}
          src={
            query.data instanceof ServerPublicInvite
              ? query.data.serverIcon?.previewUrl
              : undefined
          }
          fallback={
            query.data instanceof ServerPublicInvite
              ? query.data.serverName
              : undefined
          }
        />
        <Column gap="none" grow>
          <Text class="title" size="small">
            {query.data instanceof ServerPublicInvite
              ? query.data.serverName
              : undefined}
          </Text>
          <Text class="label">
            {query.data instanceof ServerPublicInvite
              ? query.data.memberCount
              : undefined}{" "}
            members
          </Text>
        </Column>
        <Show when={!props.hideButton}>
          <Switch fallback={<Button onPress={() => join.mutate()}>Join</Button>}>
            <Match
              when={
                query.data instanceof ServerPublicInvite &&
                client().servers?.has(query.data.serverId)
              }
            >
              <Button isDisabled>
                <Trans>Joined</Trans>
              </Button>
            </Match>
          </Switch>
        </Show>
      </Suspense>
    </Base>
  );
}

const Base = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",

    width: "320px",
    height: "64px",
    gap: "var(--gap-md)",
    padding: "var(--gap-md)",
    borderRadius: "var(--borderRadius-md)",

    color: "var(--md-sys-color-on-secondary-container)",
    background: "var(--md-sys-color-secondary-container)",

    "&[data-bg]": {
      color: "#fff",
      background:
        "linear-gradient(90deg, rgba(0, 0, 0, 0.72), rgba(0, 0, 0, 0.35)), var(--bg) center / cover no-repeat",
      textShadow: "0 1px 2px rgba(0, 0, 0, 0.5)",
    },
  },
});
