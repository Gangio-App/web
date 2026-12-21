import { createSignal } from "solid-js";
declare global {
  interface Window {
    gangioVoiceOverlay?: {
      update(rows: { name:string; muted:boolean; speaking:boolean }[]):void;
    };
  }
}
const key = "gangio.voiceOverlay";
function saved() {
  try { return localStorage.getItem(key)==="on"; } catch { return false; }
}
const [enabled, setEnabled] = createSignal(saved());
export const overlayEnabled = enabled;
export function toggleOverlay(active:boolean) {
  setEnabled(active);
  try { localStorage.setItem(key,active?"on":"off"); } catch {}
}
