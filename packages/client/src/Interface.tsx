import { SafetyNotice } from "@revolt/app/interface/settings/user/HealthHistory";
import { createSignal, JSX, Match, Show, Switch, createEffect, createMemo, onCleanup, onMount } from "solid-js";

import { Server, type Channel } from "stoat.js";
import { styled } from "styled-system/jsx";

import { ChannelContextMenu, ServerContextMenu } from "@revolt/app";
import { MessageCache } from "@revolt/app/interface/channels/text/MessageCache";
import { Titlebar } from "@revolt/app/interface/desktop/Titlebar";
import { useClient, useClientLifecycle } from "@revolt/client";
import { State } from "@revolt/client/Controller";
import { NotificationsWorker } from "@revolt/client/NotificationsWorker";
import { appBadge, countLabel } from "@revolt/client/unread";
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
import { MobileMenu } from "./interface/navigation/MobileMenu";
import { PolicyNotice } from "./interface/PolicyNotice";
import { Sidebar } from "./interface/Sidebar";
import "./interface/navigation/mobileMenu.css";
import { QuickSwitcher } from "./interface/QuickSwitcher";
import { DesktopBridge } from "./interface/DesktopBridge";
import { OutgoingRing } from "./interface/OutgoingRing";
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
  const viewport = matchMedia("(max-width: 768px)");
  const [mobile, setMobile] = createSignal(viewport.matches);
  const [browsing, setBrowsing] = createSignal(false);
  const [members, setMembers] = createSignal(false);
  const resize = () => { setMobile(viewport.matches); };
  viewport.addEventListener("change", resize);
  onCleanup(() => viewport.removeEventListener("change", resize));
  createEffect(() => {
    const path = location.pathname;
    setMembers(false);
    setBrowsing(mobile() && /^\/(?:app|server\/[^/]+)\/?$/.test(path));
  });
  let edge: {x:number; y:number} | undefined;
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

    const title = context ? `${context} | ${base}` : base;
    const count = appBadge();
    document.title = count > 0 ? `(${countLabel(count)}) ${title}` : title;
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

    // Only live joins on the authenticated gateway can ring a recipient.
    // Hydrating the participant list after reconnect must stay silent.
    const lastRing = new Map<string, number>();
    const ring = (channel: Channel, userId: string) => {
      const me = cl.user;
      if (!me || channel.type !== "DirectMessage" || userId === me.id ||
          !channel.recipientIds.has(userId) || channel.voiceParticipants.has(me.id) ||
          state.notifications.isMuted(channel) || localStorage.getItem("notify_incoming_calls") === "0") return;
      const caller = cl.users.get(userId);
      if (!caller || caller.relationship === "Blocked" || caller.relationship === "BlockedOther" ||
          me.status?.presence === "Busy" || me.status?.presence === "Focus") return;
      if (Date.now() - (lastRing.get(channel.id) ?? 0) < 1500) return;
      lastRing.set(channel.id, Date.now());
      openModal({type: "incoming_call", channel, caller});
    };
    cl.on("voiceJoin", ring);
    onCleanup(() => { cl.off("voiceJoin", ring); });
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
          <SafetyNotice />
          <Show when={lifecycle.loadedOnce()}>
            <EmailConfirmBar />
            <TwoFactorReminder />
          </Show>
        </Show>
        <Switch fallback={<CircularProgress />}>
          <Match when={!isLoggedIn() && location.pathname === "/"}>
            <SiteRedirect />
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
            <PolicyNotice />
            <MobileMenu.Provider value={{ mobile, open: () => setBrowsing(true), members, setMembers }}>
            <Layout
              on:contextmenu={(event) => {
                const target = event.target;
                // Keep the browser's editing commands in fields without an app menu.
                if (
                  target instanceof HTMLInputElement ||
                  target instanceof HTMLTextAreaElement ||
                  (target instanceof HTMLElement && target.isContentEditable)
                ) {
                  return;
                }

                event.preventDefault();
              }}
              onTouchStart={e => {
                const touch=e.touches[0];
                edge=mobile() && e.touches.length===1 && touch.clientX<28 && !browsing()
                  ? {x:touch.clientX,y:touch.clientY} : undefined;
              }}
              onTouchEnd={e => {
                const touch=e.changedTouches[0];
                if (edge && touch.clientX-edge.x>68 && Math.abs(touch.clientY-edge.y)<40) setBrowsing(true);
                edge=undefined;
              }}
              data-phone-pane={mobile() ? browsing() ? "list" : "page" : undefined}
              disconnected={isDisconnected()}
              style={{ flex: "1 1 0%", "min-height": 0 }}
              onDragOver={(e) => {
                if (e.dataTransfer) e.dataTransfer.dropEffect = "none";
              }}
              onDrop={(e) => e.preventDefault()}
            >
              <Sidebar
                mobile={mobile()}
                onSelect={() => setBrowsing(false)}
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
                data-app-page=""
                sidebar={state.layout.getSectionState(
                  LAYOUT_SECTIONS.PRIMARY_SIDEBAR,
                  true,
                )}
              >
                {props.children}
              </Content>
            </Layout>

            </MobileMenu.Provider>
          </Match>
        </Switch>

        <NotificationsWorker />
        <Shortcuts />
        <DesktopBridge />
        <OutgoingRing />
        <QuickSwitcher />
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
    minWidth: 0,

    "@media (max-width: 768px)": {
      overflow: "hidden",
      height: "auto",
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
        overflow: "hidden",
      },
    },
  },
});

export default Interface;

/** Logged out at "/": the marketing site lives outside this app, so leave for it with a full page load */
function SiteRedirect() {
  onMount(() => {
    const last = Number(sessionStorage.getItem("gangio:site-redirect") ?? 0);
    // never loop (a dev server has no site to land on)
    if (Date.now() - last > 5000) {
      sessionStorage.setItem("gangio:site-redirect", String(Date.now()));
      window.location.replace("/");
    }
  });
  return <CircularProgress />;
}
