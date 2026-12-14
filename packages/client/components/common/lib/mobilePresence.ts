import { createSignal } from "solid-js";

/**
 * Who is on the phone app right now (admin-panel /api/presence/public/mobile).
 * Polled once a minute while the tab is visible, started by the first avatar
 * that asks.
 */
const [users, setUsers] = createSignal<Set<string>>(new Set());
let started = false;

async function load() {
  if (document.visibilityState !== "visible") return;
  try {
    const res = await fetch("/api/presence/public/mobile");
    if (!res.ok) return;
    const data = (await res.json()) as { users?: string[] };
    setUsers(new Set(data.users ?? []));
  } catch {
    // keep the last list
  }
}

function start() {
  if (started || typeof window === "undefined") return;
  started = true;
  void load();
  setInterval(() => void load(), 60_000);
  document.addEventListener("visibilitychange", () => void load());
}

/** True while this person is on the phone app */
export function isOnMobile(userId?: string) {
  start();
  return userId ? users().has(userId) : false;
}
