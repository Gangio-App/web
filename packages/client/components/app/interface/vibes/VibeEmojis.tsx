import { For, JSX } from "solid-js";

import type { Vibe, VibeEmoji } from "@revolt/common/lib/vibes";
import { CustomEmoji, UnicodeEmoji } from "@revolt/markdown/emoji";

/** CSS animation per vibe animation key (keyframes live in panda.config) */
const ANIMATION: Record<string, (i: number) => string | undefined> = {
  none: () => undefined,
  bounce: (i) => `vibeBounce 0.9s ease-in-out ${i * 0.15}s infinite`,
  pulse: (i) => `vibePulse 1.2s ease-in-out ${i * 0.2}s infinite`,
  float: (i) => `vibeFloat 2.2s ease-in-out ${i * 0.3}s infinite`,
  spin: (i) => `vibeSpin 1.6s linear ${i * 0.2}s infinite`,
  shake: (i) => `vibeShake 0.5s ease-in-out ${i * 0.08}s infinite`,
  wave: (i) => `vibeWave 1.4s ease-in-out ${i * 0.18}s infinite`,
  rainbow: (i) => `vibeBounce 1.2s ease-in-out ${i * 0.15}s infinite`,
  pop: (i) => `vibePop 1.6s ease-in-out ${i * 0.2}s infinite`,
};

const reduced = () =>
  typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** One emoji of a vibe */
export function VibeEmojiView(props: { emoji: VibeEmoji; size?: number }) {
  const size = () => `${props.size ?? 16}px`;
  return "c" in props.emoji ? (
    <CustomEmoji id={props.emoji.c} style={{ width: size(), height: size() }} />
  ) : (
    <UnicodeEmoji emoji={props.emoji.u} style={{ width: size(), height: size() }} />
  );
}

/** The three emojis, animated */
export function VibeEmojis(props: { vibe: Vibe; size?: number; style?: JSX.CSSProperties }) {
  return (
    <span style={{ display: "inline-flex", gap: "3px", "align-items": "center", ...props.style }}>
      <For each={props.vibe.emojis}>
        {(emoji, i) => (
          <span
            style={{
              display: "inline-flex",
              animation: reduced() ? undefined : (ANIMATION[props.vibe.animation] ?? ANIMATION.none)(i()),
            }}
          >
            <VibeEmojiView emoji={emoji} size={props.size} />
          </span>
        )}
      </For>
    </span>
  );
}

/** "is yapping…", in rainbow for the Prism pack */
export function VibeText(props: { vibe: Vibe }) {
  return (
    <span style={{ animation: props.vibe.animation === "rainbow" && !reduced() ? "vibeRainbow 3s linear infinite" : undefined }}>
      {props.vibe.text}
    </span>
  );
}
