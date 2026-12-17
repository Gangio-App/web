import { Component, Match, Show, Switch, createMemo } from "solid-js";

import { Trans } from "@lingui-solid/solid/macro";
import { Channel } from "stoat.js";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { channelMetaFor } from "@revolt/common/lib/gangio";
import { Navigate, useParams } from "@revolt/routing";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { AgeGate } from "./AgeGate";
import { TextChannel } from "./text/TextChannel";

/**
 * Channel layout
 */
const Base = styled("div", {
  base: {
    minWidth: 0,
    flexGrow: 1,
    display: "flex",
    position: "relative",
    flexDirection: "column",
  },
});

export interface ChannelPageProps {
  channel: Channel;
}

const TEXT_CHANNEL_TYPES: Channel["type"][] = [
  "TextChannel",
  "DirectMessage",
  "Group",
  "SavedMessages",
];

/**
 * Channel component
 */
export const ChannelPage: Component = () => {
  const params = useParams();
  const client = useClient();
  const exists = createMemo(() => client()!.channels.get(params.channel));
  // keep the last channel while we leave a deleted one: the view must never
  // see undefined before the redirect below unmounts it
  const channel = createMemo<Channel>((prev) => exists() ?? prev!);

  return (
    <Base>
      <Switch fallback="Unknown channel type!">
        <Match when={!exists()}>
          <Navigate href={"../.."} />
        </Match>
        <Match when={channel() && TEXT_CHANNEL_TYPES.includes(channel()!.type)}>
          {(() => {
            const meta = () => channelMetaFor(channel()?.serverId)?.[channel()!.id];
            return (
              <AgeGate
                enabled={channel().mature}
                contentId={channel().id}
                contentName={"#" + channel().name}
                contentType="channel"
              >
                <Show
                  when={meta()?.kind === "link" && meta()?.url}
                  fallback={
                    <>
                      <Show when={meta()?.kind === "media"}>
                        <MediaBanner>
                          <Symbol size={18}>photo_library</Symbol>
                          <span><Trans>Media channel · Share images, videos, and clips</Trans></span>
                        </MediaBanner>
                      </Show>
                      <TextChannel channel={channel()} />
                    </>
                  }
                >
                  <LinkView>
                    <div class="card">
                      <span class="badge"><Symbol size={28}>link</Symbol></span>
                      <h2>#{channel().name}</h2>
                      <p>{meta()!.url}</p>
                      <a href={meta()!.url} target="_blank" rel="noopener noreferrer">
                        <Symbol size={18}>open_in_new</Symbol>
                        <Trans>Open external link</Trans>
                      </a>
                    </div>
                  </LinkView>
                </Show>
              </AgeGate>
            );
          })()}
        </Match>
        {/* <Match when={channel()!.type === "VoiceChannel"}>
            <Header placement="primary">
              <ChannelHeader channel={channel()} />
            </Header>
          </Match> */}
      </Switch>
    </Base>
  );
};

const MediaBanner = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    padding: "8px 16px",
    fontSize: "12.5px",
    fontWeight: 700,
    color: "var(--md-sys-color-primary)",
    background: "color-mix(in srgb, var(--md-sys-color-primary) 10%, transparent)",
    borderBottom: "1px solid var(--gangio-divider)",
  },
});

const LinkView = styled("div", {
  base: {
    flex: 1,
    display: "grid",
    placeItems: "center",
    padding: "24px",
    "& .card": {
      maxWidth: "420px",
      width: "100%",
      padding: "28px 24px",
      borderRadius: "20px",
      textAlign: "center",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      gap: "10px",
      background: "var(--md-sys-color-surface-container)",
      boxShadow: "0 20px 50px -16px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.06)",
    },
    "& .badge": {
      width: "56px",
      height: "56px",
      borderRadius: "16px",
      display: "grid",
      placeItems: "center",
      color: "var(--md-sys-color-primary)",
      background: "color-mix(in srgb, var(--md-sys-color-primary) 15%, transparent)",
    },
    "& h2": { margin: 0, fontSize: "20px", fontWeight: 800 },
    "& p": { margin: 0, fontSize: "13px", color: "var(--md-sys-color-on-surface-variant)", wordBreak: "break-all" },
    "& a": {
      marginTop: "6px",
      display: "inline-flex",
      alignItems: "center",
      gap: "8px",
      height: "40px",
      padding: "0 18px",
      borderRadius: "12px",
      fontSize: "14px",
      fontWeight: 800,
      textDecoration: "none",
      color: "var(--md-sys-color-on-primary)",
      background: "var(--md-sys-color-primary)",
      _hover: { filter: "brightness(1.08)" },
    },
  },
});
