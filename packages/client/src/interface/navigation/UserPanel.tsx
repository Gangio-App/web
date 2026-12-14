import { For, Show, createResource, createSignal, onCleanup, onMount } from "solid-js";
import { Portal } from "solid-js/web";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { useQuery } from "@tanstack/solid-query";
import type { API } from "stoat.js";
import { styled } from "styled-system/jsx";

import { BoosterIcon } from "@revolt/app/interface/BoosterIcon";
import { GangCoin } from "@revolt/app/interface/GangCoin";
import { ServerTag, TagPill } from "@revolt/app/interface/ServerTag";
import { useClient, useUser } from "@revolt/client";
import { fetchShop, frameFor, tagFor, tagOptions, wearTag } from "@revolt/common/lib/gangio";
import { Markdown } from "@revolt/markdown";
import { useModals } from "@revolt/modal";
import { useNavigate, useSmartParams } from "@revolt/routing";
import { useVoice } from "@revolt/rtc";
import { useState } from "@revolt/state";
import { Avatar, FitText, NameGlow, Profile, UserStatus } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

type Presence = (API.DataEditUser["status"] & {})["presence"];

/**
 * You, at the bottom of the sidebar: name, status, mic, headphones and settings.
 * Click your name for your profile, status and quick links.
 */
export function UserPanel() {
  const { t } = useLingui();
  const user = useUser();
  const voice = useVoice();
  const { openModal } = useModals();
  const [open, setOpen] = createSignal(false);
  let panel!: HTMLDivElement;

  const profile = useQuery(() => ({
    queryKey: ["profile", user()?.id],
    queryFn: () => user()!.fetchProfile(),
    enabled: !!user(),
  }));
  const banner = () => profile.data?.animatedBannerURL;

  const presenceLabel = () =>
    ({
      Online: t`Online`,
      Idle: t`Idle`,
      Focus: t`Focus`,
      Busy: t`Do Not Disturb`,
      Invisible: t`Invisible`,
    })[user()?.status?.presence ?? "Online"] ?? t`Online`;

  const micOff = () => (voice.room() ? !voice.microphone() : voice.selfMuted());

  return (
    <Show when={user()}>
      {(me) => (
        <>
          <Panel onContextMenu={(e) => e.preventDefault()} ref={panel} data-plate={banner() ? "" : undefined}>
            <Show when={banner()}>
              <div class="plate" style={{ "background-image": `url('${banner()}')` }} />
            </Show>
            <button
              class="me"
              data-open={open() ? "" : undefined}
              onClick={() => setOpen((v) => !v)}
              aria-label={t`Your profile and status`}
            >
              <Avatar
                size={34}
                src={me().animatedAvatarURL}
                fallback={me().displayName}
                frame={frameFor(me().id) ?? undefined}
                holepunch="bottom-right"
                overlay={<UserStatus.Graphic status={me().presence} userId={me()?.id} />}
              />
              <span class="who">
                <span class="name">
                  <FitText>
                    <NameGlow userId={me().id}>{me().displayName}</NameGlow>
                  </FitText>
                </span>
                <span class="sub">
                  <span class="status">{me().status?.text || presenceLabel()}</span>
                  <span class="handle">{me().username}#{me().discriminator}</span>
                </span>
              </span>
            </button>
            <div class="tools">
              <button
                class="tool"
                data-off={micOff() ? "" : undefined}
                onClick={() => voice.toggleMute()}
                use:floating={{ tooltip: { placement: "top", content: micOff() ? t`Unmute` : t`Mute` } }}
              >
                <Symbol size={20} fill>{micOff() ? "mic_off" : "mic"}</Symbol>
              </button>
              <button
                class="tool"
                data-off={voice.deafen() ? "" : undefined}
                onClick={() => voice.toggleDeafen()}
                use:floating={{
                  tooltip: { placement: "top", content: voice.deafen() ? t`Undeafen` : t`Deafen` },
                }}
              >
                <Symbol size={20} fill>{voice.deafen() ? "headset_off" : "headphones"}</Symbol>
              </button>
              <button
                class="tool gear"
                onClick={() => openModal({ type: "settings", config: "user" })}
                use:floating={{ tooltip: { placement: "top", content: t`User Settings` } }}
              >
                <Symbol size={20} fill>settings</Symbol>
              </button>
            </div>
          </Panel>
          <TagOffer anchor={panel} hidden={open()} />
          <Show when={open()}>
            <SelfPopout anchor={panel} banner={banner()} bio={profile.data?.content} onClose={() => setOpen(false)} />
          </Show>
        </>
      )}
    </Show>
  );
}

