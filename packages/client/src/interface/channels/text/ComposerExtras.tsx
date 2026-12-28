import { For, JSX, Show, createSignal, onCleanup, onMount } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { Symbol } from "@revolt/ui/components/utils/Symbol";

// ------------------------------------------------------------------ prefs

type PrefKey = "stickers" | "gif" | "media" | "emoji" | "send";
const DEFAULTS: Record<PrefKey, boolean> = { stickers: true, gif: true, media: true, emoji: true, send: false };
const KEY = "gangio:composer-buttons";

function load(): Record<PrefKey, boolean> {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
  } catch {
    return { ...DEFAULTS };
  }
}

const [prefs, setPrefs] = createSignal(load());

/** Which buttons the composer shows (set from + > Customise) */
export const composerButtons = prefs;

export function setComposerButton(key: PrefKey, on: boolean) {
  const next = { ...prefs(), [key]: on };
  setPrefs(next);
  localStorage.setItem(KEY, JSON.stringify(next));
}

// ------------------------------------------------------------------ + menu

export interface PlusItem {
  icon: string;
  label: string;
  keys?: string[];
  onSelect: () => void;
}

/**
 * The + at the start of the box: upload, voice message, polls and the rest,
 * and Customise for the buttons on the right
 */
export function PlusMenu(props: { items: PlusItem[]; extra?: JSX.Element; onClose: () => void }) {
  const { t } = useLingui();
  const [custom, setCustom] = createSignal(false);
  let ref!: HTMLDivElement;

  onMount(() => {
    const down = (e: MouseEvent) => !ref.contains(e.target as Node) && props.onClose();
    const key = (e: KeyboardEvent) => e.key === "Escape" && props.onClose();
    setTimeout(() => document.addEventListener("mousedown", down));
    document.addEventListener("keydown", key);
    onCleanup(() => {
      document.removeEventListener("mousedown", down);
      document.removeEventListener("keydown", key);
    });
  });

  const toggles: { key: PrefKey; label: () => string }[] = [
    { key: "stickers", label: () => t`Show stickers button` },
    { key: "gif", label: () => t`Show GIFs button` },
    { key: "media", label: () => t`Show media button` },
    { key: "emoji", label: () => t`Show emoji button` },
    { key: "send", label: () => t`Show send button` },
  ];

  return (
    <Menu ref={ref} role="menu">
      <For each={props.items}>
        {(item) => (
          <button
            class="item"
            role="menuitem"
            onClick={() => {
              props.onClose();
              item.onSelect();
            }}
          >
            <span class="txt">
              {item.label}
              <Show when={item.keys}>
                <span class="keys">
                  <For each={item.keys}>{(k) => <kbd>{k}</kbd>}</For>
                </span>
              </Show>
            </span>
            <Symbol size={20}>{item.icon}</Symbol>
          </button>
        )}
      </For>
      {props.extra}
      <div class="sep" />
      <div class="sub" onMouseEnter={() => setCustom(true)} onMouseLeave={() => setCustom(false)}>
        <button class="item" data-open={custom() ? "" : undefined} onClick={() => setCustom((v) => !v)}>
          <span class="txt">
            <Trans>Customise</Trans>
          </span>
          <Symbol size={20}>chevron_right</Symbol>
        </button>
        <Show when={custom()}>
          <div class="flyout" role="menu">
            <For each={toggles}>
              {(x) => (
                <label class="check">
                  <span>{x.label()}</span>
                  <input
                    type="checkbox"
                    checked={prefs()[x.key]}
                    onChange={(e) => setComposerButton(x.key, e.currentTarget.checked)}
                  />
                  <i>
                    <Symbol size={14}>check</Symbol>
                  </i>
                </label>
              )}
            </For>
          </div>
        </Show>
      </div>
    </Menu>
  );
}

