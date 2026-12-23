import { createSignal } from "solid-js";

import { getDisableAllSounds, getSoundEnabled, getSoundVolume, type SoundId } from "../common/lib/sounds";

/** How long a call rings before it counts as unanswered */
export const RING_TIME = 30_000;

/** The direct message you're calling, while nobody has picked up */
const [outgoing, setOutgoing] = createSignal<
  { channelId: string; state: "ringing" | "unanswered" } | undefined
>(undefined, { equals: (a, b) => a?.channelId === b?.channelId && a?.state === b?.state });

export { outgoing, setOutgoing };

/** True while "Ring again" leaves and rejoins, so the call isn't logged as ended */
let redialing = false;
export const isRedialing = () => redialing;
export async function redial(leave: () => void, join: () => Promise<void>) {
  redialing = true;
  try {
    leave();
    await join();
  } finally {
    redialing = false;
  }
}

/** Play a ring over and over until the returned function is called */
export function loopRing(id: SoundId, file: string) {
  if (getDisableAllSounds() || !getSoundEnabled(id)) return () => {};
  const audio = new Audio(file);
  audio.loop = true;
  audio.volume = getSoundVolume();
  // browsers stay silent until the page has been clicked once
  void audio.play().catch(() => {});
  return () => {
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
  };
}
