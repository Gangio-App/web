import { Show, createEffect, createSignal, onCleanup, onMount } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { useState } from "@revolt/state";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

interface WatchState {
  video: string;
  playing: boolean;
  position: number;
  at: number;
  by: string;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
declare global {
  interface Window {
    YT?: any;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytReady: Promise<any> | undefined;
function loadYouTube(): Promise<any> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (!ytReady) {
    ytReady = new Promise((resolve) => {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        prev?.();
        resolve(window.YT);
      };
      const s = document.createElement("script");
      s.src = "https://www.youtube.com/iframe_api";
      document.head.appendChild(s);
    });
  }
  return ytReady;
}

/** Pull the video id out of any common YouTube link */
export function parseYouTube(input: string): string | undefined {
  const s = input.trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
  try {
    const url = new URL(s.startsWith("http") ? s : `https://${s}`);
    const host = url.hostname.replace(/^www\.|^m\.|^music\./, "");
    if (host === "youtu.be") return url.pathname.slice(1, 12) || undefined;
    if (host === "youtube.com" || host === "youtube-nocookie.com") {
      const v = url.searchParams.get("v");
      if (v) return v.slice(0, 11);
      const m = url.pathname.match(/^\/(?:shorts|embed|live)\/([A-Za-z0-9_-]{11})/);
      if (m) return m[1];
    }
  } catch {
    // not a url
  }
}

const DRIFT = 1.5; // seconds of drift before we correct

/**
 * Synced YouTube player for everyone in a voice channel
 */
export function WatchTogether(props: {
  channelId: string;
  /** Show the link box (opened from the call's Watch together button) */
  open?: boolean;
  onClose?: () => void;
  /** Play inside this element instead (the 3D room's TV) */
  target?: HTMLElement;
  /** Whether something is playing */
  onActive?: (active: boolean) => void;
}) {
  const { t } = useLingui();
  const state = useState();
  const token = () => state.auth.getSession()?.token;

  const [session, setSession] = createSignal<WatchState | null>(null);
  const [offset, setOffset] = createSignal(0); // server clock - local clock
  const [picking, setPicking] = createSignal(false);
  const [link, setLink] = createSignal("");
  const [error, setError] = createSignal<string>();

  // the player lives in this element, which moves between our frame and the
  // room's TV; moving an iframe reloads it, so the player is rebuilt then
  const host = document.createElement("div");
  host.style.width = "100%";
  host.style.height = "100%";
  let player: any;
  let playerVideo: string | undefined;
  let applying = 0; // ignore player events until this time (we caused them)

  // ---- server ----
  onMount(() => {
    const es = new EventSource(`/api/watch/public/stream/${props.channelId}`);
    es.onmessage = (e) => {
      const data = JSON.parse(e.data) as { now: number; state: WatchState | null };
      setOffset(data.now - Date.now());
      setSession(data.state);
    };
    onCleanup(() => es.close());
  });

  async function control(action: string, extra: Record<string, unknown> = {}) {
    setError();
    const res = await fetch("/api/watch/public/control", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: token(), channel: props.channelId, action, ...extra }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? t`Something went wrong`);
      return false;
    }
    return true;
  }

  async function start() {
    const video = parseYouTube(link());
    if (!video) return setError(t`Paste a YouTube link`);
    if (await control("load", { video })) {
      setLink("");
      setPicking(false);
      props.onClose?.();
    }
  }

  // ---- player ----
  const expected = (s: WatchState) =>
    s.position + (s.playing ? (Date.now() + offset() - s.at) / 1000 : 0);

  function apply(s: WatchState) {
    if (!player?.getPlayerState) return;
    applying = Date.now() + 900;
    const want = expected(s);
    if (Math.abs((player.getCurrentTime?.() ?? 0) - want) > DRIFT) player.seekTo(want, true);
    const ps = player.getPlayerState();
    if (s.playing && ps !== 1 && ps !== 3) player.playVideo();
    if (!s.playing && ps === 1) player.pauseVideo();
  }

  createEffect(() => props.onActive?.(!!session()));
  onCleanup(() => props.onActive?.(false));

  const [slot, setSlot] = createSignal<HTMLElement>();
  const [moved, setMoved] = createSignal(0);
  createEffect(() => {
    const parent = props.target ?? slot();
    if (!parent || host.parentElement === parent) return;
    player?.destroy?.();
    player = undefined;
    playerVideo = undefined;
    parent.appendChild(host);
    setMoved((n) => n + 1);
  });

  createEffect(() => {
    const s = session();
    moved();
    if (!s) {
      player?.destroy?.();
      player = undefined;
      playerVideo = undefined;
      return;
    }
    if (!host.parentElement) return;
    if (player && playerVideo === s.video) return apply(s);

    loadYouTube().then((YT) => {
      if (!host.parentElement || session()?.video !== s.video) return;
      if (player && playerVideo !== s.video) {
        playerVideo = s.video;
        applying = Date.now() + 1500;
        player.loadVideoById(s.video, expected(s));
        return;
      }
      host.innerHTML = "";
      const el = document.createElement("div");
      host.appendChild(el);
      playerVideo = s.video;
      player = new YT.Player(el, {
        videoId: s.video,
        width: "100%",
        height: "100%",
        playerVars: { autoplay: 1, playsinline: 1, rel: 0, modestbranding: 1, start: Math.floor(expected(s)) },
        events: {
          onReady: () => session() && apply(session()!),
          onStateChange: (e: { data: number }) => {
            if (Date.now() < applying) return;
            const now = session();
            if (!now) return;
            const time = player.getCurrentTime();
            // 1 = playing, 2 = paused
            if (e.data === 1 && (!now.playing || Math.abs(time - expected(now)) > DRIFT)) {
              control("play", { position: time });
            } else if (e.data === 2 && now.playing) {
              control("pause", { position: time });
            }
          },
        },
      });
    });
  });

  // Gentle drift correction while playing
  const timer = setInterval(() => {
    const s = session();
    if (s?.playing && player?.getCurrentTime && Date.now() > applying) {
      if (Math.abs(player.getCurrentTime() - expected(s)) > DRIFT * 2) apply(s);
    }
  }, 5000);
  onCleanup(() => {
    clearInterval(timer);
    player?.destroy?.();
    host.remove();
  });

  return (
    <Show
      when={session()}
      fallback={
        <Show when={props.open}>
        <Launcher>
          <Show when={true}>
            <LinkRow
              onSubmit={(e) => {
                e.preventDefault();
                start();
              }}
            >
              <Symbol size={18}>smart_display</Symbol>
              <input
                autofocus
                value={link()}
                placeholder={t`Paste a YouTube link`}
                onInput={(e) => setLink(e.currentTarget.value)}
                onKeyDown={(e) => e.key === "Escape" && props.onClose?.()}
              />
              <button type="submit">
                <Trans>Play</Trans>
              </button>
            </LinkRow>
          </Show>
          <Show when={error()}>
            <ErrorText>{error()}</ErrorText>
          </Show>
        </Launcher>
        </Show>
      }
    >
      <Stage>
        <Frame
          ref={setSlot}
          data-away={props.target ? "" : undefined}
        />
        <Bar>
          <span class="live">
            <i />
            <Trans>Watching together</Trans>
          </span>
          <Show when={error()}>
            <ErrorText>{error()}</ErrorText>
          </Show>
          <BarButton onClick={() => setPicking((v) => !v)} title={t`Change video`}>
            <Symbol size={18}>swap_horiz</Symbol>
          </BarButton>
          <BarButton onClick={() => control("stop")} title={t`Stop`}>
            <Symbol size={18}>close</Symbol>
          </BarButton>
        </Bar>
        <Show when={picking()}>
          <LinkRow
            onSubmit={(e) => {
              e.preventDefault();
              start();
            }}
          >
            <input
              autofocus
              value={link()}
              placeholder={t`Paste a YouTube link`}
              onInput={(e) => setLink(e.currentTarget.value)}
            />
            <button type="submit">
              <Trans>Play</Trans>
            </button>
          </LinkRow>
        </Show>
      </Stage>
    </Show>
  );
}

