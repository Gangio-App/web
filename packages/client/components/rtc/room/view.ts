import { createSignal } from "solid-js";

/**
 * Whether the call shows the grid or the 3D room. Kept apart from the room
 * itself (three.js loads lazily) so the voice panel and presence can read it.
 */
export const [roomView, setRoomView] = createSignal(false);

/** The "Join the 3D room?" card for the call that just started */
export const [roomAsk, setRoomAsk] = createSignal(false);

const NEVER_ASK = "gangio:room-ask-never";

export const roomAskMuted = () => localStorage.getItem(NEVER_ASK) === "1";
export const muteRoomAsk = () => localStorage.setItem(NEVER_ASK, "1");
