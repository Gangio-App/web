import { JSX, Match, Show, Switch, createEffect, createMemo } from "solid-js";

import { Server } from "stoat.js";
import { styled } from "styled-system/jsx";

import { ChannelContextMenu, ServerContextMenu } from "@revolt/app";
import { MessageCache } from "@revolt/app/interface/channels/text/MessageCache";
import { Titlebar } from "@revolt/app/interface/desktop/Titlebar";
import { useClient, useClientLifecycle } from "@revolt/client";
import { State } from "@revolt/client/Controller";
import { NotificationsWorker } from "@revolt/client/NotificationsWorker";
import { useModals } from "@revolt/modal";
import {
  Navigate,
  useBeforeLeave,
  useLocation,
  useSmartParams,
} from "@revolt/routing";
import { useState } from "@revolt/state";
import { LAYOUT_SECTIONS } from "@revolt/state/stores/Layout";
import { CircularProgress } from "@revolt/ui";

import { useLingui } from "@lingui-solid/solid/macro";
import { BirthdayGate } from "@revolt/app/interface/BirthdayGate";
import { EmailConfirmBar } from "@revolt/app/interface/EmailConfirm";
import { TwoFactorReminder } from "@revolt/app/interface/TwoFactorReminder";

import { PublicInvite } from "./interface/PublicInvite";
import { DownloadBar } from "./interface/DownloadBar";
import { Landing } from "./interface/Landing";
import { Sidebar } from "./interface/Sidebar";
import { MobileNavbar } from "./interface/navigation/MobileNavbar";
import { Shortcuts } from "./interface/Shortcuts";
import { decodeTime } from "ulid";

/**
 * Application layout
 */
