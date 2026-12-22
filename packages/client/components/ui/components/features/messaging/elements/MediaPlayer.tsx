import { JSX, Show, createSignal, onCleanup } from "solid-js";

import { useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { Symbol } from "@revolt/ui/components/utils/Symbol";
import { floating as attachFloating } from "@revolt/ui/directives";

/** 0:27, 1:02:05 */
function clock(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) seconds = 0;
  const s = Math.floor(seconds % 60);
  const m = Math.floor(seconds / 60) % 60;
  const h = Math.floor(seconds / 3600);
  const ss = s.toString().padStart(2, "0");
  return h ? `${h}:${m.toString().padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

/** Remember the last volume across players */
const VOLUME_KEY = "gangio:player-volume";
const savedVolume = () => {
  const v = Number(localStorage.getItem(VOLUME_KEY));
  return Number.isFinite(v) && v >= 0 && v <= 1 && localStorage.getItem(VOLUME_KEY) !== null ? v : 1;
};

/** State + handlers shared by the video and audio players */
function usePlayer() {
  let media: HTMLMediaElement | undefined;
  const [playing, setPlaying] = createSignal(false);
  const [time, setTime] = createSignal(0);
  const [duration, setDuration] = createSignal(0);
  const [buffered, setBuffered] = createSignal(0);
  const [volume, setVolumeSignal] = createSignal(savedVolume());
  const [muted, setMuted] = createSignal(false);
  const [hover, setHover] = createSignal<{ x: number; time: number }>();
  const [seeking, setSeeking] = createSignal(false);

  const bind = (el: HTMLMediaElement) => {
    media = el;
    el.volume = volume();
    el.addEventListener("play", () => setPlaying(true));
    el.addEventListener("pause", () => setPlaying(false));
    el.addEventListener("ended", () => setPlaying(false));
    el.addEventListener("timeupdate", () => !seeking() && setTime(el.currentTime));
    el.addEventListener("loadedmetadata", () => setDuration(el.duration));
    el.addEventListener("durationchange", () => setDuration(el.duration));
    el.addEventListener("progress", () => {
      if (el.buffered.length) setBuffered(el.buffered.end(el.buffered.length - 1));
    });
    el.addEventListener("volumechange", () => {
      setMuted(el.muted);
      setVolumeSignal(el.volume);
    });
  };

  const toggle = () => {
    if (!media) return;
    if (media.paused) {
      // only one player makes noise at a time
      document.querySelectorAll<HTMLMediaElement>("video[data-gangio-player], audio[data-gangio-player]").forEach(
        (other) => other !== media && other.pause(),
      );
      void media.play().catch(() => void 0);
    } else media.pause();
  };

  const seekTo = (seconds: number) => {
    if (!media || !duration()) return;
    media.currentTime = Math.max(0, Math.min(duration(), seconds));
    setTime(media.currentTime);
  };

  const setVolume = (v: number) => {
    if (!media) return;
    media.volume = v;
    media.muted = v === 0;
    localStorage.setItem(VOLUME_KEY, String(v));
  };

  const toggleMute = () => {
    if (!media) return;
    if (media.muted || media.volume === 0) {
      media.muted = false;
      if (media.volume === 0) media.volume = 0.5;
    } else media.muted = true;
  };

  /** Pointer handling for a seek bar element */
  const seekBar = (bar: HTMLDivElement) => {
    const ratioAt = (clientX: number) => {
      const r = bar.getBoundingClientRect();
      return Math.max(0, Math.min(1, (clientX - r.left) / r.width));
    };
    const move = (e: PointerEvent) => {
      const ratio = ratioAt(e.clientX);
      setHover({ x: ratio * 100, time: ratio * duration() });
      if (seeking()) setTime(ratio * duration());
    };
    bar.addEventListener("pointermove", move);
    bar.addEventListener("pointerleave", () => !seeking() && setHover(undefined));
    bar.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      bar.setPointerCapture(e.pointerId);
      setSeeking(true);
      move(e);
    });
    const end = (e: PointerEvent) => {
      if (!seeking()) return;
      setSeeking(false);
      seekTo(ratioAt(e.clientX) * duration());
      if (!bar.matches(":hover")) setHover(undefined);
    };
    bar.addEventListener("pointerup", end);
    bar.addEventListener("pointercancel", end);
  };

  const progress = () => (duration() ? (time() / duration()) * 100 : 0);
  const loaded = () => (duration() ? Math.min(100, (buffered() / duration()) * 100) : 0);
  const volumeIcon = () =>
    muted() || volume() === 0 ? "volume_off" : volume() < 0.5 ? "volume_down" : "volume_up";

  return {
    bind, toggle, seekTo, setVolume, toggleMute, seekBar,
    playing, time, duration, volume, muted, hover, progress, loaded, volumeIcon,
    media: () => media,
  };
}

/** Seek bar with buffered/played fill and a hover time bubble */
function SeekBar(props: { player: ReturnType<typeof usePlayer> }) {
  const p = props.player;
  return (
    <Track ref={p.seekBar} role="slider" aria-valuemin={0} aria-valuemax={p.duration()} aria-valuenow={p.time()}>
      <div class="rail">
        <div class="loaded" style={{ width: `${p.loaded()}%` }} />
        <div class="played" style={{ width: `${p.progress()}%` }} />
        <Show when={p.hover()}>
          <div class="ghost" style={{ width: `${p.hover()!.x}%` }} />
        </Show>
      </div>
      <div class="thumb" style={{ left: `${p.progress()}%` }} />
      <Show when={p.hover()}>
        <div class="bubble" style={{ left: `${p.hover()!.x}%` }}>
          {clock(p.hover()!.time)}
        </div>
      </Show>
    </Track>
  );
}

function Volume(props: { player: ReturnType<typeof usePlayer> }) {
  const { t } = useLingui();
  const p = props.player;
  return (
    <VolumeBase>
      <IconButton type="button" title={p.muted() ? t`Unmute` : t`Mute`} onClick={p.toggleMute}>
        <Symbol size={22}>{p.volumeIcon()}</Symbol>
      </IconButton>
      <input
        type="range"
        min="0"
        max="1"
        step="0.01"
        aria-label={t`Volume`}
        value={p.muted() ? 0 : p.volume()}
        style={{ "--fill": `${(p.muted() ? 0 : p.volume()) * 100}%` }}
        onInput={(e) => p.setVolume(Number(e.currentTarget.value))}
      />
    </VolumeBase>
  );
}

/**
 * Video player with Gangio controls
 */
export function VideoPlayer(props: {
  src?: string;
  poster?: string;
  ref?: (el: HTMLVideoElement) => void;
  floating?: JSX.Directives["floating"];
}) {
  const { t } = useLingui();
  const p = usePlayer();
  let root: HTMLDivElement | undefined;
  const [idle, setIdle] = createSignal(false);
  const [fullscreen, setFullscreen] = createSignal(false);
  const [started, setStarted] = createSignal(false);

  let idleTimer: ReturnType<typeof setTimeout> | undefined;
  const wake = () => {
    setIdle(false);
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => p.playing() && setIdle(true), 2200);
  };
  onCleanup(() => clearTimeout(idleTimer));

  const onFullscreen = () => setFullscreen(document.fullscreenElement === root);
  document.addEventListener("fullscreenchange", onFullscreen);
  onCleanup(() => document.removeEventListener("fullscreenchange", onFullscreen));

  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void root?.requestFullscreen().catch(() => void 0);
  };

  const play = () => {
    setStarted(true);
    p.toggle();
    wake();
  };

  const onKey = (e: KeyboardEvent) => {
    const keys: Record<string, () => void> = {
      " ": play,
      k: play,
      ArrowRight: () => p.seekTo(p.time() + 5),
      ArrowLeft: () => p.seekTo(p.time() - 5),
      m: p.toggleMute,
      f: toggleFullscreen,
    };
    const fn = keys[e.key];
    if (fn) {
      e.preventDefault();
      e.stopPropagation();
      fn();
      wake();
    }
  };

  return (
    <VideoBase
      ref={root}
      tabIndex={0}
      data-idle={idle() && p.playing() ? "" : undefined}
      data-fullscreen={fullscreen() ? "" : undefined}
      onPointerMove={wake}
      onKeyDown={onKey}
    >
      <video
        data-gangio-player
        preload="metadata"
        playsinline
        src={props.src}
        poster={props.poster}
        ref={(el) => {
          p.bind(el);
          props.ref?.(el);
        }}
        use:floating={props.floating}
        onClick={play}
        onDblClick={toggleFullscreen}
      />

      <Show when={!p.playing()}>
        <BigPlay type="button" aria-label={t`Play`} onClick={play} data-started={started() ? "" : undefined}>
          <Symbol size={34} fill>
            play_arrow
          </Symbol>
        </BigPlay>
      </Show>

      <Controls onClick={(e) => e.stopPropagation()}>
        <IconButton type="button" title={p.playing() ? t`Pause` : t`Play`} onClick={play}>
          <Symbol size={24} fill>
            {p.playing() ? "pause" : "play_arrow"}
          </Symbol>
        </IconButton>
        <span class="time">
          {clock(p.time())} / {clock(p.duration())}
        </span>
        <SeekBar player={p} />
        <Volume player={p} />
        <IconButton type="button" title={fullscreen() ? t`Exit full screen` : t`Full screen`} onClick={toggleFullscreen}>
          <Symbol size={22}>{fullscreen() ? "fullscreen_exit" : "fullscreen"}</Symbol>
        </IconButton>
      </Controls>
    </VideoBase>
  );
}

/**
 * Compact audio player
 */
export function AudioPlayer(props: { src?: string; floating?: JSX.Directives["floating"] }) {
  const { t } = useLingui();
  const p = usePlayer();
  return (
    <AudioBase ref={(el: HTMLElement) => props.floating && attachFloating(el, () => props.floating!)}>
      <audio data-gangio-player preload="metadata" src={props.src} ref={p.bind} />
      <PlayCircle type="button" title={p.playing() ? t`Pause` : t`Play`} onClick={p.toggle}>
        <Symbol size={22} fill>
          {p.playing() ? "pause" : "play_arrow"}
        </Symbol>
      </PlayCircle>
      <span class="time">{clock(p.time())}</span>
      <SeekBar player={p} />
      <span class="time">{clock(p.duration())}</span>
      <Volume player={p} />
    </AudioBase>
  );
}

const IconButton = styled("button", {
  base: {
    flexShrink: 0,
    display: "grid",
    placeItems: "center",
    width: "34px",
    height: "34px",
    padding: 0,
    border: "none",
    borderRadius: "8px",
    cursor: "pointer",
    color: "inherit",
    background: "transparent",
    transition: "background 0.12s, transform 0.12s",
    _hover: { background: "rgba(255, 255, 255, 0.12)" },
    _active: { transform: "scale(0.92)" },
  },
});

const Track = styled("div", {
  base: {
    position: "relative",
    flex: 1,
    minWidth: "60px",
    height: "20px",
    display: "flex",
    alignItems: "center",
    cursor: "pointer",
    touchAction: "none",
    "& .rail": {
      position: "relative",
      width: "100%",
      height: "4px",
      borderRadius: "999px",
      overflow: "hidden",
      background: "rgba(255, 255, 255, 0.22)",
      transition: "height 0.12s",
    },
    "&:hover .rail": { height: "6px" },
    "& .rail > div": { position: "absolute", top: 0, bottom: 0, left: 0 },
    "& .loaded": { background: "rgba(255, 255, 255, 0.28)" },
    "& .ghost": { background: "rgba(255, 255, 255, 0.25)" },
    "& .played": { background: "var(--md-sys-color-primary)", zIndex: 1 },
    "& .thumb": {
      position: "absolute",
      top: "50%",
      width: "12px",
      height: "12px",
      marginLeft: "-6px",
      marginTop: "-6px",
      borderRadius: "50%",
      background: "var(--md-sys-color-primary)",
      boxShadow: "0 1px 4px rgba(0, 0, 0, 0.4)",
      transform: "scale(0)",
      transition: "transform 0.12s",
      zIndex: 2,
    },
    "&:hover .thumb": { transform: "scale(1)" },
    "& .bubble": {
      position: "absolute",
      bottom: "calc(100% + 8px)",
      transform: "translateX(-50%)",
      padding: "4px 8px",
      borderRadius: "6px",
      fontSize: "12px",
      fontWeight: 700,
      fontVariantNumeric: "tabular-nums",
      color: "#fff",
      background: "#000",
      whiteSpace: "nowrap",
      pointerEvents: "none",
      animation: "gangioPopIn 0.16s cubic-bezier(0.34, 1.4, 0.64, 1) both",
      transformOrigin: "bottom center",
    },
  },
});

const VolumeBase = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    flexShrink: 0,
    "& input": {
      appearance: "none",
      width: 0,
      height: "4px",
      opacity: 0,
      margin: 0,
      borderRadius: "999px",
      cursor: "pointer",
      outline: "none",
      transition: "width 0.18s ease, opacity 0.18s ease, margin 0.18s ease",
      background:
        "linear-gradient(to right, #fff var(--fill), rgba(255, 255, 255, 0.25) var(--fill))",
    },
    "&:hover input, &:focus-within input": { width: "72px", opacity: 1, margin: "0 8px 0 4px" },
    "& input::-webkit-slider-thumb": {
      appearance: "none",
      width: "12px",
      height: "12px",
      borderRadius: "50%",
      background: "#fff",
    },
    "& input::-moz-range-thumb": { width: "12px", height: "12px", border: "none", borderRadius: "50%", background: "#fff" },
  },
});

const Controls = styled("div", {
  base: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    display: "flex",
    alignItems: "center",
    gap: "6px",
    padding: "6px 8px",
    color: "#fff",
    background: "rgba(0, 0, 0, 0.62)",
    backdropFilter: "blur(6px)",
    transition: "opacity 0.2s ease, transform 0.2s ease",
    "& .time": {
      flexShrink: 0,
      padding: "0 4px",
      fontSize: "12.5px",
      fontWeight: 600,
      fontVariantNumeric: "tabular-nums",
      fontFamily: "var(--fonts-monospace, monospace)",
    },
  },
});

const BigPlay = styled("button", {
  base: {
    position: "absolute",
    top: "50%",
    left: "50%",
    width: "64px",
    height: "64px",
    margin: "-40px 0 0 -32px",
    display: "grid",
    placeItems: "center",
    border: "none",
    borderRadius: "50%",
    cursor: "pointer",
    color: "#fff",
    background: "rgba(0, 0, 0, 0.6)",
    animation: "gangioPopIn 0.22s cubic-bezier(0.34, 1.4, 0.64, 1) both",
    transition: "background 0.12s, transform 0.12s",
    _hover: { background: "var(--md-sys-color-primary)", transform: "scale(1.06)" },
  },
});

const VideoBase = styled("div", {
  base: {
    position: "relative",
    width: "100%",
    height: "100%",
    overflow: "hidden",
    borderRadius: "var(--borderRadius-md)",
    background: "#000",
    outline: "none",
    containerType: "inline-size",
    "@container (max-width: 320px)": { "& .time": { display: "none" } },
    "& video": { display: "block", width: "100%", height: "100%", objectFit: "contain", cursor: "pointer" },
    "&[data-idle]": { cursor: "none" },
    "&[data-idle] video": { cursor: "none" },
    "&[data-idle] > div:last-child": { opacity: 0, transform: "translateY(6px)", pointerEvents: "none" },
    "&[data-fullscreen]": { borderRadius: 0 },
    "&:focus-visible": { boxShadow: "0 0 0 2px var(--md-sys-color-primary)" },
  },
});

const PlayCircle = styled("button", {
  base: {
    flexShrink: 0,
    display: "grid",
    placeItems: "center",
    width: "36px",
    height: "36px",
    border: "none",
    borderRadius: "50%",
    cursor: "pointer",
    color: "var(--md-sys-color-on-primary)",
    background: "var(--md-sys-color-primary)",
    transition: "transform 0.12s",
    _hover: { transform: "scale(1.06)" },
    _active: { transform: "scale(0.94)" },
  },
});

const AudioBase = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    width: "100%",
    height: "100%",
    padding: "0 4px",
    color: "inherit",
    "& audio": { display: "none" },
    "& .time": {
      flexShrink: 0,
      fontSize: "12px",
      fontWeight: 600,
      fontVariantNumeric: "tabular-nums",
      opacity: 0.85,
    },
    "& .rail": { background: "color-mix(in srgb, currentColor 22%, transparent)" },
    "& .loaded, & .ghost": { background: "color-mix(in srgb, currentColor 18%, transparent)" },
    "& button:not(:first-of-type):hover": { background: "color-mix(in srgb, currentColor 12%, transparent)" },
    "& input": {
      background:
        "linear-gradient(to right, currentColor var(--fill), color-mix(in srgb, currentColor 25%, transparent) var(--fill)) !important",
    },
    "& input::-webkit-slider-thumb": { background: "currentColor !important" },
  },
});
