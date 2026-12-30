import { createSignal } from "solid-js";

export const budgets = {
  balanced: { chats: 12, idleMs: 30000, previewMs: 0, previewWidth: 384, roomFps: 0 },
  gaming: { chats: 6, idleMs: 15000, previewMs: 35000, previewWidth: 256, roomFps: 30 },
  eco: { chats: 3, idleMs: 5000, previewMs: 60000, previewWidth: 192, roomFps: 20 },
} as const;
export type ResourceMode = keyof typeof budgets;
const key = "gangio:screen-share";
function initial(): ResourceMode {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || "{}");
    const mode = saved.resourceMode;
    if (mode === "balanced" || mode === "gaming" || mode === "eco") return mode;
    if (saved.performanceMode === true) return "gaming";
  } catch { /* Storage is optional. */ }
  return "balanced";
}
const [mode, update] = createSignal(initial());
export const resourceMode = mode;
export const budget = () => budgets[mode()];
const [hidden, setHidden] = createSignal(typeof document !== "undefined" && document.hidden);
export const pageHidden = hidden;
if (typeof document !== "undefined") {
  document.documentElement.dataset.resourceMode = mode();
  document.addEventListener("visibilitychange", () => setHidden(document.hidden));
}
export function selectMode(next: ResourceMode) {
  if (mode() === next) return;
  update(next);
  document.documentElement.dataset.resourceMode = next;
  try {
    const saved = JSON.parse(localStorage.getItem(key) || "{}");
    localStorage.setItem(key, JSON.stringify({ ...saved, resourceMode: next, performanceMode: next !== "balanced" }));
  } catch { /* Keep this selection for the current session. */ }
}
