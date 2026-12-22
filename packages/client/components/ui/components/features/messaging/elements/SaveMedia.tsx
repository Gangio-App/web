import { For, JSX, Show, createSignal, onCleanup, onMount } from "solid-js";

import { useLingui } from "@lingui-solid/solid/macro";
import { File, ImageEmbed, VideoEmbed } from "stoat.js";
import { styled } from "styled-system/jsx";

import { isSaved, mediaKind, savedMedia, toggleSaved } from "@revolt/common/lib/savedMedia";
import { useState } from "@revolt/state";
import { Symbol } from "@revolt/ui/components/utils/Symbol";
import { floating as attachFloating } from "@revolt/ui/directives";

/** Voice messages are uploaded under this name by the composer's recorder */
export const isVoiceMessage = (file?: File) => !!file?.filename?.startsWith("voice-message");

/**
 * Bookmark in the corner of an attachment: keeps it in the composer's Media tab
 */
export function SaveMediaButton(props: { file: File; inline?: boolean }) {
  const { t } = useLingui();
  const state = useState();
  const token = () => state.auth.getSession()?.token;
  savedMedia(token());
  const url = () => props.file.originalUrl;
  const [busy, setBusy] = createSignal(false);
  const kind = () =>
    isVoiceMessage(props.file) ? "audio" : mediaKind(props.file.contentType, props.file.filename);

  return (
    <Show when={kind() && url()}>
      <SaveButton
        data-inline={props.inline ? "" : undefined}
        data-on={isSaved(url()) ? "" : undefined}
        aria-label={isSaved(url()) ? t`Remove from saved media` : t`Save to media`}
        ref={(el: HTMLElement) => attachFloating(el, () => ({
          tooltip: { placement: "top", content: isSaved(url()) ? t`Saved` : t`Save to media` },
        }))}
        disabled={busy()}
        onClick={async (e) => {
          e.stopPropagation();
          setBusy(true);
          const meta = props.file.metadata as Partial<ImageEmbed & VideoEmbed>;
          await toggleSaved(token(), {
            url: url()!,
            kind: kind()!,
            name: props.file.filename ?? null,
            width: meta.width ?? null,
            height: meta.height ?? null,
          }).catch(() => {});
          setBusy(false);
        }}
      >
        <Symbol size={17} fill={isSaved(url())}>
          bookmark
        </Symbol>
      </SaveButton>
    </Show>
  );
}

/** Positions the save button over an image or video */
export function Saveable(props: { file: File; children: JSX.Element }) {
  return (
    <SaveableBase>
      {props.children}
      <SaveMediaButton file={props.file} />
    </SaveableBase>
  );
}

const SaveableBase = styled("div", {
  base: {
    position: "relative",
    width: "fit-content",
    maxWidth: "100%",
    "& > button": { opacity: 0 },
    "&:hover > button, & > button[data-on], & > button:focus-visible": { opacity: 1 },
  },
});

const SaveButton = styled("button", {
  base: {
    position: "absolute",
    top: "8px",
    right: "8px",
    zIndex: 2,
    display: "grid",
    placeItems: "center",
    width: "30px",
    height: "30px",
    border: "none",
    borderRadius: "9px",
    cursor: "pointer",
    color: "#fff",
    background: "rgba(0, 0, 0, 0.55)",
    backdropFilter: "blur(6px)",
    transition: "opacity 0.15s, background 0.15s, transform 0.12s",
    _hover: { background: "rgba(0, 0, 0, 0.75)" },
    "&:active": { transform: "scale(0.92)" },
    "&[data-on]": { color: "var(--md-sys-color-primary)" },
    "&[data-inline]": {
      position: "static",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "none",
      backdropFilter: "none",
      _hover: { color: "var(--md-sys-color-on-surface)", background: "var(--md-sys-color-surface-container-highest)" },
    },
    "&[data-inline][data-on]": { color: "var(--md-sys-color-primary)" },
  },
});

const BARS = 42;

/** Loudness per bar, from the decoded audio */
async function waveform(url: string): Promise<number[]> {
  const buf = await fetch(url).then((r) => r.arrayBuffer());
  const ctx = new AudioContext();
  try {
    const audio = await ctx.decodeAudioData(buf);
    const data = audio.getChannelData(0);
    const step = Math.floor(data.length / BARS) || 1;
    const out: number[] = [];
    for (let i = 0; i < BARS; i++) {
      let sum = 0;
      for (let j = 0; j < step; j++) sum += Math.abs(data[i * step + j] || 0);
      out.push(sum / step);
    }
    const max = Math.max(...out, 0.0001);
    return out.map((v) => Math.max(0.08, v / max));
  } finally {
    ctx.close();
  }
}