export const Menu = styled("div", {
  base: {
    position: "absolute",
    bottom: "calc(100% + 10px)",
    left: "-4px",
    zIndex: 20,
    display: "flex",
    flexDirection: "column",
    gap: "2px",
    width: "264px",
    padding: "6px",
    borderRadius: "16px",
    background: "var(--md-sys-color-surface-container-high)",
    boxShadow: "0 24px 50px -16px rgba(0, 0, 0, 0.6), inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 9%, transparent)",
    animation: "gangioFadeUp 0.18s cubic-bezier(.22,1,.36,1)",
    "& .item": {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: "12px",
      width: "100%",
      minHeight: "40px",
      padding: "8px 10px",
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "14.5px",
      fontWeight: 600,
      textAlign: "left",
      color: "var(--md-sys-color-on-surface)",
      background: "none",
      transition: "background 0.12s",
      "& > span:last-child": { color: "var(--md-sys-color-on-surface-variant)" },
      _hover: { background: "var(--md-sys-color-surface-container-highest)" },
    },
    "& .item[data-open]": { background: "var(--md-sys-color-surface-container-highest)" },
    "& .txt": { display: "flex", flexDirection: "column", gap: "4px" },
    "& .keys": { display: "flex", gap: "3px" },
    "& kbd": {
      padding: "1px 6px",
      borderRadius: "5px",
      fontFamily: "inherit",
      fontSize: "11px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface)",
    },
    "& .label": {
      margin: "4px 10px 2px",
      fontSize: "11px",
      fontWeight: 800,
      letterSpacing: "0.04em",
      textTransform: "uppercase",
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& .tones": { display: "grid", gridTemplateColumns: "1fr 1fr", gap: "2px" },
    "& .tone": {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      padding: "6px 8px",
      border: "none",
      borderLeft: "3px solid var(--tone)",
      borderRadius: "8px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "13px",
      fontWeight: 600,
      color: "var(--md-sys-color-on-surface)",
      background: "none",
      _hover: { background: "var(--md-sys-color-surface-container-highest)" },
    },
    "& .tone[data-on]": { background: "color-mix(in srgb, var(--tone) 18%, transparent)" },
    "& .sep": { height: "1px", margin: "4px 6px", background: "color-mix(in srgb, var(--md-sys-color-on-surface) 9%, transparent)" },
    "& .sub": { position: "relative" },
    "& .flyout": {
      position: "absolute",
      left: "calc(100% + 8px)",
      bottom: "-6px",
      display: "flex",
      flexDirection: "column",
      gap: "2px",
      width: "250px",
      padding: "6px",
      borderRadius: "16px",
      background: "var(--md-sys-color-surface-container-high)",
      boxShadow: "0 24px 50px -16px rgba(0, 0, 0, 0.6), inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 9%, transparent)",
      // a bridge so the pointer can cross the gap
      "&::before": { content: '""', position: "absolute", left: "-10px", top: 0, bottom: 0, width: "10px" },
    },
    "& .check": {
      position: "relative",
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      height: "40px",
      padding: "0 10px",
      borderRadius: "10px",
      cursor: "pointer",
      fontSize: "14.5px",
      fontWeight: 600,
      color: "var(--md-sys-color-on-surface)",
      _hover: { background: "var(--md-sys-color-surface-container-highest)" },
      "& input": { position: "absolute", opacity: 0, pointerEvents: "none" },
      "& i": {
        display: "grid",
        placeItems: "center",
        width: "20px",
        height: "20px",
        borderRadius: "6px",
        color: "transparent",
        boxShadow: "inset 0 0 0 1.5px color-mix(in srgb, var(--md-sys-color-on-surface) 30%, transparent)",
        transition: "background 0.12s, color 0.12s",
      },
      "& input:checked + i": { color: "#fff", background: "#7C5CFF", boxShadow: "none" },
    },
  },
});

// ------------------------------------------------------------------ voice recorder

const pickMime = () =>
  ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/webm", "audio/mp4"].find(
    (m) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(m),
  );

/**
 * Records a voice message in place of the text box: live level, time,
 * cancel and send. Up to 5 minutes.
 */
