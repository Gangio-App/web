import type { AudioProcessorOptions, Track, TrackProcessor } from "livekit-client";
import { createSignal } from "solid-js";

import { DENOISER_RATE, createVoiceDenoiser, denoiserTooSlow, loadDenoiser } from "./denoiser";
import { createDenoiser, destroyDenoiser } from "./rnnoise";

/** What the mic chain reads, every tick, so changes apply while you talk */
export interface MicSettings {
  inputVolume: number;
  gateEnabled: boolean;
  sensitivityAuto: boolean;
  /** dBFS */
  sensitivity: number;
  levelerEnabled: boolean;
  levelerTarget: number;
  levelerMaxBoost: number;
}

/** The settings that decide what the mic chain is and how the browser opens the mic */
export interface MicSource extends MicSettings {
  noiseSupression?: "disabled" | "browser" | "enhanced";
  echoCancellation?: boolean;
  autoGainControl: boolean;
}

/** How the browser itself should clean up the microphone */
export function micCapture(s: MicSource, noiseSuppression = s.noiseSupression === "browser") {
  return {
    echoCancellation: s.echoCancellation,
    noiseSuppression,
    // the browser's gain comes before our filter and would turn the noise up
    // first: with Enhanced the leveler does this job instead, after the filter
    autoGainControl: s.autoGainControl && s.noiseSupression !== "enhanced",
    channelCount: 1,
    sampleRate: 48000,
  };
}

/** What the mic chain should do right now */
export function micSettings(s: MicSource): MicSettings {
  const standIn = !s.levelerEnabled && s.autoGainControl && s.noiseSupression === "enhanced";
  return {
    inputVolume: s.inputVolume,
    gateEnabled: s.gateEnabled,
    sensitivityAuto: s.sensitivityAuto,
    sensitivity: s.sensitivity,
    levelerEnabled: s.levelerEnabled || standIn,
    levelerTarget: standIn ? -20 : s.levelerTarget,
    levelerMaxBoost: standIn ? 18 : s.levelerMaxBoost,
  };
}

/** Loudness of a block of samples in dBFS */
export function rmsDb(buffer: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < buffer.length; i++) sum += buffer[i] * buffer[i];
  return 20 * Math.log10(Math.sqrt(sum / buffer.length) + 1e-9);
}

/** dB to 0..1 for a meter that runs from -90 to -10 dBFS */
export const dbToMeter = (db: number) => Math.min(1, Math.max(0, (db + 90) / 80));

const TICK_MS = 20;
const HOLD_MS = 320;
/** Don't keep the mic waiting longer than this for the big filter's download */
const PATIENCE_MS = 3000;

/**
 * Input sensitivity: opens above a level and stays open for a moment after.
 * In auto mode the level follows the noise in the room (quietest moments
 * lately, plus a margin), so a fan or a keyboard stays out without any setup.
 */
export class NoiseGate {
  floor = -60;
  open = false;
  threshold = -55;
  #holdUntil = 0;

  step(db: number, now: number, s: Pick<MicSettings, "sensitivityAuto" | "sensitivity">) {
    if (s.sensitivityAuto) {
      // falls straight to a quieter moment, creeps up ~0.5 dB a second
      this.floor = Math.min(db, this.floor + (0.5 * TICK_MS) / 1000);
      this.floor = Math.min(-45, Math.max(-85, this.floor));
      this.threshold = Math.min(-38, Math.max(-70, this.floor + 12));
    } else {
      this.threshold = s.sensitivity;
    }
    // opens at the level, closes 3 dB lower so it doesn't chatter
    if (db >= this.threshold) {
      this.open = true;
      this.#holdUntil = now + HOLD_MS;
    } else if (db < this.threshold - 3 && now > this.#holdUntil) {
      this.open = false;
    }
    return this.open;
  }
}

export interface MicLevel {
  db: number;
  open: boolean;
  threshold: number;
}

/** What the processor is doing, for the live meter in settings */
export const [micLive, setMicLive] = createSignal<MicLevel | null>(null);