const DISMISSED_TAGS = "gangio:tag-offers-dismissed";
const dismissedTags = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(DISMISSED_TAGS) || "[]");
  } catch {
    return [];
  }
};

/**
 * "You can now wear a tag from <server>": shown once per server when you open
 * a server whose tag you can wear and aren't wearing yet
 */
function TagOffer(props: { anchor: HTMLDivElement; hidden: boolean }) {
  const state = useState();
  const client = useClient();
  const params = useSmartParams();
  const { openModal } = useModals();
  const token = () => state.auth.getSession()?.token;
  const [busy, setBusy] = createSignal(false);
  const [closed, setClosed] = createSignal<string[]>(dismissedTags());

  const [options] = createResource(
    () => params().serverId,
    () => tagOptions(token()).catch(() => null),
  );

  const offer = () => {
    const serverId = params().serverId;
    const me = client().user?.id;
    if (!serverId || props.hidden || closed().includes(serverId)) return undefined;
    if (tagFor(me)?.server === serverId) return undefined;
    return options()?.options.find((option) => option.server === serverId);
  };

  const dismiss = (serverId: string) => {
    const next = [...new Set([...closed(), serverId])];
    setClosed(next);
    localStorage.setItem(DISMISSED_TAGS, JSON.stringify(next));
  };

  const position = () => {
    const r = props.anchor.getBoundingClientRect();
    return {
      left: `${r.left}px`,
      width: `${r.width}px`,
      bottom: `${window.innerHeight - r.top + 12}px`,
    };
  };

  return (
    <Show when={offer()}>
      {(tag) => (
        <Portal>
          <Offer style={position()} role="dialog">
            <button class="x" aria-label="Close" onClick={() => dismiss(tag().server)}>
              <Symbol size={18}>close</Symbol>
            </button>
            <div class="pill">
              <TagPill server={tag().server} tag={tag()} size="md" />
            </div>
            <div class="title">
              <Trans>You can now wear a tag from {tag().name}</Trans>
            </div>
            <div class="text">
              <Trans>Adopt this tag to show it next to your name across Gangio.</Trans>
            </div>
            <button
              class="adopt"
              disabled={busy()}
              onClick={async () => {
                setBusy(true);
                try {
                  await wearTag(token(), tag().server);
                  dismiss(tag().server);
                } finally {
                  setBusy(false);
                }
              }}
            >
              <Trans>Adopt Tag</Trans>
            </button>
            <button
              class="edit"
              onClick={() => {
                dismiss(tag().server);
                openModal({ type: "settings", config: "user", context: { page: "profile" } });
              }}
            >
              <Trans>Edit Profile</Trans>
            </button>
          </Offer>
        </Portal>
      )}
    </Show>
  );
}

