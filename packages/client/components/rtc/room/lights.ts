/** Everything in the clubhouse that can be switched on and off */
export const LIGHTS = ["room", "strings", "pool", "dance", "signs", "berry", "lime", "ocean", "peach", "mini"] as const;
export type LightId = (typeof LIGHTS)[number];
/** The five lava lamps */
export const LAMPS: LightId[] = ["berry", "lime", "ocean", "peach", "mini"];
export const isLight = (v: unknown): v is LightId => LIGHTS.includes(v as LightId);
