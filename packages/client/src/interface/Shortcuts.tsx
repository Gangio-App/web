import { For, Show, createSignal, onCleanup, onMount } from "solid-js";

import { useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { useModals } from "@revolt/modal";
import type { KeybindId } from "@revolt/common/lib/keybinds";
import { globalBound, isKeybindKey, keybind, keybindParts, listenToMouse, matchesKeybind } from "@revolt/common/lib/keybinds";
import { pttIsHeld, pttPress, pttRelease } from "@revolt/common/lib/ptt";
import { useVoice } from "@revolt/rtc";
import { Dialog } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

const KONAMI = [
  "ArrowUp",
  "ArrowUp",
  "ArrowDown",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "ArrowLeft",
  "ArrowRight",
  "b",
  "a",
];

const isMac = /Mac|iPhone|iPad/.test(navigator.platform);
const MOD = isMac ? "⌘" : "Ctrl";

/** Typing somewhere? then single-key shortcuts and the code stay out of the way */
function typing(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  return !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
}

/**
 * App-wide keyboard shortcuts, the Ctrl+/ cheat sheet and a little secret
 */
export function Shortcuts() {
  const voice = useVoice();
  const { openModal } = useModals();

  const [sheet, setSheet] = createSignal(false);
  const [game, setGame] = createSignal(false);
  // how far into the code you are, lights up the arrows on the sheet
  const [progress, setProgress] = createSignal(0);

  function onKey(e: KeyboardEvent) {
    const mod = isMac ? e.metaKey : e.ctrlKey;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;

    if (key === "Escape" && sheet()) {
      setSheet(false);
      return;
    }

    // the code
    if (!typing(e.target) && !mod && !e.altKey) {
      const want = KONAMI[progress()];
      if (key === want) {
        const next = progress() + 1;
        if (next === KONAMI.length) {
          setProgress(0);
          setSheet(false);
          setGame(true);
        } else setProgress(next);
      } else setProgress(key === KONAMI[0] ? 1 : 0);
    }

    if (matchesKeybind(e, "shortcuts_sheet") || (mod && !e.altKey && !e.shiftKey && e.code === "Slash" && keybind("shortcuts_sheet") === "Mod+/")) {
      e.preventDefault();
      setSheet((v) => !v);
      return;
    }
    if (matchesKeybind(e, "open_settings")) {
      e.preventDefault();
      openModal({ type: "settings", config: "user" });
      return;
    }
    if (matchesKeybind(e, "open_inbox")) {
      e.preventDefault();
      openModal({ type: "inbox" });
      return;
    }
    // bound system-wide by the desktop app: it toggles once through its own event
    if (matchesKeybind(e, "toggle_mute") && globalBound().includes("toggle_mute")) return;
    if (matchesKeybind(e, "toggle_deafen") && globalBound().includes("toggle_deafen")) return;
    if (matchesKeybind(e, "toggle_mute")) {
      e.preventDefault();
      if (!e.repeat) void voice.toggleMute();
      return;
    }
    if (matchesKeybind(e, "toggle_deafen")) {
      e.preventDefault();
      if (!e.repeat) void voice.toggleDeafen();
      return;
    }
    if (matchesKeybind(e, "upload_file")) {
      e.preventDefault();
      window.dispatchEvent(new CustomEvent("gangio:upload"));
      return;
    }
    // push to talk: hold to speak while muted
    if (isKeybindKey(e, "push_to_talk") && !typing(e.target)) {
      if (!e.repeat) pttPress(voice);
      return;
    }

    const nav = (offset: number, unread: boolean) => {
      e.preventDefault();
      window.dispatchEvent(new CustomEvent("gangio:channel-nav", { detail: { offset, unread } }));
    };
    if (matchesKeybind(e, "channel_prev")) return nav(-1, false);
    if (matchesKeybind(e, "channel_next")) return nav(1, false);
    if (matchesKeybind(e, "unread_prev")) return nav(-1, true);
    if (matchesKeybind(e, "unread_next")) return nav(1, true);
  }

  // let go of push to talk: back to muted
  function onKeyUp(e: KeyboardEvent) {
    if (pttIsHeld() && isKeybindKey(e, "push_to_talk")) pttRelease(voice);
  }
  // losing focus used to drop the key; with the desktop listener a held key stays held
  const onBlur = () => {
    if (!window.gangioPtt?.supported && pttIsHeld()) pttRelease(voice);
  };
  onMount(() => {
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
  });
  onCleanup(() => {
    window.removeEventListener("keyup", onKeyUp);
    window.removeEventListener("blur", onBlur);
  });

  onMount(() => onCleanup(listenToMouse()));

  onMount(() => window.addEventListener("keydown", onKey));
  onCleanup(() => window.removeEventListener("keydown", onKey));

  return (
    <>
      <Show when={sheet()}>
        <Sheet progress={progress()} onClose={() => setSheet(false)} />
      </Show>
      <Show when={game()}>
        <CoinRush onClose={() => setGame(false)} />
      </Show>
    </>
  );
}

/* ---------------- cheat sheet ---------------- */

function Keys(props: { keys: string[] }) {
  return (
    <span class="keys">
      <For each={props.keys}>{(k) => <kbd>{k}</kbd>}</For>
    </span>
  );
}

/** The keys bound to an action right now */
const bound = (id: KeybindId) => keybindParts(keybind(id));

/** Two related actions in one row: "Alt ↑ ↓" when only the last key differs */
function boundPair(a: KeybindId, b: KeybindId) {
  const [x, y] = [bound(a), bound(b)];
  const same = x.length && x.length === y.length && x.slice(0, -1).every((key, i) => key === y[i]);
  if (same) return [...x.slice(0, -1), `${x.at(-1)} ${y.at(-1)}`];
  return [x, y].filter((keys) => keys.length).map((keys) => keys.join(" "));
}

function Sheet(props: { progress: number; onClose: () => void }) {
  const { t } = useLingui();

  const groups: { title: string; hint?: string; items: { label: string; keys: string[] }[] }[] = [
    {
      title: t`Navigation`,
      items: [
        { label: t`Find a channel, person or server`, keys: bound("quick_switcher") },
        { label: t`Previous / next channel`, keys: boundPair("channel_prev", "channel_next") },
        { label: t`Previous / next unread channel`, keys: boundPair("unread_prev", "unread_next") },
        { label: t`Previous / next server`, keys: [MOD, "Alt", "↑ ↓"] },
        { label: t`Open inbox`, keys: bound("open_inbox") },
        { label: t`Open settings`, keys: bound("open_settings") },
        { label: t`Keyboard shortcuts`, keys: bound("shortcuts_sheet") },
        { label: t`Close popup or window`, keys: ["Esc"] },
      ],
    },
    {
      title: t`Chat`,
      items: [
        { label: t`Mark channel read and jump to bottom`, keys: ["Esc"] },
        { label: t`Mark server read`, keys: ["Shift", "Esc"] },
        { label: t`Start typing anywhere`, keys: ["A–Z"] },
        { label: t`Edit your last message`, keys: ["↑"] },
        { label: t`New line`, keys: ["Shift", "Enter"] },
        { label: t`Upload a file`, keys: bound("upload_file") },
      ],
    },
    {
      title: t`Voice`,
      items: [
        { label: t`Mute / unmute`, keys: bound("toggle_mute") },
        { label: t`Deafen / undeafen`, keys: bound("toggle_deafen") },
      ],
    },
  ];

  const arrows = ["arrow_upward", "arrow_upward", "arrow_downward", "arrow_downward", "arrow_back", "arrow_forward", "arrow_back", "arrow_forward"];

  return (
    <Dialog show onClose={props.onClose} padding={0} wide>
      <SheetBase>
        <header>
          <div>
            <h2>
              {t`Keyboard shortcuts`} <Keys keys={bound("shortcuts_sheet")} />
            </h2>
            <p>{t`Move around Gangio without touching the mouse.`}</p>
          </div>
          {/* a hint for the curious: these light up as you enter the code */}
          <div class="arrows" aria-hidden="true">
            <For each={arrows}>
              {(a, i) => (
                <span data-on={props.progress > i() ? "" : undefined}>
                  <Symbol size={20}>{a}</Symbol>
                </span>
              )}
            </For>
            <span class="ab" data-on={props.progress > 8 ? "" : undefined}>B</span>
            <span class="ab" data-on={props.progress > 9 ? "" : undefined}>A</span>
          </div>
          <button class="close" aria-label={t`Close`} onClick={props.onClose}>
            <Symbol size={22}>close</Symbol>
          </button>
        </header>
        <div class="body">
          <For each={groups}>
            {(g) => (
              <section>
                <h3>{g.title}</h3>
                <div class="grid">
                  <For each={g.items}>
                    {(item) => (
                      <div class="item">
                        <span>{item.label}</span>
                        <Show when={item.keys.length} fallback={<span>{t`Not set`}</span>}>
                          <Keys keys={item.keys} />
                        </Show>
                      </div>
                    )}
                  </For>
                </div>
              </section>
            )}
          </For>
        </div>
      </SheetBase>
    </Dialog>
  );
}

const SheetBase = styled("div", {
  base: {
    width: "min(900px, calc(100vw - 32px))",
    maxHeight: "calc(100vh - 64px)",
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
    borderRadius: "16px",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container)",
    boxShadow: "0 16px 48px rgba(0, 0, 0, 0.45)",
    "& header": {
      position: "relative",
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: "16px",
      padding: "24px 64px 20px 28px",
      borderBottom: "1px solid color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
    },
    "& h2": { display: "flex", alignItems: "center", gap: "10px", margin: 0, fontSize: "22px", fontWeight: 800 },
    "& header p": { margin: "6px 0 0", fontSize: "14px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .arrows": { display: "flex", gap: "4px", flexShrink: 0 },
    "& .arrows span": {
      display: "grid",
      placeItems: "center",
      width: "28px",
      height: "28px",
      borderRadius: "6px",
      fontSize: "13px",
      fontWeight: 800,
      color: "var(--md-sys-color-outline)",
      background: "var(--md-sys-color-surface-container-high)",
      transition: "color 0.12s, background 0.12s, transform 0.12s",
    },
    "& .arrows span[data-on]": {
      color: "var(--md-sys-color-on-primary)",
      background: "var(--md-sys-color-primary)",
      transform: "scale(1.08)",
    },
    "& .close": {
      position: "absolute",
      top: "16px",
      right: "16px",
      display: "grid",
      placeItems: "center",
      width: "36px",
      height: "36px",
      border: "none",
      borderRadius: "50%",
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "var(--md-sys-color-surface-container-high)",
      _hover: { color: "var(--md-sys-color-on-surface)" },
    },
    "& .body": { overflowY: "auto", padding: "8px 28px 28px" },
    "& h3": { margin: "20px 0 12px", fontSize: "16px", fontWeight: 800 },
    "& .grid": { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(250px, 1fr))", gap: "10px" },
    "& .item": {
      display: "flex",
      flexDirection: "column",
      gap: "10px",
      padding: "14px",
      borderRadius: "10px",
      fontSize: "14px",
      background: "var(--md-sys-color-surface-container-high)",
    },
    "& .keys": { display: "inline-flex", flexWrap: "wrap", gap: "4px" },
    "& kbd": {
      minWidth: "24px",
      padding: "3px 7px",
      borderRadius: "5px",
      font: "inherit",
      fontSize: "12px",
      fontWeight: 700,
      textAlign: "center",
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-highest)",
      boxShadow: "inset 0 -2px 0 rgba(0, 0, 0, 0.3)",
    },
  },
});