const Offer = styled("div", {
  base: {
    position: "fixed",
    zIndex: 50,
    boxSizing: "border-box",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "8px",
    padding: "28px 18px 18px",
    borderRadius: "16px",
    textAlign: "center",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container-high)",
    boxShadow: "0 12px 32px -8px rgba(0, 0, 0, 0.5), inset 0 0 0 1px rgba(255, 255, 255, 0.05)",
    animation: "tagOfferIn 0.32s cubic-bezier(.34,1.56,.64,1)",
    transformOrigin: "bottom center",

    "&::after": {
      content: '""',
      position: "absolute",
      bottom: "-6px",
      left: "28px",
      width: "12px",
      height: "12px",
      transform: "rotate(45deg)",
      background: "var(--md-sys-color-surface-container-high)",
    },

    "& .x": {
      position: "absolute",
      top: "8px",
      right: "8px",
      display: "grid",
      placeItems: "center",
      width: "28px",
      height: "28px",
      border: "none",
      borderRadius: "50%",
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "transparent",
      "&:hover": { background: "var(--md-sys-color-surface-container-highest)" },
    },

    "& .pill": {
      padding: "10px 16px",
      borderRadius: "12px",
      background: "var(--md-sys-color-surface-container-highest)",
      transform: "scale(1.25)",
      margin: "4px 0 10px",
    },

    "& .title": { fontSize: "15px", fontWeight: 700, lineHeight: 1.3 },
    "& .text": {
      fontSize: "13px",
      lineHeight: 1.4,
      color: "var(--md-sys-color-on-surface-variant)",
      marginBottom: "6px",
    },

    "& button.adopt, & button.edit": {
      width: "100%",
      padding: "10px",
      border: "none",
      borderRadius: "10px",
      fontSize: "14px",
      fontWeight: 600,
      cursor: "pointer",
      transition: "filter 0.15s ease",
      "&:hover": { filter: "brightness(1.1)" },
      "&:disabled": { opacity: 0.6, cursor: "default" },
    },
    "& button.adopt": {
      color: "var(--md-sys-color-on-primary)",
      background: "var(--md-sys-color-primary)",
    },
    "& button.edit": {
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-highest)",
    },
  },
});

/**
 * Your own profile card with status and quick links
 */
