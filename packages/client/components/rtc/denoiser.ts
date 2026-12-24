import filterUrl from "./denoise/denoise.bin?url";
import workletUrl from "./denoise/denoiser.worklet.js?url";

/**
 * GangioDFVR (Deep Filter Voice Reducer), our strongest noise filter:
 * DeepFilterNet3 with our own voice gate and level matching. It is part of
 * our own build and runs on the user's device (see denoise/crate to rebuild).
 */

/** The filter is made for this rate and nothing else */
export const DENOISER_RATE = 48000;

const DOWNLOAD_MS = 60_000;
const START_MS = 15_000;

let compiled: Promise<WebAssembly.Module> | undefined;
/** A game that is loading can keep a fast device busy for a moment, so try again later */
const REST_MS = 10 * 60_000;
let slowUntil = 0;

/** This device couldn't keep up a moment ago: the next microphone after a while tries again */
export const denoiserTooSlow = () => Date.now() < slowUntil;

/** Download the filter ahead of time. Forgets a failure, so the next try starts over */
export function loadDenoiser() {
  return (compiled ??= fetch(filterUrl, { signal: AbortSignal.timeout(DOWNLOAD_MS) })
    .then((res) => {
      if (!res.ok) throw new Error(`noise filter: ${res.status}`);
      // packed in the repo (20 MB down to 11), whatever the server does
      return new Response(res.body!.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
    })
    .then((bytes) => WebAssembly.compile(bytes))
    .catch((e) => {
      compiled = undefined;
      throw e;
    }));
}

export interface VoiceDenoiser {
  node: AudioWorkletNode;
  stop(): void;
}

/**
 * Start the filter in a 48 kHz context; resolves once it can take sound.
 * `onVoice` follows the voice gate, `onTrouble` means it has to be replaced.
 */
export async function createVoiceDenoiser(
  ctx: BaseAudioContext,
  onVoice: (open: boolean) => void,
  onTrouble: (reason: string) => void,
): Promise<VoiceDenoiser> {
  const [module] = await Promise.all([loadDenoiser(), ctx.audioWorklet.addModule(workletUrl)]);
  const node = new AudioWorkletNode(ctx, "gangio-denoiser", {
    processorOptions: { module },
    numberOfInputs: 1,
    numberOfOutputs: 1,
    outputChannelCount: [1],
    channelCount: 1,
    channelCountMode: "explicit",
  });
  const stop = () => {
    node.port.postMessage("stop");
    node.port.onmessage = null;
    node.disconnect();
  };

  let ready = false;
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("noise filter took too long to start")), START_MS);
    node.onprocessorerror = () => {
      reject(new Error("noise filter crashed"));
      if (ready) onTrouble("crashed");
    };
    node.port.onmessage = ({ data }) => {
      switch (data.type) {
        case "ready":
          clearTimeout(timer);
          ready = true;
          return resolve();
        case "voice":
          return onVoice(data.open);
        case "slow":
          slowUntil = Date.now() + REST_MS;
          clearTimeout(timer);
          reject(new Error("this device is too slow"));
          if (ready) onTrouble("this device is too slow");
          return;
        case "failed":
          clearTimeout(timer);
          reject(new Error(data.error));
          if (ready) onTrouble(data.error);
      }
    };
  }).catch((e) => {
    stop();
    throw e;
  });
  return { node, stop };
}
