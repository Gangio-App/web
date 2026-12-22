import env from "@revolt/common/lib/env";

/** RNNoise build used by livekit-rnnoise-processor 2.0.0, pinned to a commit */
const DEFAULT_URL =
  "https://cdn.jsdelivr.net/gh/dadadah/livekit-rnnoise-processor@860d8053d4917389dfdebb20d88d0bb6ce950bda/dist/";
const TIMEOUT_MS = 10_000;

const base = () => env.RNNOISE_WORKLET_CDN_URL || DEFAULT_URL;

let binary: Promise<ArrayBuffer> | undefined;
const modules = new WeakMap<BaseAudioContext, Promise<void>>();

async function fetchBinary() {
  const res = await fetch(`${base()}rnnoise.wasm`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`rnnoise.wasm: ${res.status}`);
  const buffer = await res.arrayBuffer();
  // the worklet stays silent on a broken file, so find out here
  if (!WebAssembly.validate(buffer)) throw new Error("rnnoise.wasm is not valid");
  return buffer;
}

/** Forget a failed load, so the next try starts over */
function loadBinary() {
  return (binary ??= fetchBinary().catch((e) => {
    binary = undefined;
    throw e;
  }));
}

function loadModule(ctx: BaseAudioContext) {
  let loading = modules.get(ctx);
  if (!loading) {
    let timer: ReturnType<typeof setTimeout>;
    loading = Promise.race([
      ctx.audioWorklet.addModule(`${base()}DenoiserWorklet.js`),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("DenoiserWorklet.js timed out")), TIMEOUT_MS);
      }),
    ])
      .catch((e) => {
        modules.delete(ctx);
        throw e;
      })
      .finally(() => clearTimeout(timer));
    modules.set(ctx, loading);
  }
  return loading;
}

/** An RNNoise node for the mic chain. Rejects when it can't be loaded. */
export async function createDenoiser(ctx: BaseAudioContext): Promise<AudioWorkletNode> {
  const [rnnoiseBuffer] = await Promise.all([loadBinary(), loadModule(ctx)]);
  return new AudioWorkletNode(ctx, "DenoiserWorklet", {
    processorOptions: { rnnoiseBuffer },
    numberOfInputs: 1,
    numberOfOutputs: 1,
    outputChannelCount: [1],
  });
}

export function destroyDenoiser(node: AudioWorkletNode) {
  node.port.postMessage({ message: "DESTROY" });
  node.disconnect();
}