const Interface = (props: { children: JSX.Element }) => {
  const { t } = useLingui();
  const state = useState();
  const client = useClient();
  const { openModal } = useModals();
  const { isLoggedIn, lifecycle } = useClientLifecycle();
  const location = useLocation();
  const { pathname } = location;
  const params = useSmartParams();

  const baseTitle = createMemo(() => document.title || "Gangio");

  createEffect(() => {
    const base = baseTitle();
    const p = params();

    let context: string | undefined;

    if (p.channelId) {
      const channel = client()?.channels.get(p.channelId);

      if (channel) {
        if (channel.type === "DirectMessage") {
          context = channel.recipient?.displayName
            ? `@${channel.recipient.displayName}`
            : "Direct Messages";
        } else if (channel.type === "Group") {
          context = channel.name ?? "Group";
        } else if (channel.type === "SavedMessages") {
          context = "Saved Notes";
        } else {
          const channelName = channel.name ? `#${channel.name}` : "Channel";
          const serverName = channel.server?.name;
          context = serverName ? `${channelName} | ${serverName}` : channelName;
        }
      }
    } else if (p.serverId && p.exactServer) {
      const server = client()?.servers.get(p.serverId);
      context = server?.name;
    } else if (pathname === "/friends") {
      context = "Friends";
    } else if (pathname.startsWith("/discover")) {
      context = "Discover";
    } else if (pathname === "/app") {
      context = "Home";
    }

    document.title = context ? `${context} | ${base}` : base;
  });

  createEffect(async () => {
    if (!isLoggedIn()) return;
    if (!lifecycle.loadedOnce()) return;

    const userId = client().user?.id;
    if (!userId) return;

    // only fresh accounts (first week) get auto-joined, so changing the
    // invite never pulls in people who already left the server
    try {
      if (Date.now() - decodeTime(userId) > 7 * 86400e3) return;
    } catch {
      return;
    }

    // the invite is set in the admin panel (Onboarding)
    const inviteCode = await fetch("/api/news/public/onboarding")
      .then((r) => r.json())
      .then((d: { invite?: string | null }) => d.invite || null)
      .catch(() => null);
    if (!inviteCode) return;

    const key = `auto_join_invite:${inviteCode}:${userId}`;
    if (localStorage.getItem(key) === "1") return;

    try {
      await client().api.post(`/invites/${inviteCode}`);
    } catch {
      // ignore failures (already joined / invalid / rate limits)
    } finally {
      localStorage.setItem(key, "1");
    }
  });

  // Claim a pending referral once the user is logged in.
  // Reads the referrer ID stored by FlowCreate (?ref=... or /login/create/:code)
  // and posts it to the admin-panel public endpoint along with the session token.
  createEffect(async () => {
    if (!isLoggedIn()) return;
    if (!lifecycle.loadedOnce()) return;

    const userId = client().user?.id;
    if (!userId) return;

    let referrerId: string | null = null;
    try {
      referrerId = localStorage.getItem("pending_referrer_id");
    } catch {
      return;
    }
    if (!referrerId) return;

    // Don't refer yourself
    if (referrerId === userId) {
      try { localStorage.removeItem("pending_referrer_id"); } catch { /* ignore */ }
      return;
    }

    const claimedKey = `referral_claimed:${userId}`;
    try {
      if (localStorage.getItem(claimedKey) === "1") {
        localStorage.removeItem("pending_referrer_id");
        return;
      }
    } catch { /* ignore */ }

    const session = state.auth.getSession();
    if (!session?.token) return;

    try {
      const res = await fetch("/api/referrals/public/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: session.token,
          referrerId,
        }),
      });
      if (res.ok) {
        try {
          localStorage.setItem(claimedKey, "1");
          localStorage.removeItem("pending_referrer_id");
        } catch { /* ignore */ }
      }
    } catch {
      // network errors: leave the pending entry so we retry next session
    }
  });

  useBeforeLeave((e) => {
    if (!e.defaultPrevented) {
      if (e.to === "/settings") {
        e.preventDefault();
        openModal({
          type: "settings",
          config: "user",
        });
      } else if (typeof e.to === "string") {
        state.layout.setLastActivePath(e.to);
      }
    }
  });

  createEffect(() => {
    if (!isLoggedIn()) return;
    const cl = client();
    if (!cl || !cl.user) return;

    // Use current protocol for WS connection
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const host = window.location.host;
    const ws = new WebSocket(`${protocol}//${host}/api/call/?userId=${cl.user.id}`);

    // Request notification permission on mount
    if (Notification.permission === "default") {
      Notification.requestPermission();
    }

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === "CALL_INITIATED") {
          const channel = cl.channels.get(data.channelId);
          const caller = cl.users.get(data.callerId);

          if (channel) {
            // Show the modal regardless of focus
            openModal({
              type: "incoming_call",
              channel,
              caller,
            });

            // Show a browser notification if not focused and allowed by settings
            const notifyCalls = localStorage.getItem("notify_incoming_calls") !== "0";
            if (
              Notification.permission === "granted" &&
              notifyCalls
            ) {
              const notification = new Notification(t`Incoming Call`, {
                body: t`Incoming call from ${caller?.username || "Unknown"}`,
                icon: caller?.avatarURL,
                tag: `call:${data.channelId}`,
                badge: "/assets/web/android-chrome-512x512.png",
              });

              notification.onclick = () => {
                window.focus();
                openModal({
                  type: "incoming_call",
                  channel,
                  caller,
                });
              };
            }
          }
        }
      } catch (e) {
        console.error("Failed to process call event:", e);
      }
    };

    return () => ws.close();
  });

  createEffect(() => {
    if (!isLoggedIn()) {
      state.layout.setNextPath(pathname);
      console.debug("WAITING... currently", lifecycle.state());
    }
  });

  function isDisconnected() {
    return [
      State.Connecting,
      State.Disconnected,
      State.Reconnecting,
      State.Offline,
    ].includes(lifecycle.state());
  }

  return (
    <MessageCache client={client()}>
      <div
        style={{
          display: "flex",
          "flex-direction": "column",
          height: "100%",
          position: "relative",
          "overflow": "hidden",
        }}
      >
        <Titlebar />
        <Show when={isLoggedIn()}>
          <DownloadBar />
          <BirthdayGate />
          <Show when={lifecycle.loadedOnce()}>
            <EmailConfirmBar />
            <TwoFactorReminder />
          </Show>
        </Show>
        <Switch fallback={<CircularProgress />}>
          <Match when={!isLoggedIn() && location.pathname === "/"}>
            <Landing />
          </Match>
          <Match
            when={
              !isLoggedIn() &&
              /^\/invite\/[^/]+/.test(location.pathname)
            }
          >
            <PublicInvite
              code={decodeURIComponent(location.pathname.split("/")[2])}
            />
          </Match>
          <Match when={!isLoggedIn()}>
            <Navigate href="/login" />
          </Match>
          <Match when={lifecycle.loadedOnce()}>
            <Layout
              disconnected={isDisconnected()}
              style={{ "flex-grow": 1, "min-height": 0 }}
              onDragOver={(e) => {
                if (e.dataTransfer) e.dataTransfer.dropEffect = "none";
              }}
              onDrop={(e) => e.preventDefault()}
            >
              <Sidebar
                menuGenerator={(target) => ({
                  contextMenu: () => {
                    return (
                      <>
                        {target instanceof Server ? (
                          <ServerContextMenu server={target} />
                        ) : (
                          <ChannelContextMenu channel={target} />
                        )}
                      </>
                    );
                  },
                })}
              />
              <Content
                sidebar={state.layout.getSectionState(
                  LAYOUT_SECTIONS.PRIMARY_SIDEBAR,
                  true,
                )}
              >
                {props.children}
              </Content>
            </Layout>

            <MobileNavbar />
          </Match>
        </Switch>

        <NotificationsWorker />
        <Shortcuts />
      </div>
    </MessageCache>
  );
};

/**
 * Parent container
 */
const Layout = styled("div", {
  base: {
    display: "flex",
    height: "100%",
    minWidth: 0,

    "@media (max-width: 768px)": {
      paddingBottom: "64px",
    },
  },
  variants: {
    disconnected: {
      true: {
        color: "var(--md-sys-color-on-primary-container)",
        background: "var(--md-sys-color-primary-container)",
      },
      false: {
        color: "var(--md-sys-color-outline)",
        background: "var(--md-sys-color-surface-container-high)",
      },
    },
  },
});

/**
 * Main content container
 */
const Content = styled("div", {
  base: {
    background: "var(--md-sys-color-surface-container-low)",

    display: "flex",
    width: "100%",
    minWidth: 0,
  },
  variants: {
    sidebar: {
      false: {
        borderTopLeftRadius: "var(--borderRadius-lg)",
        borderBottomLeftRadius: "var(--borderRadius-lg)",
        overflow: "hidden",
      },
    },
  },
});

export default Interface;
