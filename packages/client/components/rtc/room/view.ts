import { createSignal } from "solid-js";

/**
 * Whether the call shows the grid or the 3D room. Kept apart from the room
 * itself (three.js loads lazily) so the voice panel and presence can read it.
 */
export const [roomView, setRoomView] = createSignal(false);