function SelfPopout(props: { anchor: HTMLDivElement; banner?: string; bio?: string | null; onClose: () => void }) {
  const { t } = useLingui();
  const user = useUser();
  const client = useClient();
  const state = useState();
  const navigate = useNavigate();
  const { openModal } = useModals();
  const [statusOpen, setStatusOpen] = createSignal(false);
  const [shop] = createResource(() => fetchShop(state.auth.getSession()?.token).catch(() => null));
  let card!: HTMLDivElement;
  let flyout: HTMLDivElement | undefined;
  const [flyPos, setFlyPos] = createSignal({ left: 0, top: 0 });
  let closeTimer: ReturnType<typeof setTimeout> | undefined;

  /** Status choices open as a submenu to the right of the card */
  function openFlyout(row: HTMLElement) {
    clearTimeout(closeTimer);
    const r = row.getBoundingClientRect();
    const c = card.getBoundingClientRect();
    const height = 300;
    setFlyPos({ left: c.right + 8, top: Math.max(8, Math.min(r.top - 6, window.innerHeight - height - 8)) });
    setStatusOpen(true);
  }
  const closeFlyoutSoon = () => {
    clearTimeout(closeTimer);
    closeTimer = setTimeout(() => setStatusOpen(false), 180);
  };
  const keepFlyout = () => clearTimeout(closeTimer);

  const rect = props.anchor.getBoundingClientRect();
  const pos = {
    left: `${rect.left}px`,
    bottom: `${window.innerHeight - rect.top + 8}px`,
  };

  function onDown(e: MouseEvent) {
    const target = e.target as Node;
    if (!card.contains(target) && !props.anchor.contains(target) && !flyout?.contains(target)) props.onClose();
  }
  function onKey(e: KeyboardEvent) {
    if (e.key === "Escape") props.onClose();
  }
  onMount(() => {
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
  });
  onCleanup(() => {
    document.removeEventListener("mousedown", onDown);
    document.removeEventListener("keydown", onKey);
  });

  const go = (fn: () => void) => () => {
    fn();
    props.onClose();
  };

  const setPresence = (presence: Presence) => {
    user()?.edit({ status: { presence } });
    setStatusOpen(false);
  };

  const PRESENCES: { id: Presence & string; label: () => string; hint?: () => string }[] = [
    { id: "Online", label: () => t`Online` },
    { id: "Idle", label: () => t`Idle` },
    { id: "Focus", label: () => t`Focus`, hint: () => t`Only mentions will notify you` },
    { id: "Busy", label: () => t`Do Not Disturb`, hint: () => t`You will not receive any notifications` },
    { id: "Invisible", label: () => t`Invisible`, hint: () => t`You will appear offline` },
  ];
  const currentPresence = () => PRESENCES.find((p) => p.id === (user()?.status?.presence ?? "Online")) ?? PRESENCES[0];
  const balanceText = () => (shop()?.balance ?? 0).toLocaleString();

  return (
    <Portal mount={document.getElementById("floating")!}>
      <Popout onContextMenu={(e) => e.preventDefault()} ref={card} style={pos}>
        <Show when={user()}>
          {(me) => (
            <>
              <div class="banner" data-empty={props.banner ? undefined : ""} style={props.banner ? { "background-image": `url('${props.banner}')` } : undefined} />
              <div class="head">
                <div class="avatar">
                  <Avatar
                    size={80}
                    src={me().animatedAvatarURL}
                    fallback={me().displayName}
                    frame={frameFor(me().id) ?? undefined}
                    holepunch="bottom-right"
                    overlay={<UserStatus.Graphic status={me().presence} userId={me()?.id} />}
                  />
                </div>
                <button class="bubble" onClick={go(() => openModal({ type: "custom_status", client: client() }))}>
                  <Show
                    when={me().status?.text}
                    fallback={
                      <span class="add">
                        <Symbol size={14}>add_circle</Symbol>
                        <Trans>What's on your mind?</Trans>
                      </span>
                    }
                  >
                    <span class="text">{me().status?.text}</span>
                  </Show>
                  <i class="dot a" />
                  <i class="dot b" />
                </button>
              </div>

              <div class="identity">
                <div class="name">
                  <NameGlow userId={me().id}>{me().displayName}</NameGlow>
                </div>
                <div class="handle">
                  <span>{me().username}</span>
                  <ServerTag userId={me().id} />
                  <BoosterIcon userId={me().id} size={14} />
                </div>
                <div class="badges">
                  <Profile.Badges user={me()} compact />
                </div>
                <Show when={props.bio}>
                  <div class="bio">
                    <Markdown content={props.bio!} />
                  </div>
                </Show>
              </div>

              <div class="group">
                <button class="row" onClick={go(() => openModal({ type: "settings", config: "user", context: { page: "profile" } }))}>
                  <Symbol size={20}>edit</Symbol>
                  <span class="label">
                    <Trans>Edit Profile</Trans>
                  </span>
                </button>
                <div class="sep" />
                <button
                  class="row"
                  data-open={statusOpen() ? "" : undefined}
                  onMouseEnter={(e) => openFlyout(e.currentTarget)}
                  onMouseLeave={closeFlyoutSoon}
                  onClick={(e) => (statusOpen() ? setStatusOpen(false) : openFlyout(e.currentTarget))}
                >
                  <span class="presence">
                    <UserStatus size="12" status={currentPresence().id} />
                  </span>
                  <span class="label">{currentPresence().label()}</span>
                  <span class="chev">
                    <Symbol size={20}>chevron_right</Symbol>
                  </span>
                </button>
                <Show when={me().status?.text}>
                  <div class="sep" />
                  <button class="row" onClick={() => user()?.edit({ remove: ["StatusText"] })}>
                    <Symbol size={20}>backspace</Symbol>
                    <span class="label">
                      <Trans>Clear status</Trans>
                    </span>
                  </button>
                </Show>
              </div>

              <div class="group">
                <Show when={shop()?.milestones.filter((m) => !m.done)}>
                  {(open) => (
                    <Show when={open().length}>
                      <button class="row" onClick={go(() => navigate("/shop?tab=challenges"))}>
                        <Symbol size={20}>flag</Symbol>
                        <span class="label">
                          <Trans>Challenges</Trans>
                          <small>
                            {(() => {
                              const count = open().length;
                              const coins = open().reduce((n, m) => n + m.coins, 0).toLocaleString();
                              return t`${count} left · up to ${coins} coins`;
                            })()}
                          </small>
                        </span>
                        <span class="chev">
                          <Symbol size={20}>chevron_right</Symbol>
                        </span>
                      </button>
                      <div class="sep" />
                    </Show>
                  )}
                </Show>
                <button class="row" onClick={go(() => navigate("/shop"))}>
                  <GangCoin size={20} />
                  <span class="label">
                    <Trans>Gang Shop</Trans>
                  </span>
                  <span class="coins">{balanceText()}</span>
                </button>
                <div class="sep" />
                <button class="row" onClick={go(() => openModal({ type: "user_profile", user: me() }))}>
                  <Symbol size={20}>account_circle</Symbol>
                  <span class="label">
                    <Trans>View full profile</Trans>
                  </span>
                </button>
                <div class="sep" />
                <button class="row" onClick={go(() => navigator.clipboard.writeText(me().id))}>
                  <Symbol size={20}>badge</Symbol>
                  <span class="label">
                    <Trans>Copy user ID</Trans>
                  </span>
                </button>
              </div>
            </>
          )}
        </Show>
      </Popout>
      <Show when={statusOpen()}>
        <Flyout onContextMenu={(e) => e.preventDefault()}
          ref={flyout}
          style={{ left: `${flyPos().left}px`, top: `${flyPos().top}px` }}
          onMouseEnter={keepFlyout}
          onMouseLeave={closeFlyoutSoon}
        >
          <For each={PRESENCES}>
            {(p) => (
              <button class="opt" data-active={p.id === currentPresence().id ? "" : undefined} onClick={() => setPresence(p.id)}>
                <span class="presence">
                  <UserStatus size="10" status={p.id} />
                </span>
                <span class="label">
                  {p.label()}
                  <Show when={p.hint}>
                    <small>{p.hint!()}</small>
                  </Show>
                </span>
                <Show when={p.id === currentPresence().id}>
                  <Symbol size={18}>check</Symbol>
                </Show>
              </button>
            )}
          </For>
        </Flyout>
      </Show>
    </Portal>
  );
}