interface Filter {
  /** "voice" is DeepFilterNet3 with its voice gate, "light" is RNNoise */
  kind: "voice" | "light";
  node: AudioWorkletNode;
  stop(): void;
}

/**
 * The microphone chain: (noise filter) → input volume → volume leveler → input
 * sensitivity gate → limiter. Built once per track; every value is read live.
 * The noise filter is DeepFilterNet3. RNNoise stands in while that downloads,
 * and for good on devices that can't run it.
 */
export class MicProcessor implements TrackProcessor<Track.Kind.Audio, AudioProcessorOptions> {
  readonly name = "gangio-mic";
  processedTrack?: MediaStreamTrack;

  #ctx?: AudioContext;
  /** Ours, when LiveKit's context doesn't run at the filter's rate */
  #ownCtx?: AudioContext;
  #filter?: Filter;
  #source?: MediaStreamAudioSourceNode;
  #volume?: GainNode;
  /** The filter's own opinion on whether someone is speaking */
  #voice = true;
  /** Goes up on every build and destroy, so late work knows it is stale */
  #run = 0;
  #nodes: AudioNode[] = [];
  #timer?: ReturnType<typeof setInterval>;
  #stopTrack?: MediaStreamTrack;

  constructor(
    private read: () => MicSettings,
    readonly enhanced: boolean,
    private onLive: (level: MicLevel | null) => void = setMicLive,
    /** The noise filter gave up in the middle of a call and nothing could replace it */
    private onFilterLost?: () => void,
  ) {}

  /** Whether a noise filter is really running, not just asked for */
  get filtering() {
    return !!this.#filter;
  }

  get filterKind() {
    return this.#filter?.kind;
  }

  async init(opts: AudioProcessorOptions) {
    await this.#build(opts);
  }

  async restart(opts: AudioProcessorOptions) {
    await this.destroy();
    await this.#build(opts);
  }