const clock = (s: number) => {
  if (!isFinite(s)) s = 0;
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
};

/**
 * Voice message bubble: play, a waveform you can scrub, the time and speed
 */
export function VoiceMessage(props: { file: File }) {
  const { t } = useLingui();
  let audio!: HTMLAudioElement;
  const [bars, setBars] = createSignal<number[]>(Array.from({ length: BARS }, (_, i) => 0.25 + 0.2 * Math.sin(i)));
  const [playing, setPlaying] = createSignal(false);
  const [time, setTime] = createSignal(0);
  const [duration, setDuration] = createSignal(0);
  const [rate, setRate] = createSignal(1);

  onMount(() => {
    const url = props.file.originalUrl;
    if (url) waveform(url).then(setBars).catch(() => {});
  });
  onCleanup(() => audio?.pause());

  const progress = () => (duration() ? time() / duration() : 0);
  const seek = (e: MouseEvent) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    if (!duration()) return;
    audio.currentTime = ((e.clientX - r.left) / r.width) * duration();
    setTime(audio.currentTime);
  };

  return (
    <Voice data-playing={playing() ? "" : undefined}>
      <audio
        ref={audio}
        preload="metadata"
        src={props.file.originalUrl}
        onLoadedMetadata={() => {
          // webm from MediaRecorder reports Infinity until it has been read through
          if (!isFinite(audio.duration)) {
            audio.currentTime = 1e7;
            audio.ontimeupdate = () => {
              audio.ontimeupdate = null;
              setDuration(audio.duration);
              audio.currentTime = 0;
            };
          } else setDuration(audio.duration);
        }}
        onTimeUpdate={() => setTime(audio.currentTime)}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setTime(0);
        }}
      />
      <button
        class="play"
        aria-label={playing() ? t`Pause` : t`Play`}
        onClick={() => (playing() ? audio.pause() : audio.play())}
      >
        <Symbol size={22} fill>
          {playing() ? "pause" : "play_arrow"}
        </Symbol>
      </button>
      <div class="wave" onClick={seek} role="slider" aria-valuenow={Math.round(progress() * 100)}>
        <For each={bars()}>
          {(h, i) => <i style={{ height: `${Math.round(h * 100)}%` }} data-on={i() / BARS < progress() ? "" : undefined} />}
        </For>
      </div>
      <span class="time">{clock(playing() || time() ? time() : duration())}</span>
      <button
        class="rate"
        aria-label={t`Playback speed`}
        onClick={() => {
          const next = rate() === 1 ? 1.5 : rate() === 1.5 ? 2 : 1;
          setRate(next);
          audio.playbackRate = next;
        }}
      >
        {rate()}×
      </button>
      <SaveMediaButton file={props.file} inline />
    </Voice>
  );
}

const Voice = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    width: "min(360px, 100%)",
    height: "56px",
    padding: "0 8px 0 8px",
    borderRadius: "16px",
    background: "var(--md-sys-color-surface-container-high)",
    boxShadow: "inset 0 0 0 1px rgba(255, 255, 255, 0.06)",
    "& .play": {
      display: "grid",
      placeItems: "center",
      flex: "none",
      width: "40px",
      height: "40px",
      border: "none",
      borderRadius: "50%",
      cursor: "pointer",
      color: "#fff",
      background: "#7C5CFF",
      transition: "filter 0.15s, transform 0.12s",
      _hover: { filter: "brightness(1.08)" },
      "&:active": { transform: "scale(0.94)" },
    },
    "& .wave": {
      flex: 1,
      display: "flex",
      alignItems: "center",
      gap: "2px",
      height: "30px",
      cursor: "pointer",
      "& i": {
        flex: 1,
        minHeight: "3px",
        borderRadius: "2px",
        background: "color-mix(in srgb, var(--md-sys-color-on-surface) 28%, transparent)",
        transition: "background 0.1s",
      },
      "& i[data-on]": { background: "#7C5CFF" },
    },
    "& .time": { flex: "none", minWidth: "34px", fontSize: "12.5px", fontWeight: 700, fontVariantNumeric: "tabular-nums", color: "var(--md-sys-color-on-surface-variant)" },
    "& .rate": {
      flex: "none",
      height: "24px",
      padding: "0 7px",
      border: "none",
      borderRadius: "7px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "11.5px",
      fontWeight: 800,
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-highest)",
    },
  },
});
