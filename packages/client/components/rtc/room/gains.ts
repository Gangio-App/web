import { createSignal } from "solid-js";

/**
 * Voice volume per participant set by the voice room (closer = louder).
 * Empty when nobody is looking at the room, so calls sound as usual.
 */
const [gains, setGains] = createSignal<ReadonlyMap<string, number>>(new Map());

export const roomGain = (identity: string) => gains().get(identity) ?? 1;
export const setRoomGains = (g: ReadonlyMap<string, number>) => {
  // skip tiny changes: every update re-renders the audio elements' volume
  const old = gains();
  let changed = g.size !== old.size;
  if (!changed) for (const [k, v] of g) if (Math.abs((old.get(k) ?? -1) - v) > 0.02) changed = true;
  if (changed) setGains(new Map(g));
};
export const clearRoomGains = () => setGains(new Map());
