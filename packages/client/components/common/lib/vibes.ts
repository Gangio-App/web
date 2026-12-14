import { createSignal } from "solid-js";

/**
 * Typing Vibes: what others see while you type ("✨💖🌸 mallow is yapping…").
 * Stored by the admin panel (/api/vibes/public/*).
 */

export type VibeEmoji = { u: string } | { c: string };
export type Vibe = { emojis: VibeEmoji[]; animation: string; text: string };

export const FREE_ANIMATIONS = ["none", "bounce", "pulse"];
export const ANIMATIONS = ["none", "bounce", "pulse", "float", "spin", "shake", "wave", "rainbow", "pop"];

/** Texts offered in the picker (any short text of your own works too) */
export const TEXT_IDEAS = [
  "is typing…",
  "is yapping…",
  "is cooking…",
  "is babbling…",
  "is oversharing…",
  "is plotting…",
  "is writing a novel…",
  "is thinking really hard…",
  "is spilling the tea…",
  "is about to cook you…",
];

/** Unicode emojis offered in the picker */
export const EMOJI_IDEAS = [
  "✨", "💖", "🌸", "🔥", "😤", "💢", "😂", "💀", "👀", "🤔", "😎", "🥺",
  "🎮", "👾", "🕹️", "🏆", "⚡", "👑", "🌈", "🦄", "⭐", "🌊", "🐚", "🐬",
  "🍕", "☕", "🍿", "🎧", "🎵", "📚", "💤", "🫠", "🙃", "🤡", "👻", "🐸",
  "🐱", "🐶", "🦊", "🐼", "🌙", "☀️", "❄️", "🍀", "💎", "🚀", "💬", "🫶",
];

async function call<T>(path: string, body: Record<string, unknown>) {
  const res = await fetch(`/api/vibes/public/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Request failed");
  return data as T;
}

export const fetchMyVibe = (token?: string) =>
  call<{ vibe: Vibe | null; animations: string[] }>("me", { token });

export const saveVibe = async (token: string | undefined, vibe: Vibe | null) => {
  const data = await call<{ vibe: Vibe | null }>("set", vibe ? { token, ...vibe } : { token, reset: true });
  return data.vibe;
};

// ---- other people's vibes, batched and cached ----
const [cache, setCache] = createSignal<Record<string, { vibe: Vibe | null; at: number }>>({});
let queue = new Set<string>();
let timer: ReturnType<typeof setTimeout> | undefined;

function flush() {
  timer = undefined;
  const ids = [...queue];
  queue = new Set();
  if (!ids.length) return;
  fetch(`/api/vibes/public/users?ids=${ids.join(",")}`)
    .then((r) => r.json())
    .then((data: { vibes?: Record<string, Vibe | null> }) => {
      const now = Date.now();
      setCache((c) => {
        const next = { ...c };
        for (const id of ids) next[id] = { vibe: data.vibes?.[id] ?? null, at: now };
        return next;
      });
    })
    .catch(() => undefined);
}

/** Someone's vibe (undefined while loading, null when they have none) */
export function vibeOf(userId: string): Vibe | null | undefined {
  const hit = cache()[userId];
  if (!hit || Date.now() - hit.at > 5 * 60_000) {
    if (!queue.has(userId)) {
      queue.add(userId);
      timer ??= setTimeout(flush, 50);
    }
  }
  return hit?.vibe;
}

/** After saving your own vibe, show it right away */
export function rememberVibe(userId: string, vibe: Vibe | null) {
  setCache((c) => ({ ...c, [userId]: { vibe, at: Date.now() } }));
}