  async #build(opts: AudioProcessorOptions) {
    const run = ++this.#run;
    // LiveKit leaves the context out when it restarts us on another microphone
    const given = (this.#ctx = opts.audioContext ?? this.#ctx);
    if (!given) throw new Error("no audio context for the microphone");
    const { ctx, source } = this.#listen(given, opts.track);
    this.#source = source;
    const volume = (this.#volume = ctx.createGain());
    if (this.enhanced) await this.#startFilter(ctx, run);
    if (run !== this.#run) return;

    const meter = ctx.createAnalyser();
    meter.fftSize = 1024;
    const leveler = ctx.createGain();
    const gate = ctx.createGain();
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -2;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.1;
    const destination = ctx.createMediaStreamDestination();

    this.#route();
    volume.connect(meter);
    volume.connect(leveler);
    leveler.connect(gate);
    gate.connect(limiter);
    limiter.connect(destination);
    this.#nodes = [source, volume, meter, leveler, gate, limiter, destination];
    this.processedTrack = destination.stream.getAudioTracks()[0];
    this.#stopTrack = this.processedTrack;

    const samples = new Float32Array(meter.fftSize);
    const detector = new NoiseGate();
    let levelDb = 0;
    let tick = 0;

    this.#timer = setInterval(() => {
      const s = this.read();
      const t = ctx.currentTime;
      volume.gain.setTargetAtTime(Math.max(0, s.inputVolume), t, 0.02);

      meter.getFloatTimeDomainData(samples);
      const db = rmsDb(samples);
      const open = s.gateEnabled ? detector.step(db, performance.now(), s) : true;
      gate.gain.setTargetAtTime(open ? 1 : 0, t, open ? 0.005 : 0.06);

      // leveling moves slowly and only while you are actually speaking
      if (s.levelerEnabled) {
        if (open && db > -55) {
          const want = Math.min(s.levelerMaxBoost, Math.max(-9, s.levelerTarget - db));
          levelDb += (want - levelDb) * 0.03;
        }
      } else {
        levelDb += (0 - levelDb) * 0.2;
      }
      leveler.gain.setTargetAtTime(10 ** (levelDb / 20), t, 0.05);

      if (++tick % 3 === 0) this.onLive({ db, open: open && this.#voice, threshold: detector.threshold });
    }, TICK_MS);
  }

  /** The microphone as a node, in a context the filter can work in when we need one */
  #listen(given: AudioContext, track: MediaStreamTrack) {
    const stream = new MediaStream([track]);
    if (this.enhanced && !denoiserTooSlow() && given.sampleRate !== DENOISER_RATE) {
      const own = new AudioContext({ sampleRate: DENOISER_RATE, latencyHint: "interactive" });
      try {
        // Firefox refuses a microphone that runs at another rate
        const source = own.createMediaStreamSource(stream);
        this.#ownCtx = own;
        void own.resume();
        return { ctx: own, source };
      } catch (e) {
        console.warn("[mic] can't listen at 48 kHz", e);
        void own.close();
      }
    }
    return { ctx: given, source: given.createMediaStreamSource(stream) };
  }

  /** Start the best filter this device can run */
  async #startFilter(ctx: AudioContext, run: number) {
    const strong = ctx.sampleRate === DENOISER_RATE && !denoiserTooSlow();
    if (strong) {
      const here = await Promise.race([
        loadDenoiser().then(() => true),
        new Promise<false>((resolve) => setTimeout(() => resolve(false), PATIENCE_MS)),
      ]).catch(() => false);
      if (here && (await this.#startStrong(ctx, run))) return;
      // still downloading: start with the light one and swap later
      if (!here) void loadDenoiser().then(() => this.#startStrong(ctx, run)).catch((e) => console.warn("[mic] noise filter", e));
    }
    if (run === this.#run) await this.#startLight(ctx, run);
  }

  async #startStrong(ctx: AudioContext, run: number) {
    if (run !== this.#run) return false;
    try {
      const { node, stop } = await createVoiceDenoiser(
        ctx,
        (open) => (this.#voice = open),
        (reason) => {
          console.warn("[mic] noise filter stopped:", reason);
          if (run === this.#run) void this.#replaceStrong(ctx, run);
        },
      );
      return this.#use({ kind: "voice", node, stop }, run);
    } catch (e) {
      console.warn("[mic] noise filter unavailable", e);
      return false;
    }
  }

  async #startLight(ctx: AudioContext, run: number) {
    try {
      const node = await createDenoiser(ctx);
      return this.#use({ kind: "light", node, stop: () => destroyDenoiser(node) }, run);
    } catch (e) {
      console.warn("[mic] light noise filter unavailable", e);
      return false;
    }
  }

  async #replaceStrong(ctx: AudioContext, run: number) {
    this.#dropFilter();
    this.#route();
    if (!(await this.#startLight(ctx, run)) && run === this.#run) this.onFilterLost?.();
  }

  /** Put a filter that is ready in the chain, in place of the one before it */
  #use(filter: Filter, run: number) {
    // too late, or the strong one got here first
    if (run !== this.#run || (filter.kind === "light" && this.#filter)) {
      filter.stop();
      return false;
    }
    this.#dropFilter();
    this.#filter = filter;
    // the strong one starts closed and says when it hears a voice
    this.#voice = filter.kind !== "voice";
    this.#route();
    return true;
  }

  #dropFilter() {
    this.#source?.disconnect();
    this.#filter?.stop();
    this.#filter = undefined;
    this.#voice = true;
  }

  #route() {
    if (!this.#source || !this.#volume) return;
    this.#source.disconnect();
    if (this.#filter) this.#source.connect(this.#filter.node).connect(this.#volume);
    else this.#source.connect(this.#volume);
  }

  async destroy() {
    this.#run++;
    if (this.#timer) clearInterval(this.#timer);
    this.#timer = undefined;
    for (const node of this.#nodes) {
      try {
        node.disconnect();
      } catch {
        /* already gone */
      }
    }
    this.#nodes = [];
    this.#stopTrack?.stop();
    this.#stopTrack = undefined;
    this.processedTrack = undefined;
    this.onLive(null);
    this.#dropFilter();
    this.#source = undefined;
    this.#volume = undefined;
    void this.#ownCtx?.close();
    this.#ownCtx = undefined;
  }
}