/* ---------------- the secret: Gang Coin Rush ---------------- */

const W = 520;
const H = 380;
const ROUND = 30;
const BEST_KEY = "gangio:coin-rush-best";

type Drop = { x: number; y: number; v: number; bad: boolean };

function CoinRush(props: { onClose: () => void }) {
  const { t } = useLingui();
  let canvas!: HTMLCanvasElement;

  const [score, setScore] = createSignal(0);
  const [left, setLeft] = createSignal(ROUND);
  const [over, setOver] = createSignal(false);
  const [best, setBest] = createSignal(Number(localStorage.getItem(BEST_KEY) ?? 0) || 0);

  const coin = new Image();
  coin.src = "/assets/web/gang-coin.svg";

  let px = W / 2;
  let drops: Drop[] = [];
  let held = { l: false, r: false };
  let last = 0;
  let spawn = 0;
  let started = 0;
  let frame = 0;

  const accent = () =>
    getComputedStyle(document.documentElement).getPropertyValue("--md-sys-color-primary").trim() || "#8b5cf6";

  function reset() {
    px = W / 2;
    drops = [];
    setScore(0);
    setLeft(ROUND);
    setOver(false);
    started = performance.now();
    last = started;
    spawn = 0;
  }

  function end() {
    setOver(true);
    if (score() > best()) {
      setBest(score());
      localStorage.setItem(BEST_KEY, String(score()));
    }
  }

  function tick(now: number) {
    frame = requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    if (!over()) {
      const remaining = Math.max(0, ROUND - (now - started) / 1000);
      setLeft(Math.ceil(remaining));
      if (remaining <= 0) end();

      // faster as the clock runs down
      const pace = 1 + (ROUND - remaining) / ROUND;
      px += ((held.r ? 1 : 0) - (held.l ? 1 : 0)) * 420 * dt;
      px = Math.max(36, Math.min(W - 36, px));

      spawn -= dt;
      if (spawn <= 0) {
        spawn = 0.55 / pace;
        drops.push({ x: 20 + Math.random() * (W - 40), y: -20, v: (120 + Math.random() * 90) * pace, bad: Math.random() < 0.22 });
      }

      for (const d of drops) d.y += d.v * dt;
      drops = drops.filter((d) => {
        const caught = d.y > H - 44 && d.y < H - 16 && Math.abs(d.x - px) < 44;
        if (caught) {
          if (d.bad) {
            setScore((s) => Math.max(0, s - 3));
            canvas.animate([{ transform: "translateX(-6px)" }, { transform: "translateX(6px)" }, { transform: "none" }], { duration: 160 });
          } else setScore((s) => s + 1);
          return false;
        }
        return d.y < H + 30;
      });
    }

    // draw
    ctx.clearRect(0, 0, W, H);
    for (const d of drops) {
      if (d.bad) {
        ctx.fillStyle = "#ef4444";
        ctx.beginPath();
        ctx.arc(d.x, d.y, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(d.x - 5, d.y - 5);
        ctx.lineTo(d.x + 5, d.y + 5);
        ctx.moveTo(d.x + 5, d.y - 5);
        ctx.lineTo(d.x - 5, d.y + 5);
        ctx.stroke();
      } else if (coin.complete && coin.naturalWidth) {
        ctx.drawImage(coin, d.x - 15, d.y - 15, 30, 30);
      } else {
        ctx.fillStyle = "#f5b301";
        ctx.beginPath();
        ctx.arc(d.x, d.y, 14, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = accent();
    ctx.beginPath();
    ctx.roundRect(px - 40, H - 28, 80, 14, 7);
    ctx.fill();
  }

  function key(e: KeyboardEvent, down: boolean) {
    const k = e.key.toLowerCase();
    if (k === "arrowleft" || k === "a") held.l = down;
    else if (k === "arrowright" || k === "d") held.r = down;
    else if (down && k === " " && over()) reset();
    else if (down && k === "escape") props.onClose();
    else return;
    e.preventDefault();
    e.stopPropagation();
  }
  const kd = (e: KeyboardEvent) => key(e, true);
  const ku = (e: KeyboardEvent) => key(e, false);

  onMount(() => {
    window.addEventListener("keydown", kd, true);
    window.addEventListener("keyup", ku, true);
    reset();
    frame = requestAnimationFrame(tick);
  });
  onCleanup(() => {
    cancelAnimationFrame(frame);
    window.removeEventListener("keydown", kd, true);
    window.removeEventListener("keyup", ku, true);
    held = { l: false, r: false };
  });

  return (
    <Dialog show onClose={props.onClose} padding={0} wide>
      <GameBase>
        <header>
          <div>
            <h2>{t`Gang Coin Rush`}</h2>
            <p>{t`You found the secret. Catch the coins, dodge the red ones.`}</p>
          </div>
          <button class="close" aria-label={t`Close`} onClick={props.onClose}>
            <Symbol size={22}>close</Symbol>
          </button>
        </header>
        <div class="hud">
          <span>
            <img src="/assets/web/gang-coin.svg" alt="" width={18} height={18} /> {score()}
          </span>
          <span>
            <Symbol size={18}>timer</Symbol> {left()}s
          </span>
          <span>
            <Symbol size={18}>trophy</Symbol> {best()}
          </span>
        </div>
        <div class="stage">
          <canvas ref={canvas} width={W} height={H} />
          <Show when={over()}>
            <div class="over">
              <strong>{t`Time's up!`}</strong>
              <span>{(() => { const count = score(); return t`You caught ${count} coins`; })()}</span>
              <button onClick={reset}>{t`Play again`}</button>
              <small>{t`or press Space`}</small>
            </div>
          </Show>
        </div>
        <footer>
          <Keys keys={["←", "→"]} /> {t`or`} <Keys keys={["A", "D"]} /> {t`to move`}
        </footer>
      </GameBase>
    </Dialog>
  );
}

const GameBase = styled("div", {
  base: {
    width: `min(${W + 48}px, calc(100vw - 32px))`,
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    padding: "20px 24px 18px",
    borderRadius: "16px",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container)",
    boxShadow: "0 16px 48px rgba(0, 0, 0, 0.45)",
    animation: "gangioPopIn 0.3s cubic-bezier(0.34, 1.4, 0.64, 1) both",
    "& header": { position: "relative", paddingRight: "44px" },
    "& h2": { margin: 0, fontSize: "20px", fontWeight: 800 },
    "& header p": { margin: "4px 0 0", fontSize: "13.5px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .close": {
      position: "absolute",
      top: 0,
      right: 0,
      display: "grid",
      placeItems: "center",
      width: "34px",
      height: "34px",
      border: "none",
      borderRadius: "50%",
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "var(--md-sys-color-surface-container-high)",
    },
    "& .hud": { display: "flex", gap: "18px", fontSize: "15px", fontWeight: 800 },
    "& .hud span": { display: "inline-flex", alignItems: "center", gap: "6px" },
    "& .stage": { position: "relative", borderRadius: "12px", overflow: "hidden", background: "var(--md-sys-color-surface-container-lowest, #0b0b0d)" },
    "& canvas": { display: "block", width: "100%", height: "auto" },
    "& .over": {
      position: "absolute",
      inset: 0,
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      gap: "8px",
      background: "rgba(0, 0, 0, 0.55)",
      animation: "gangioPopIn 0.25s cubic-bezier(0.34, 1.4, 0.64, 1) both",
    },
    "& .over strong": { fontSize: "24px", fontWeight: 900 },
    "& .over button": {
      marginTop: "6px",
      height: "38px",
      padding: "0 22px",
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      font: "inherit",
      fontWeight: 800,
      color: "#fff",
      background: "#10b981",
    },
    "& .over small": { color: "var(--md-sys-color-on-surface-variant)" },
    "& footer": { display: "flex", alignItems: "center", gap: "6px", fontSize: "13px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .keys": { display: "inline-flex", gap: "4px" },
    "& kbd": {
      minWidth: "22px",
      padding: "2px 6px",
      borderRadius: "5px",
      font: "inherit",
      fontSize: "12px",
      fontWeight: 700,
      textAlign: "center",
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-highest)",
    },
  },
});
