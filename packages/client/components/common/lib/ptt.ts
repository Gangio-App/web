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

/** How long the mic stays open after you let go of the key */
let releaseDelay = 0;
export const setPttReleaseDelay = (ms: number) => {
  releaseDelay = Math.max(0, Math.min(2000, ms || 0));
};

export function pttPress(voice: VoiceLike) {
  if (held) return;
  held = true;
  run(async () => {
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
    if (releaseDelay) await new Promise((done) => setTimeout(done, releaseDelay));
    // pressed again during the delay: the mic just stays open
    if (held) return;
    if (unmuted && voice.microphone()) await voice.toggleMute();
    unmuted = false;
  });
}

export const pttIsHeld = () => held;