const Launcher = styled("div", {
  base: { display: "flex", flexDirection: "column", alignItems: "center", gap: "6px", flexShrink: 0 },
});

const LinkRow = styled("form", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    width: "min(520px, 100%)",
    padding: "5px 5px 5px 14px",
    borderRadius: "999px",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container-high)",
    "& > span": { color: "var(--md-sys-color-primary)" },
    "& input": {
      flex: 1,
      minWidth: 0,
      border: "none",
      outline: "none",
      background: "transparent",
      color: "inherit",
      fontSize: "14px",
    },
    "& button": {
      padding: "7px 16px",
      borderRadius: "999px",
      border: "none",
      cursor: "pointer",
      fontWeight: 800,
      color: "var(--md-sys-color-on-primary)",
      background: "var(--md-sys-color-primary)",
    },
  },
});

const Stage = styled("div", {
  base: {
    flexShrink: 0,
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "8px",
    width: "100%",
  },
});

const Frame = styled("div", {
  base: {
    width: "min(100%, calc(55vh * 16 / 9))",
    aspectRatio: "16 / 9",
    borderRadius: "16px",
    overflow: "hidden",
    background: "#000",
    boxShadow: "0 12px 40px -12px rgba(0, 0, 0, 0.6)",
    "& iframe": { width: "100%", height: "100%", border: 0, display: "block" },
    // playing on the room's TV instead
    "&[data-away]": { display: "none" },
  },
});

const Bar = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "6px",
    width: "min(100%, calc(55vh * 16 / 9))",
    color: "var(--md-sys-color-on-surface-variant)",
    "& .live": { display: "inline-flex", alignItems: "center", gap: "8px", fontSize: "13px", fontWeight: 700, marginRight: "auto" },
    "& .live i": {
      width: "8px",
      height: "8px",
      borderRadius: "50%",
      background: "var(--md-sys-color-error)",
    },
  },
});

const BarButton = styled("button", {
  base: {
    display: "grid",
    placeItems: "center",
    width: "32px",
    height: "32px",
    borderRadius: "50%",
    border: "none",
    cursor: "pointer",
    color: "inherit",
    background: "var(--md-sys-color-surface-container-high)",
    _hover: { color: "var(--md-sys-color-on-surface)" },
  },
});

const ErrorText = styled("div", {
  base: { fontSize: "12px", fontWeight: 600, color: "var(--md-sys-color-error)" },
});
