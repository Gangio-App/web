import { For, Show, createEffect, createResource, createSignal, onCleanup, onMount } from "solid-js";

import { keybind, keybindParts } from "@revolt/common/lib/keybinds";
import { FeatureCallout, FeatureNews } from "@revolt/app/interface/FeatureCallout";
import { openDecorationsOn } from "@revolt/app/interface/settings/user/profile/Decorations";
import { Portal } from "solid-js/web";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { useQuery } from "@tanstack/solid-query";
import type { API } from "stoat.js";
import { styled } from "styled-system/jsx";

import { GenesisIcon } from "@revolt/app/interface/GenesisIcon";
import { GangCoin } from "@revolt/app/interface/GangCoin";
import { ServerTag, TagPill } from "@revolt/app/interface/ServerTag";
import { useClient, useUser } from "@revolt/client";
import { Nameplate } from "@revolt/app/interface/Nameplate";
import { fetchShop, frameFor, plateFor, tagFor, tagOptions, wearTag } from "@revolt/common/lib/gangio";
import { BioMarkdown } from "@revolt/ui/components/features/profiles/BioMarkdown";
import { useModals } from "@revolt/modal";
import { useNavigate, useSmartParams } from "@revolt/routing";
import { useVoice } from "@revolt/rtc";
import { useState } from "@revolt/state";
import { Avatar, FitText, NameGlow, Profile, UserStatus } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { GenesisOffer } from "../GenesisOffer";
import { GameNow, playingNow } from "./GameNow";
import { VoiceConnected } from "./VoiceConnected";
import { ProfileEffectOverlay } from "@revolt/app/interface/ProfileEffect";
import { ProfileFrameOverlay } from "@revolt/app/interface/ProfileFrame";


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
  const [tagShown, setTagShown] = createSignal(false);
  const [newsShown, setNewsShown] = createSignal(false);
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
          <GameNow userId={me().id} />
          <VoiceConnected />
          <Panel
            onContextMenu={(e) => e.preventDefault()}
            ref={panel}
            data-plate={banner() && !plateFor(me().id) ? "" : undefined}
            data-np={plateFor(me().id) ? "" : undefined}
            data-joined={voice.channel() || playingNow() ? "" : undefined}
          >
            {/* a nameplate wins over the banner */}
            <Show
              when={plateFor(me().id)}
              fallback={
                <Show when={banner()}>
                  <div class="plate" style={{ "background-image": `url('${banner()}')` }} />
                </Show>
              }
            >
              <div class="plate np">
                <Nameplate userId={me().id} playing dim="strong" />
              </div>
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
                  <GenesisIcon userId={me().id} size={15} />
                </span>
                <span class="sub">
                  <span class="status">{me().status?.text || presenceLabel()}</span>
                  <span class="handle">{me().username}#{me().discriminator}</span>
                </span>
              </span>
            </button>
            <div class="tools">
              <button
                type="button"
                class="tool performance"
                aria-label={t`Streaming performance mode`}
                aria-pressed={voice.performanceMode()}
                onClick={() => voice.togglePerformanceMode()}
                use:floating={{
                  tooltip: {
                    placement: "top",
                    content: voice.performanceMode()
                      ? t`Streaming performance mode is on. Click to turn it off.`
                      : t`Reduce preview quality and limit 3D rooms to 30 FPS while sharing.`,
                  },
                }}
              >
                <Symbol size={20} fill={voice.performanceMode()}>sports_esports</Symbol>
              </button>
              <button
                class="tool"
                data-off={micOff() ? "" : undefined}
                onClick={() => voice.toggleMute()}
                use:floating={{ tooltip: { placement: "top", content: micOff() ? t`Unmute` : t`Mute`, keys: keybindParts(keybind("toggle_mute")) } }}
              >
                <Symbol size={20} fill>{micOff() ? "mic_off" : "mic"}</Symbol>
              </button>
              <button
                class="tool"
                data-off={voice.deafen() ? "" : undefined}
                onClick={() => voice.toggleDeafen()}
                use:floating={{
                  tooltip: { placement: "top", content: voice.deafen() ? t`Undeafen` : t`Deafen`, keys: keybindParts(keybind("toggle_deafen")) },
                }}
              >
                <Symbol size={20} fill>{voice.deafen() ? "headset_off" : "headphones"}</Symbol>
              </button>
              <button
                class="tool gear"
                onClick={() => openModal({ type: "settings", config: "user" })}
                use:floating={{ tooltip: { placement: "top", content: t`User Settings`, keys: keybindParts(keybind("open_settings")) } }}
              >
                <Symbol size={20} fill>settings</Symbol>
              </button>
            </div>
          </Panel>
          <TagOffer anchor={panel} hidden={open()} onShow={setTagShown} />
          <FeatureNews anchor={panel} hidden={open() || tagShown()} onShow={setNewsShown} />
          <GenesisOffer hidden={open() || tagShown() || newsShown() || !!voice.channel()} />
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
function TagOffer(props: { anchor: HTMLDivElement; hidden: boolean; onShow?: (shown: boolean) => void }) {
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

  createEffect(() => props.onShow?.(!!offer()));

  return (
    <Show when={offer()}>
      {(tag) => (
        <FeatureCallout
          anchor={props.anchor}
          art={<span style={{ display: "inline-flex", transform: "scale(1.25)" }}><TagPill server={tag().server} tag={tag()} size="md" /></span>}
          title={<Trans>You can now wear a tag from {tag().name}</Trans>}
          text={<Trans>Adopt this tag to show it next to your name across Gangio.</Trans>}
          primary={{
            label: <Trans>Adopt Tag</Trans>,
            disabled: busy(),
            onClick: async () => {
              setBusy(true);
              try {
                await wearTag(token(), tag().server);
                dismiss(tag().server);
              } finally {
                setBusy(false);
              }
            },
          }}
          secondary={{
            label: <Trans>All tags</Trans>,
            onClick: () => {
              dismiss(tag().server);
              openDecorationsOn("tag");
              openModal({ type: "settings", config: "user", context: { page: "decorations" } });
            },
          }}
          onClose={() => dismiss(tag().server)}
        />
      )}
    </Show>
  );
}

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
  let timeFlyout: HTMLDivElement | undefined;
  const [flyPos, setFlyPos] = createSignal({ left: 0, top: 0 });
  const [timerFor, setTimerFor] = createSignal<Presence & string>();
  const [timePos, setTimePos] = createSignal({ left: 0, top: 0 });
  let closeTimer: ReturnType<typeof setTimeout> | undefined;
  let timeCloseTimer: ReturnType<typeof setTimeout> | undefined;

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
    closeTimer = setTimeout(() => {
      setStatusOpen(false);
      setTimerFor(undefined);
    }, 180);
  };
  const keepFlyout = () => {
    clearTimeout(closeTimer);
    clearTimeout(timeCloseTimer);
  };

  function openTimeFlyout(p: Presence & string, row: HTMLElement) {
    keepFlyout();
    if (p === "Online") {
      setTimerFor(undefined);
      return;
    }
    const r = row.getBoundingClientRect();
    const f = flyout?.getBoundingClientRect();
    const height = 340;
    const left = (f?.right ?? flyPos().left + 250) + 6;
    setTimePos({
      left: left + 200 > window.innerWidth ? Math.max(8, (f?.left ?? flyPos().left) - 206) : left,
      top: Math.max(8, Math.min(r.top - 6, window.innerHeight - height - 8)),
    });
    setTimerFor(p);
  }
  const closeTimeSoon = () => {
    clearTimeout(timeCloseTimer);
    timeCloseTimer = setTimeout(() => setTimerFor(undefined), 180);
  };

  const rect = props.anchor.getBoundingClientRect();
  const pos = {
    left: `${rect.left}px`,
    bottom: `${window.innerHeight - rect.top + 8}px`,
  };

  function onDown(e: MouseEvent) {
    const target = e.target as Node;
    if (!card.contains(target) && !props.anchor.contains(target) && !flyout?.contains(target) && !timeFlyout?.contains(target)) props.onClose();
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

  // close first, then act once this click is over, so a modal it opens isn't closed by the same click
  const go = (fn: () => void) => () => {
    props.onClose();
    setTimeout(fn, 0);
  };

  let revertTimeout: number | undefined;
  const setPresence = (presence: Presence, durationMs = 0) => {
    clearTimeout(revertTimeout);
    localStorage.removeItem("gangio_status_timer");
    user()?.edit({ status: { presence } });
    if (durationMs > 0 && presence !== "Online") {
      const until = Date.now() + durationMs;
      localStorage.setItem("gangio_status_timer", String(until));
      revertTimeout = window.setTimeout(() => {
        if (localStorage.getItem("gangio_status_timer") !== String(until)) return;
        localStorage.removeItem("gangio_status_timer");
        user()?.edit({ status: { presence: "Online" } });
      }, durationMs);
    }
    setTimerFor(undefined);
    setStatusOpen(false);
  };

  const STATUS_DURATIONS = [
    { ms: 0, label: () => t`Until I change it` },
    { ms: 15 * 60_000, label: () => t`For 15 minutes` },
    { ms: 30 * 60_000, label: () => t`For 30 minutes` },
    { ms: 60 * 60_000, label: () => t`For 1 hour` },
    { ms: 3 * 60 * 60_000, label: () => t`For 3 hours` },
    { ms: 4 * 60 * 60_000, label: () => t`For 4 hours` },
    { ms: 8 * 60 * 60_000, label: () => t`For 8 hours` },
    { ms: 24 * 60 * 60_000, label: () => t`For 24 hours` },
    { ms: 3 * 24 * 60 * 60_000, label: () => t`For 3 days` },
  ];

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
        <ProfileFrameOverlay userId={user()?.id} />
        <ProfileEffectOverlay userId={user()?.id} />
        <div class="scroll">
        <Show when={user()}>
          {(me) => (
            <>
              <div class="banner" data-empty={props.banner ? undefined : ""} style={props.banner ? { "background-image": `url('${props.banner}')` } : undefined} />
              <div class="head">
                <div class="avatar" data-fx-anchor="" role="button" tabIndex={0}
                  aria-label={me().displayName}
                  style={{ cursor: "pointer" }}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.currentTarget.click(); } }}
                  onClick={go(() => {
                    const file = me().avatar;
                    if (file) openModal({ type: "image_viewer", file });
                    else openModal({ type: "settings", config: "user", page: "profile" });
                  })}>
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
                  <GenesisIcon userId={me().id} size={14} />
                  <ServerTag userId={me().id} />
                </div>
                <div class="badges">
                  <Profile.Badges user={me()} compact />
                </div>
                <Show when={props.bio}>
                  <div class="bio">
                    <BioMarkdown user={me()} content={props.bio!} />
                  </div>
                </Show>
              </div>

              <div class="group">
                <button class="row" onClick={go(() => openModal({ type: "settings", config: "user", page: "profile" }))}>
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
        </div>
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
              <button
                class="opt"
                data-active={p.id === currentPresence().id ? "" : undefined}
                onMouseEnter={(e) => openTimeFlyout(p.id, e.currentTarget)}
                onMouseLeave={closeTimeSoon}
                onClick={() => setPresence(p.id)}
              >
                <span class="presence">
                  <UserStatus size="10" status={p.id} />
                </span>
                <span class="label">
                  {p.label()}
                  <Show when={p.hint}>
                    <small>{p.hint!()}</small>
                  </Show>
                </span>
                <Show
                  when={p.id !== "Online"}
                  fallback={
                    <Show when={p.id === currentPresence().id}>
                      <Symbol size={18}>check</Symbol>
                    </Show>
                  }
                >
                  <Symbol size={18}>chevron_right</Symbol>
                </Show>
              </button>
            )}
          </For>
        </Flyout>
      </Show>
      <Show when={statusOpen() && timerFor()}>
        {(targetPresence) => (
          <Flyout
            onContextMenu={(e) => e.preventDefault()}
            ref={timeFlyout}
            style={{ left: `${timePos().left}px`, top: `${timePos().top}px`, width: "200px" }}
            onMouseEnter={keepFlyout}
            onMouseLeave={closeFlyoutSoon}
          >
            <For each={STATUS_DURATIONS}>
              {(d) => (
                <button class="opt" onClick={() => setPresence(targetPresence(), d.ms)}>
                  <span class="label">{d.label()}</span>
                </button>
              )}
            </For>
          </Flyout>
        )}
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
    alignSelf: "stretch",
    contain: "inline-size",
    minWidth: 0,
    minHeight: "56px",
    boxSizing: "border-box",
    margin: "0 8px 8px",
    padding: "6px 6px 6px 3px",
    borderRadius: "16px",
    overflow: "hidden",
    isolation: "isolate",
    clipPath: "inset(0 round 16px)",
    background: "color-mix(in srgb, var(--md-sys-color-surface-container-high) 94%, transparent)",
    backdropFilter: "blur(14px)",
    boxShadow:
      "0 14px 34px -10px rgba(0, 0, 0, 0.65), 0 2px 6px rgba(0, 0, 0, 0.25), inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
    transition: "box-shadow var(--transitions-medium)",
    "&:hover": {
      boxShadow:
        "0 16px 38px -10px rgba(0, 0, 0, 0.7), 0 2px 6px rgba(0, 0, 0, 0.25), inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 12%, transparent)",
    },
    "& .plate": {
      position: "absolute",
      inset: 0,
      backgroundSize: "cover",
      backgroundPosition: "center",
      opacity: 0.42,
      // the banner only shows on the right and fades out on every edge
      maskImage: "radial-gradient(120% 140% at 100% 50%, #000 20%, transparent 72%)",
      pointerEvents: "none",
      zIndex: 0,
      borderRadius: "inherit",
    },
    "& .plate.np": { opacity: 1, maskImage: "none", isolation: "isolate" },
    // The plate fades out under the account controls. Inherit the actual theme ink.
    "&[data-plate]::after": {
      content: '""',
      position: "absolute",
      inset: 0,
      pointerEvents: "none",
      background: "linear-gradient(90deg, var(--md-sys-color-surface-container-high) 30%, transparent 80%)",
    },
    "& > :not(.plate)": { position: "relative", zIndex: 1 },
    // under the voice card: the two read as one card
    "&[data-joined]": {
      borderRadius: "0 0 16px 16px",
      clipPath: "inset(0 -40px -40px -40px round 0 0 16px 16px)",
    },
    "&::after": { zIndex: 0 },
    "& .me": {
      flex: 1,
      minWidth: 0,
      display: "flex",
      alignItems: "center",
      gap: "8px",
      padding: "3px 6px 3px 0",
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
    "& .me > svg": { flexShrink: 0 },
    "& .who": { overflow: "hidden", flex: 1, minWidth: 0, display: "flex", flexDirection: "column", lineHeight: 1.25 },
    "& .name": { display: "flex", alignItems: "center", gap: "5px", minWidth: 0, fontSize: "14px", fontWeight: 700 },
    "& .name > :first-child": { minWidth: 0 },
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
    "& .tools": { position: "relative", marginLeft: "auto", display: "flex", alignItems: "center", gap: "2px", flexShrink: 0 },
    "& .tool": {
      display: "grid",
      placeItems: "center",
      padding: 0,
      flexShrink: 0,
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
    "& .performance[aria-pressed=true]": { color: "var(--md-sys-color-on-primary-container)", background: "var(--md-sys-color-primary-container)" },
    "& .performance:active": { transform: "scale(.92)" },
    "& .gear:hover span": { transform: "rotate(60deg)" },
    "& .gear span": { transition: "transform 0.3s" },
  },
});

const Popout = styled("div", {
  base: {
    position: "fixed",
    zIndex: 100,
    width: "320px",
    borderRadius: "20px",
    // the scroll lives inside so a profile frame can sit on the edges
    "& > .scroll": {
      maxHeight: "calc(100vh - 100px)",
      overflowY: "auto",
      scrollbarWidth: "none",
      overscrollBehavior: "contain",
      paddingBottom: "10px",
      borderRadius: "inherit",
    },
    "& > .scroll::-webkit-scrollbar": { display: "none" },
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container)",
    boxShadow: "0 24px 60px -16px rgba(0, 0, 0, 0.65), inset 0 0 0 1px rgba(255, 255, 255, 0.05)",
    // opens smoothly: rises a little and grows out of the user panel below it
    animation: "gangioMenuRise 0.24s cubic-bezier(.23, 1, .32, 1) both",
    transformOrigin: "bottom left",
    willChange: "transform, opacity",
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