const Panel = styled("div", {
  base: {
    position: "relative",
    flexShrink: 0,
    display: "flex",
    alignItems: "center",
    gap: "4px",
    margin: "0 8px 8px",
    padding: "6px",
    borderRadius: "16px",
    overflow: "hidden",
    isolation: "isolate",
    clipPath: "inset(0 round 16px)",
    background: "var(--md-sys-color-surface-container-high)",
    boxShadow: "0 8px 24px -12px rgba(0, 0, 0, 0.5), inset 0 0 0 1px rgba(255, 255, 255, 0.04)",
    "& .plate": {
      position: "absolute",
      inset: 0,
      backgroundSize: "cover",
      backgroundPosition: "center",
      opacity: 0.55,
      maskImage: "linear-gradient(90deg, transparent 0%, #000 45%)",
      pointerEvents: "none",
      zIndex: 0,
      borderRadius: "inherit",
    },
    "&[data-plate]::after": {
      content: '""',
      position: "absolute",
      inset: 0,
      pointerEvents: "none",
      background: "linear-gradient(90deg, var(--md-sys-color-surface-container-high) 25%, rgba(0, 0, 0, 0.25))",
    },
    "& > :not(.plate)": { position: "relative", zIndex: 1 },
    "&::after": { zIndex: 0 },
    "& .me": {
      flex: 1,
      minWidth: 0,
      display: "flex",
      alignItems: "center",
      gap: "8px",
      padding: "3px 6px 3px 3px",
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      textAlign: "left",
      color: "var(--md-sys-color-on-surface)",
      background: "transparent",
      transition: "background 0.15s",
      _hover: { background: "color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)" },
    },
    "& .me[data-open]": { background: "rgba(255, 255, 255, 0.1)" },
    "& .who": { flex: 1, minWidth: 0, display: "flex", flexDirection: "column", lineHeight: 1.25 },
    "& .name": { display: "block", minWidth: 0, fontSize: "14px", fontWeight: 700 },
    "& .sub": { position: "relative", height: "16px", overflow: "hidden", fontSize: "12px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .sub > span": {
      position: "absolute",
      inset: 0,
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
      transition: "transform 0.22s cubic-bezier(.22,1,.36,1), opacity 0.18s",
    },
    "& .sub .handle": { transform: "translateY(100%)", opacity: 0 },
    "& .me:hover .sub .status": { transform: "translateY(-100%)", opacity: 0 },
    "& .me:hover .sub .handle": { transform: "translateY(0)", opacity: 1 },
    "& .tools": { display: "flex", alignItems: "center", gap: "2px", flexShrink: 0 },
    "& .tool": {
      display: "grid",
      placeItems: "center",
      width: "32px",
      height: "32px",
      border: "none",
      borderRadius: "9px",
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "transparent",
      transition: "background 0.15s, color 0.15s",
      _hover: { color: "var(--md-sys-color-on-surface)", background: "color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)" },
    },
    "& .tool[data-off]": { color: "#f87171", background: "rgba(239, 68, 68, 0.14)" },
    "& .tool[data-off]:hover": { background: "rgba(239, 68, 68, 0.24)" },
    "& .gear:hover span": { transform: "rotate(60deg)" },
    "& .gear span": { transition: "transform 0.3s" },
  },
});

const Popout = styled("div", {
  base: {
    position: "fixed",
    zIndex: 100,
    width: "320px",
    maxHeight: "calc(100vh - 100px)",
    overflowY: "auto",
    scrollbarWidth: "none",
    "&::-webkit-scrollbar": { display: "none" },
    overscrollBehavior: "contain",
    paddingBottom: "10px",
    borderRadius: "20px",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container)",
    boxShadow: "0 24px 60px -16px rgba(0, 0, 0, 0.65), inset 0 0 0 1px rgba(255, 255, 255, 0.05)",
    animation: "gangioFadeUp 0.22s cubic-bezier(.22,1,.36,1) both",
    "& .banner": { height: "96px", backgroundSize: "cover", backgroundPosition: "center" },
    "& .banner[data-empty]": {
      background: "linear-gradient(135deg, color-mix(in srgb, var(--md-sys-color-primary) 55%, #000), color-mix(in srgb, var(--md-sys-color-primary) 20%, #000))",
    },
    "& .head": { position: "relative", display: "flex", alignItems: "flex-start", gap: "8px", padding: "0 14px", marginTop: "-42px" },
    "& .avatar": {
      flexShrink: 0,
      borderRadius: "50%",
      padding: "5px",
      background: "var(--md-sys-color-surface-container)",
    },
    "& .bubble": {
      position: "relative",
      minWidth: 0,
      marginTop: "46px",
      padding: "7px 12px",
      border: "none",
      borderRadius: "16px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "12px",
      fontWeight: 600,
      textAlign: "left",
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-high)",
      transition: "background 0.15s",
      _hover: { background: "var(--md-sys-color-surface-container-highest)" },
    },
    "& .bubble .text": { display: "block", lineClamp: "2", wordBreak: "break-word" },
    "& .bubble .add": { display: "inline-flex", alignItems: "center", gap: "5px", fontStyle: "italic", color: "var(--md-sys-color-on-surface-variant)" },
    "& .bubble .dot": { position: "absolute", borderRadius: "50%", background: "inherit" },
    "& .bubble .dot.a": { width: "10px", height: "10px", left: "-4px", top: "-2px" },
    "& .bubble .dot.b": { width: "5px", height: "5px", left: "-9px", top: "-8px" },
    "& .identity": { display: "flex", flexDirection: "column", gap: "3px", padding: "8px 16px 4px" },
    "& .identity .name": { fontSize: "20px", fontWeight: 800, lineHeight: 1.2, wordBreak: "break-word" },
    "& .handle": { display: "flex", alignItems: "center", flexWrap: "wrap", gap: "6px", fontSize: "13px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .badges": { display: "flex", marginTop: "4px" },
    "& .badges:not(:has(img, svg))": { display: "none" },
    "& .badges > div": { gap: "6px", flexWrap: "wrap" },
    "& .badges img, & .badges svg": { width: "20px !important", height: "20px !important" },
    "& .bio": { marginTop: "6px", fontSize: "13px", lineHeight: 1.5, wordBreak: "break-word", maxHeight: "96px", overflow: "hidden" },
    "& .group": {
      margin: "10px 10px 0",
      padding: "4px",
      borderRadius: "14px",
      background: "var(--md-sys-color-surface-container-high)",
    },
    "& .sep": { height: "1px", margin: "2px 10px", background: "var(--md-sys-color-outline-variant)", opacity: 0.4 },
    "& .row": {
      display: "flex",
      alignItems: "center",
      gap: "12px",
      width: "100%",
      padding: "9px 10px",
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "14px",
      fontWeight: 600,
      textAlign: "left",
      color: "var(--md-sys-color-on-surface)",
      background: "transparent",
      transition: "background 0.12s",
      _hover: { background: "color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)" },
    },
    "& .row > span:first-child": { color: "var(--md-sys-color-on-surface-variant)" },
    "& .row .label": { flex: 1, minWidth: 0, display: "flex", flexDirection: "column" },
    "& .row .label small": { fontSize: "11px", fontWeight: 500, color: "var(--md-sys-color-outline)" },
    "& .row .presence": { width: "20px", display: "grid", placeItems: "center" },
    "& .row.small": { padding: "7px 10px", fontSize: "13px" },
    "& .row.small[data-active]": { background: "color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)" },
    "& .row[data-open]": { background: "color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)" },
    "& .chev": { display: "grid", placeItems: "center", color: "var(--md-sys-color-outline)", transition: "transform 0.2s" },
    "& .coins": { fontSize: "13px", fontWeight: 800, color: "#34d399", fontVariantNumeric: "tabular-nums" },
  },
});