export function VoiceRecorder(props: { onSend: (file: File) => void; onCancel: () => void; onError: (msg: string) => void }) {
  const { t } = useLingui();
  const [secs, setSecs] = createSignal(0);
  const [levels, setLevels] = createSignal<number[]>(Array(32).fill(0.05));
  let rec: MediaRecorder | undefined;
  let stream: MediaStream | undefined;
  let ctx: AudioContext | undefined;
  let raf = 0;
  let timer: ReturnType<typeof setInterval> | undefined;
  let send = false;
  const chunks: Blob[] = [];
  const started = Date.now();

  onMount(async () => {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch {
      props.onError(t`Allow microphone access to record a voice message.`);
      return props.onCancel();
    }
    const mime = pickMime();
    rec = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 64000 } : undefined);
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = () => {
      stop();
      if (!send) return;
      const type = rec!.mimeType || "audio/webm";
      const ext = type.includes("ogg") ? "ogg" : type.includes("mp4") ? "m4a" : "webm";
      props.onSend(new File(chunks, `voice-message.${ext}`, { type: type.split(";")[0] }));
    };
    rec.start(250);

    ctx = new AudioContext();
    const an = ctx.createAnalyser();
    an.fftSize = 256;
    ctx.createMediaStreamSource(stream).connect(an);
    const buf = new Uint8Array(an.frequencyBinCount);
    let last = 0;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (now - last < 80) return;
      last = now;
      an.getByteTimeDomainData(buf);
      let peak = 0;
      for (const v of buf) peak = Math.max(peak, Math.abs(v - 128) / 128);
      setLevels((l) => [...l.slice(1), Math.max(0.05, Math.min(1, peak * 2.2))]);
    };
    raf = requestAnimationFrame(tick);
    timer = setInterval(() => {
      const s = Math.floor((Date.now() - started) / 1000);
      setSecs(s);
      if (s >= 300) finish(true);
    }, 250);
  });

  function stop() {
    cancelAnimationFrame(raf);
    clearInterval(timer);
    stream?.getTracks().forEach((tr) => tr.stop());
    ctx?.close().catch(() => {});
  }

  function finish(ok: boolean) {
    send = ok;
    if (rec && rec.state !== "inactive") rec.stop();
    else {
      stop();
      if (!ok) props.onCancel();
    }
    if (!ok) props.onCancel();
  }

  onCleanup(() => {
    if (rec && rec.state !== "inactive") {
      send = false;
      rec.stop();
    }
    stop();
  });

  // Enter sends, Escape throws it away
  onMount(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") finish(false);
      if (e.key === "Enter") {
        e.preventDefault();
        finish(true);
      }
    };
    document.addEventListener("keydown", key);
    onCleanup(() => document.removeEventListener("keydown", key));
  });

  return (
    <Recorder>
      <button class="ghost" aria-label={t`Discard`} onClick={() => finish(false)}>
        <Symbol size={20}>delete</Symbol>
      </button>
      <span class="dot" />
      <span class="time">
        {Math.floor(secs() / 60)}:{String(secs() % 60).padStart(2, "0")}
      </span>
      <div class="bars">
        <For each={levels()}>{(l) => <i style={{ height: `${Math.round(l * 100)}%` }} />}</For>
      </div>
      <button class="send" aria-label={t`Send voice message`} onClick={() => finish(true)}>
        <Symbol size={20} fill>
          send
        </Symbol>
      </button>
    </Recorder>
  );
}

const Recorder = styled("div", {
  base: {
    flex: 1,
    display: "flex",
    alignItems: "center",
    gap: "10px",
    minWidth: 0,
    height: "40px",
    "& .ghost": {
      display: "grid",
      placeItems: "center",
      width: "36px",
      height: "36px",
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "none",
      _hover: { color: "#e5484d", background: "color-mix(in srgb, #e5484d 12%, transparent)" },
    },
    "& .dot": {
      width: "10px",
      height: "10px",
      borderRadius: "50%",
      background: "#e5484d",
      animation: "gangioBlink 1.2s ease-in-out infinite",
    },
    "& .time": { minWidth: "38px", fontSize: "14px", fontWeight: 700, fontVariantNumeric: "tabular-nums" },
    "& .bars": {
      flex: 1,
      display: "flex",
      alignItems: "center",
      justifyContent: "flex-end",
      gap: "3px",
      height: "26px",
      overflow: "hidden",
      "& i": { width: "3px", flex: "none", borderRadius: "2px", background: "#7C5CFF", transition: "height 0.08s" },
    },
    "& .send": {
      display: "grid",
      placeItems: "center",
      width: "36px",
      height: "36px",
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      color: "#fff",
      background: "#7C5CFF",
      _hover: { filter: "brightness(1.08)" },
    },
  },
});
