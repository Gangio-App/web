type VoiceLike = {
  state(): string;
  microphone(): boolean;
  toggleMute(): Promise<void>;
};

/**
 * Push to talk, shared by the in-page key handler and the desktop app's global
 * key listener (which keeps working while a game has focus). Presses and
 * releases run one after another, so a quick tap can never leave the mic open.
 */
let held = false;
let unmuted = false;
let queue: Promise<unknown> = Promise.resolve();

const run = (job: () => Promise<void>) => {
  queue = queue.then(job).catch(() => {});
};

export function pttPress(voice: VoiceLike) {
  if (held) return;
  held = true;
  run(async () => {
    unmuted = false;
    if (held && voice.state() === "CONNECTED" && !voice.microphone()) {
      await voice.toggleMute();
      unmuted = true;
    }
  });
}

export function pttRelease(voice: VoiceLike) {
  if (!held) return;
  held = false;
  run(async () => {
    if (unmuted && voice.microphone()) await voice.toggleMute();
    unmuted = false;
  });
}

export const pttIsHeld = () => held;
