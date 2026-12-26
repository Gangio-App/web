import type { ChessPacket } from "./games/chess3d";
import type { OkeyPacket } from "./games/okey3d";
import type { PoolPacket } from "./pool/rules";

/**
 * Voice rooms: everyone in a voice channel walks around a small 3D room as a
 * character. Shared types for the engine, the network and the UI.
 */

export type Anim = "idle" | "walk" | "run" | "sit" | "wave" | "dance" | "clap" | "cheer" | "aim" | "shoot" | "samurai_slash" | "ninja_vanish" | "ottoman_salute";

/** Where a character is and what it's doing (metres, radians) */
export interface Pose {
  x: number;
  z: number;
  /** Facing, radians around +Y; 0 faces +Z */
  yaw: number;
  anim: Anim;
  /** Seat id while sitting */
  seat?: string;
  /** Carrying a bucket of popcorn */
  pop?: boolean;
}

/** What a character wears. Every field is a short id from `outfit.ts` */
export interface Outfit {
  skin: string;
  hair: string;
  hairColor: string;
  top: string;
  topColor: string;
  bottomColor: string;
  shoes: string;
  hat: string;
  face: string;
  extra: string;
  bottom: string;
  eyeColor: string;
  /** Glasses and other things worn on the face */
  eyewear: string;
  /** Something to carry; put away while playing */
  hand: string;
  beard: string;
  /** Chains and such */
  neck: string;
}

export type RoomTheme = "lounge" | "cinema" | "gameroom" | "rooftop" | "campfire";

/** A place to sit */
export interface Seat {
  id: string;
  x: number;
  z: number;
  /** Seat height */
  y: number;
  /** Direction the sitter faces */
  yaw: number;
}

/** Something you can't walk through: a circle on the floor */
export interface Obstacle {
  x: number;
  z: number;
  r: number;
}

export interface Bounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** Packets on the LiveKit data channel (topic `gangio.room`) */
export type RoomPacket =
  | { t: "pose"; p: Pose; s: number; ts?: number }
  | { t: "hello"; outfit: Outfit; p: Pose; theme?: RoomTheme }
  | { t: "emote"; e: Anim }
  | { t: "bubble"; text: string }
  | { t: "theme"; theme: RoomTheme }
  /** Which lights are off, and when that was decided (latest wins) */
  | { t: "lights"; off: string[]; at: number }
  /** 8-ball, see `pool/` */
  | { t: "pool"; m: PoolPacket }
  | { t: "chess"; m: ChessPacket }
  | { t: "okey"; m: OkeyPacket };
