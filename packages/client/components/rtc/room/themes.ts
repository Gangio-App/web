import type { RoomTheme } from "./types";

/**
 * Rooms a voice channel can use. The rooftop and campfire are put away for
 * now; channels that had them show the default room. Kept apart from the 3D
 * code so settings pages can list them without loading three.js.
 */
export const ROOM_THEMES: RoomTheme[] = ["lounge", "cinema", "gameroom"];

/** Room for channels whose admins never picked one */
export const DEFAULT_ROOM: RoomTheme = "lounge";

export const isRoomTheme = (v: unknown): v is RoomTheme => ROOM_THEMES.includes(v as RoomTheme);
