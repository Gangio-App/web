import { createSignal } from "solid-js";

const SHARE_KEY = "gangio.shareGame";
const [share, setShare] = createSignal(localStorage.getItem(SHARE_KEY) !== "off");

/** Settings toggle: show the game you are running as your activity */
export const shareGameEnabled = share;
export function setShareGame(on: boolean) {
  setShare(on);
  try {
    localStorage.setItem(SHARE_KEY, on ? "on" : "off");
  } catch {
    // private mode: the choice lasts until reload
  }
}

const ROBLOX_KEY = "gangio.shareRobloxGame";
const [shareRoblox, setShareRobloxSignal] = createSignal(localStorage.getItem(ROBLOX_KEY) !== "off");

/** Settings toggle: also show which Roblox experience you are in */
export const shareRobloxEnabled = shareRoblox;
export function setShareRoblox(on: boolean) {
  setShareRobloxSignal(on);
  try {
    localStorage.setItem(ROBLOX_KEY, on ? "on" : "off");
  } catch {
    // private mode: the choice lasts until reload
  }
}
