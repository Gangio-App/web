/** What can be switched on and off in the clubhouse */
const CLUB = ["room", "strings", "pool", "dance", "signs", "berry", "lime", "ocean", "peach", "mini"] as const;
/** ... and in the cinema */
const CINEMA = ["cove", "stars", "sconces", "aisle", "stage", "bar", "posters", "screen", "night", "beam", "dust"] as const;
/** The colour of the lines along the cinema's walls: at most one of these is in the list; none means violet */
const GAME = ["sky","aqua","melon","okey101","chess2"] as const;
const COLOURS = ["hue_pink", "hue_blue", "hue_mint", "hue_gold", "hue_party"] as const;

export type LightId = (typeof GAME)[number] | (typeof CLUB)[number] | (typeof CINEMA)[number] | (typeof COLOURS)[number];
export const LIGHTS: LightId[] = [...CLUB];
/** The five lava lamps */
export const LAMPS: LightId[] = ["berry", "lime", "ocean", "peach", "mini"];
export const HUES: { id: LightId | ""; colour: string }[] = [
  { id: "", colour: "#a77bff" },
  { id: "hue_pink", colour: "#ff5fa8" },
  { id: "hue_blue", colour: "#4aa8ff" },
  { id: "hue_mint", colour: "#46d9a4" },
  { id: "hue_gold", colour: "#ffb84a" },
];
const ALL: readonly string[] = [...CLUB, ...CINEMA, ...GAME, ...COLOURS];
export const isLight = (v: unknown): v is LightId => typeof v === "string" && ALL.includes(v);
export const isHue = (v: LightId) => v.startsWith("hue_");