const Flyout = styled("div", {
  base: {
    position: "fixed",
    zIndex: 101,
    width: "250px",
    padding: "6px",
    borderRadius: "16px",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container)",
    boxShadow: "0 20px 50px -14px rgba(0, 0, 0, 0.65), inset 0 0 0 1px rgba(255, 255, 255, 0.05)",
    animation: "gangioFlyIn 0.18s cubic-bezier(.22,1,.36,1) both",
    "& .opt": {
      display: "flex",
      alignItems: "center",
      gap: "10px",
      width: "100%",
      padding: "9px 10px",
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "14px",
      fontWeight: 600,
      textAlign: "left",
      color: "inherit",
      background: "transparent",
      transition: "background 0.12s",
      _hover: { background: "color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)" },
    },
    "& .opt[data-active]": { background: "color-mix(in srgb, var(--md-sys-color-primary) 12%, transparent)" },
    "& .opt:hover": { background: "color-mix(in srgb, var(--md-sys-color-on-surface) 9%, transparent)" },
    "& .opt[data-active]:hover": { background: "color-mix(in srgb, var(--md-sys-color-primary) 20%, transparent)" },
    "& .opt:active": { transform: "scale(0.99)" },
    "& .opt > span:last-child": { color: "var(--md-sys-color-primary)" },
    "& .presence": { width: "18px", display: "grid", placeItems: "center", flexShrink: 0 },
    "& .label": { flex: 1, minWidth: 0, display: "flex", flexDirection: "column" },
    "& .label small": { fontSize: "11px", fontWeight: 500, color: "var(--md-sys-color-outline)" },
  },
});
