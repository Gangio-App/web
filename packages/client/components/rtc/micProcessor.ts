import type { AudioProcessorOptions, Track, TrackProcessor } from "livekit-client";
import { createSignal } from "solid-js";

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

/** What the processor is doing, for the live meter in settings */
export const [micLive, setMicLive] = createSignal<{ db: number; open: boolean; threshold: number } | null>(null);

/**
 * The microphone chain: (RNNoise) → input volume → volume leveler → input
 * sensitivity gate → limiter. Built once per track; every value is read live.
 */
export class MicProcessor implements TrackProcessor<Track.Kind.Audio, AudioProcessorOptions> {
  readonly name = "gangio-mic";
  processedTrack?: MediaStreamTrack;

  #ctx?: AudioContext;
  #denoiser?: AudioWorkletNode;
  #nodes: AudioNode[] = [];
  #timer?: ReturnType<typeof setInterval>;
  #stopTrack?: MediaStreamTrack;

  constructor(
    private read: () => MicSettings,
    readonly enhanced: boolean,
  ) {}

  /** Whether RNNoise is really running, not just asked for */
  get filtering() {
    return !!this.#denoiser;
  }

  async init(opts: AudioProcessorOptions) {
    await this.#build(opts);
  }

  async restart(opts: AudioProcessorOptions) {
    await this.destroy();
    await this.#build(opts);
  }

  async #build(opts: AudioProcessorOptions) {
    // LiveKit leaves the context out when it restarts us on another microphone
    const ctx = (this.#ctx = opts.audioContext ?? this.#ctx);
    if (!ctx) throw new Error("no audio context for the microphone");
    if (this.enhanced) {
      try {
        this.#denoiser = await createDenoiser(ctx);
      } catch (e) {
        console.warn("[mic] noise filter unavailable", e);
      }
    }

    const source = ctx.createMediaStreamSource(new MediaStream([opts.track]));
    const volume = ctx.createGain();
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

    if (this.#denoiser) source.connect(this.#denoiser).connect(volume);
    else source.connect(volume);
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

      if (++tick % 3 === 0) setMicLive({ db, open, threshold: detector.threshold });
    }, TICK_MS);
  }

  async destroy() {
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
    setMicLive(null);
    if (this.#denoiser) destroyDenoiser(this.#denoiser);
    this.#denoiser = undefined;
  }
}
