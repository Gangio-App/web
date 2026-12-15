import type { RoomTheme } from "./types";

/**
 * Rooms a voice channel can use. Kept apart from the 3D code so settings
 * pages can list them without loading three.js.
 */
export const ROOM_THEMES: RoomTheme[] = ["lounge", "cinema", "rooftop", "campfire"];

/** Room for channels whose admins never picked one */
export const DEFAULT_ROOM: RoomTheme = "lounge";

export const isRoomTheme = (v: unknown): v is RoomTheme => ROOM_THEMES.includes(v as RoomTheme);
