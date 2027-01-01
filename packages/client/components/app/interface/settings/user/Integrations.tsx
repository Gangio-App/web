import { kickPost, useKick } from "@revolt/common/lib/kick";
import spotifyLogo from "../../../../../assets/socials/spotify.svg?url";
import steamLogo from "../../../../../assets/socials/steam.svg?url";
import { spotifyAuthUrl } from "./spotifyAuth";
import { JSX, Show, createEffect, createSignal } from "solid-js";

import { Trans } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { useState } from "@revolt/state";
import { Column } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { ListItem } from "../_layout/Fields";
import { Callout, RowButton, SettingsCard } from "../_layout/Rows";
import { SettingsSection } from "../_layout/Section";

/**
 * Connections: link Spotify and Steam to show what you're doing
 */
export function Integrations() {
  const client = useClient();
  const state = useState();
  const [spotifyConnected, setSpotifyConnected] = createSignal(false);
  const [steamConnected, setSteamConnected] = createSignal(false);

  const token = () => state.auth.getSession()?.token;
  const [kickStatus, setKickStatus] = createSignal<{enabled:boolean; name:string|null}>();
  const kick = useKick("link", token, result => setKickStatus({enabled:true, name:result.name}));
  createEffect(() => {
    const current = token();
    setKickStatus(undefined);
    if (current) void kickPost("/status", {token:current}).then(status => {
      if (token() === current) setKickStatus(status);
    }).catch(() => {});
  });
  async function unlinkKick() {
    kick.clear();
    try {
      await kickPost("/disconnect", {token:token()});
      setKickStatus({enabled:!!kickStatus()?.enabled, name:null});
    } catch (e) { kick.fail(e); }
  }

  const streamerMode = () => state.settings.getValue("privacy:streamer_mode");
  const apiUrl = import.meta.env.VITE_API_URL || "/api";

  const checkSpotifyStatus = async () => {
    const userId = client().user?.id;
    if (!userId) return;
    try {
      const spotifyStatus = await fetch(`${apiUrl}/spotify/status/${userId}`, { cache: "no-store" }).then(r => r.json());
      setSpotifyConnected(spotifyStatus.connected);
    } catch (e) {
      console.error("Failed to check Spotify status", e);
    }
  };

  const checkSteamStatus = async () => {
    const userId = client().user?.id;
    if (!userId) return;
    try {
      const steamStatus = await fetch(`${apiUrl}/steam/status/${userId}`, { cache: "no-store" }).then(r => r.json());
      setSteamConnected(steamStatus.connected);
    } catch (e) {
      console.error("Failed to check Steam status", e);
    }
  };

  createEffect(() => {
    checkSpotifyStatus();
    checkSteamStatus();
  });

  const linkSpotify = () => {
    if (streamerMode()) return;
    const userId = client().user?.id;
    if (!userId) return;

    const authUrl = spotifyAuthUrl(userId);

    const popup = window.open(authUrl, "_blank", "width=600,height=800");
    const timer = setInterval(() => {
      if (popup?.closed) {
        clearInterval(timer);
        checkSpotifyStatus();
      }
    }, 1000);
  };

  const disconnectSpotify = async (e?: Event) => {
    e?.stopPropagation();
    const userId = client().user?.id;
    if (!userId) return;

    try {
      await fetch(`${apiUrl}/spotify/disconnect/${userId}`, { method: 'POST' });
      setSpotifyConnected(false);
    } catch (e) {
      console.error("Failed to disconnect Spotify", e);
    }
  };

  const linkSteam = () => {
    if (streamerMode()) return;
    const userId = client().user?.id;
    if (!userId) return;

    const url = `${apiUrl}/steam/link?userId=${encodeURIComponent(userId)}`;
    const popup = window.open(url, "_blank", "width=600,height=800");
    const timer = setInterval(() => {
      if (popup?.closed) {
        clearInterval(timer);
        checkSteamStatus();
      }
    }, 1000);
  };

  const disconnectSteam = async (e?: Event) => {
    e?.stopPropagation();
    const userId = client().user?.id;
    if (!userId) return;

    try {
      await fetch(`${apiUrl}/steam/disconnect/${userId}`, { method: 'POST' });
      setSteamConnected(false);
    } catch (e) {
      console.error("Failed to disconnect Steam", e);
    }
  };

  return (
    <Column gap="lg">
      <Show when={streamerMode()}>
        <Callout>
          <Symbol size={22}>visibility_off</Symbol>
          <div>
            <strong>
              <Trans>Streamer mode is on</Trans>
            </strong>
            <Trans>Connections are hidden while streamer mode is enabled.</Trans>
          </div>
        </Callout>
      </Show>

      <SettingsSection
        id="connections"
        title={<Trans>Connections</Trans>}
        description={<Trans>Show friends what you're playing and listening to, on your profile and in Active now.</Trans>}
      >
        <SettingsCard>
          <Connection
            logo={spotifyLogo}
            name="Spotify"
            connected={spotifyConnected()}
            hidden={!!streamerMode()}
            text={
              spotifyConnected() ? (
                <Trans>Sharing what you're listening to.</Trans>
              ) : (
                <Trans>Share what you're listening to with others.</Trans>
              )
            }
            onConnect={linkSpotify}
            onDisconnect={disconnectSpotify}
          />
          <Show when={kickStatus()?.enabled || kickStatus()?.name}>
            <Connection logo="/kick.svg" name="Kick" connected={!!kickStatus()?.name}
              hidden={!!streamerMode() || kick.waiting()}
              text={<>
                <Show when={kickStatus()?.name && !streamerMode()}>@{kickStatus()?.name} · </Show>
                <Trans>Use Kick to sign in and show when you’re live in member lists.</Trans>
              </>}
              onConnect={kick.start} onDisconnect={unlinkKick} />
            <kick.Feedback />
          </Show>
          <Connection
            logo={steamLogo}
            name="Steam"
            connected={steamConnected()}
            hidden={!!streamerMode()}
            text={
              steamConnected() ? (
                <Trans>Sharing the games you play.</Trans>
              ) : (
                <Trans>Show your current games on your profile.</Trans>
              )
            }
            onConnect={linkSteam}
            onDisconnect={disconnectSteam}
          />
        </SettingsCard>
      </SettingsSection>
    </Column>
  );
}

function Connection(props: {
  logo: string;
  name: string;
  text: JSX.Element;
  connected: boolean;
  hidden: boolean;
  onConnect: () => void;
  onDisconnect: () => void;
}) {
  return (
    <ListItem
      lead={
        <Logo>
          <img src={props.logo} width={28} height={28} alt="" />
        </Logo>
      }
      title={
        <>
          {props.name}
          <Show when={props.connected}>
            <Connected>
              <Symbol size={14} fill>
                check_circle
              </Symbol>
              <Trans>Connected</Trans>
            </Connected>
          </Show>
        </>
      }
      subtitle={props.text}
      actions={
        <Show when={!props.hidden}>
          <Show
            when={props.connected}
            fallback={
              <RowButton type="button" data-kind="primary" onClick={() => props.onConnect()}>
                <Trans>Connect</Trans>
              </RowButton>
            }
          >
            <RowButton type="button" onClick={() => props.onDisconnect()}>
              <Trans>Disconnect</Trans>
            </RowButton>
          </Show>
        </Show>
      }
    />
  );
}

const Logo = styled("span", {
  base: {
    display: "grid",
    placeItems: "center",
    flexShrink: 0,
    width: "44px",
    height: "44px",
    borderRadius: "12px",
    background: "var(--md-sys-color-surface-container-high)",
    "& img": { display: "block", width: "28px", height: "28px" },
  },
});

const Connected = styled("span", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "3px",
    marginLeft: "8px",
    padding: "2px 8px",
    borderRadius: "999px",
    verticalAlign: "middle",
    fontSize: "11px",
    fontWeight: 800,
    color: "#10b981",
    background: "color-mix(in srgb, #10b981 14%, transparent)",
  },
});
