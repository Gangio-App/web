import { Match, Show, Suspense, Switch } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { useNavigate } from "@solidjs/router";
import { useMutation, useQuery } from "@tanstack/solid-query";
import { PublicChannelInvite, ServerPublicInvite } from "stoat.js";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { inviteBgURL, perksFor } from "@revolt/common/lib/gangio";
import { useModals } from "@revolt/modal";
import { Avatar } from "@revolt/ui/components/design";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

interface Props {
  code: string;
  hideButton?: boolean;
}

/**
 * Server invite in a message: one calm card with the server, the people count
 * and one action.
 */
export function Invite(props: Props) {
  const { t } = useLingui();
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

  const joined = () =>
    query.data instanceof ServerPublicInvite &&
    !!client().servers?.has(query.data.serverId);

  const memberText = (count: number) => {
    const members = count.toLocaleString();
    return t`${members} members`;
  };

  return (
    <Base
      data-bg={background() ? "" : undefined}
      style={background() ? { "--bg": `url('${background()}')` } : undefined}
    >
      <Suspense fallback={<Skeleton />}>
        <Show when={!query.isLoading} fallback={<Skeleton />}>
          <Avatar
            size={44}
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
          <Info>
            <Eyebrow>
              <Trans>Server invite</Trans>
            </Eyebrow>
            <Name>
              {query.data instanceof ServerPublicInvite
                ? query.data.serverName
                : null}
            </Name>
            <Members>
              <Symbol size={13}>group</Symbol>
              {query.data instanceof ServerPublicInvite
                ? memberText(query.data.memberCount)
                : null}
            </Members>
          </Info>
          <Show when={!props.hideButton}>
            <Switch
              fallback={
                <JoinButton onClick={() => join.mutate()} disabled={join.isPending}>
                  {join.isPending ? <Trans>Joining…</Trans> : <Trans>Join</Trans>}
                </JoinButton>
              }
            >
              <Match when={joined()}>
                <JoinedPill>
                  <Symbol size={16}>check_circle</Symbol>
                  <Trans>Joined</Trans>
                </JoinedPill>
              </Match>
            </Switch>
          </Show>
        </Show>
      </Suspense>
    </Base>
  );
}

function Skeleton() {
  return (
    <SkeletonRow aria-hidden="true">
      <span class="avatar" />
      <span class="lines">
        <i />
        <i />
      </span>
    </SkeletonRow>
  );
}

const Base = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "12px",

    width: "min(360px, 100%)",
    padding: "12px",
    borderRadius: "18px",

    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container-high)",
    boxShadow:
      "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 6%, transparent)",
    animation: "gangioFadeUp 0.24s cubic-bezier(.22,1,.36,1) both",
    transition: "box-shadow 0.15s, transform 0.15s",
    _hover: {
      transform: "translateY(-1px)",
      boxShadow:
        "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 12%, transparent), 0 6px 18px -10px rgba(0,0,0,0.6)",
    },

    "@media (prefers-reduced-motion: reduce)": {
      animation: "none",
      transition: "none",
      _hover: { transform: "none" },
    },

    "&[data-bg]": {
      color: "#fff",
      background:
        "linear-gradient(90deg, rgba(0, 0, 0, 0.72), rgba(0, 0, 0, 0.35)), var(--bg) center / cover no-repeat",
      textShadow: "0 1px 2px rgba(0, 0, 0, 0.5)",
    },
  },
});

const Info = styled("div", {
  base: {
    flex: 1,
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    gap: "1px",
  },
});

const Eyebrow = styled("span", {
  base: {
    fontSize: "10.5px",
    fontWeight: 800,
    letterSpacing: "0.07em",
    textTransform: "uppercase",
    color: "var(--md-sys-color-on-surface-variant)",
  },
});

const Name = styled("span", {
  base: {
    fontSize: "14.5px",
    fontWeight: 800,
    letterSpacing: "-0.01em",
    overflow: "hidden",
    whiteSpace: "nowrap",
    textOverflow: "ellipsis",
  },
});

const Members = styled("span", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "4px",
    fontSize: "12.5px",
    color: "var(--md-sys-color-on-surface-variant)",
  },
});

const JoinButton = styled("button", {
  base: {
    flexShrink: 0,
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    height: "34px",
    padding: "0 16px",
    border: "none",
    borderRadius: "999px",
    cursor: "pointer",
    font: "inherit",
    fontSize: "13.5px",
    fontWeight: 800,
    color: "var(--md-sys-color-on-primary)",
    background: "var(--md-sys-color-primary)",
    transition: "filter 0.12s, transform 0.12s",
    _hover: { filter: "brightness(1.08)" },
    _active: { transform: "scale(0.97)" },
    _disabled: { opacity: 0.6, cursor: "default" },
    "@media (prefers-reduced-motion: reduce)": {
      transition: "none",
      _active: { transform: "none" },
    },
  },
});

const JoinedPill = styled("span", {
  base: {
    flexShrink: 0,
    display: "inline-flex",
    alignItems: "center",
    gap: "5px",
    height: "34px",
    padding: "0 14px",
    borderRadius: "999px",
    fontSize: "13px",
    fontWeight: 700,
    color: "var(--md-sys-color-on-surface-variant)",
    background: "var(--md-sys-color-surface-container-highest)",
  },
});

const SkeletonRow = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    width: "100%",
    "& .avatar": {
      width: "44px",
      height: "44px",
      borderRadius: "50%",
      background: "var(--md-sys-color-surface-container-highest)",
    },
    "& .lines": {
      flex: 1,
      display: "flex",
      flexDirection: "column",
      gap: "7px",
    },
    "& .lines i": {
      display: "block",
      height: "10px",
      borderRadius: "999px",
      background: "var(--md-sys-color-surface-container-highest)",
      animation: "gangioFadeUp 0.6s ease-in-out infinite alternate",
    },
    "& .lines i:last-child": { width: "45%" },
  },
});
