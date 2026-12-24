/**
 * Runs DeepFilterNet3 on the microphone, then lets sound through only while
 * someone is speaking. The filter takes out steady noise and keys; the voice
 * gate takes out what is left between words, like chewing, which is loud and
 * close to the mic and so gets past a gate that only looks at volume.
 *
 * Served as it is (no bundling), so keep it free of imports.
 */

const FRAME = 480; // 10 ms at 48 kHz

/** Decides, every 10 ms, whether someone is speaking */
class VoiceGate {
  // tuned with recordings of speech, chewing and typing
  static OPEN = 0.65;
  static KEEP = 0.3;
    static HOLD_FRAMES = 35;

  open = false;
  #hold = 0;

  /**
   * @param {number} voice chance that the filtered sound is a voice, 0..1
   * @param {number} db loudness of the filtered sound
   */
  step(voice, db) {
    if (voice >= VoiceGate.OPEN && db > -60) {
      this.open = true;
      this.#hold = VoiceGate.HOLD_FRAMES;
    } else if (this.open && voice >= VoiceGate.KEEP && db > -60) {
      this.#hold = Math.max(this.#hold, VoiceGate.HOLD_FRAMES >> 1);
    } else if (this.#hold > 0) {
      this.#hold--;
    } else {
      this.open = false;
    }
    return this.open;
  }
}

/**
 * The filter and the voice check were made for a normal speaking volume and
 * miss words from a quiet mic. So they get the sound at that volume, and it
 * is turned back down afterwards.
 */
const LOUD = -18; // dBFS of the loudest moments
const MOST = 30; // dB
/** Turn up this much a frame until a voice is heard (6 dB a second), slowly after that */
const SEARCH = 0.06;
const FORGET = 0.005;
/** Turn down at most this much a frame: a jump makes the filter swallow words */
const EASE = 0.3;
/** The filter gives a frame back this many frames later */
const FILTER_DELAY = 3;

/** Sound is held back this long, so a word's start is still there when the gate opens */
const LOOKAHEAD = 2;
/** Gain moves over a frame when opening, over eight when closing */
const RISE = 1 / FRAME;
const FALL = 1 / (FRAME * 8);

/** Judge the speed over this many frames (3 s) */
const SPEED_WINDOW = 300;
/** Share of real time the filter may use before the lighter one takes over */
const SPEED_LIMIT = 0.6;
/** Before the first sound: this many frames, and the share they may take */
const TRIAL = 40;
const TRIAL_LIMIT = 0.4; // speech takes about half as much again as this noise

class GangioDenoiser extends AudioWorkletProcessor {
  #w;
  #d = 0;
  #in;
  #out;
  #info;
  #filled = 0;
  #loudest = LOUD;
  #heard = false;
  #boostDb = 0;
  #boosts = new Float32Array(FILTER_DELAY + 1).fill(1);
  #boostAt = 0;
  #gate = new VoiceGate();
  #gain = 0;
  // delay line of finished frames, then what is ready to play
  #late = Array.from({ length: LOOKAHEAD }, () => new Float32Array(FRAME));
  #lateAt = 0;
  #ready = new Float32Array(FRAME * 4);
  #readAt = 0;
  #writeAt = 0;
  #available = 0;
  #started = false;
  #frames = 0;
  #busy = 0;
  #wasOpen = false;
  #done = false;

  constructor(options) {
    super();
    this.port.onmessage = (e) => {
      if (e.data === "stop") this.#stop();
    };
    try {
      this.#w = new WebAssembly.Instance(options.processorOptions.module, {}).exports;
      this.#d = this.#w.denoiser_new(100);
      if (!this.#d) throw new Error("the model did not start");
      this.#views();
      if (this.#trial() > TRIAL_LIMIT) {
        this.#stop("slow");
        return;
      }
      this.port.postMessage({ type: "ready" });
    } catch (e) {
      this.#done = true;
      this.port.postMessage({ type: "failed", error: String(e) });
    }
  }

  /** Views go stale when the wasm memory grows */
  #views() {
    const at = (p, n) => new Float32Array(this.#w.memory.buffer, p, n);
    this.#in = at(this.#w.denoiser_input(this.#d), FRAME);
    this.#out = at(this.#w.denoiser_output(this.#d), FRAME);
    this.#info = at(this.#w.denoiser_info(this.#d), 3);
  }

  /** Share of real time this device needs, found out with soft noise */
  #trial() {
    let began = 0;
    for (let n = -20; n < TRIAL; n++) {
      // the first frames are slow while everything warms up
      if (n === 0) began = Date.now();
      for (let i = 0; i < FRAME; i++) this.#in[i] = (Math.random() - 0.5) * 0.01;
      this.#w.denoiser_process(this.#d);
      if (this.#in.buffer !== this.#w.memory.buffer) this.#views();
    }
    return (Date.now() - began) / (TRIAL * 10);
  }

  #stop(why) {
    if (why) this.port.postMessage({ type: why });
    if (this.#d) this.#w.denoiser_free(this.#d);
    this.#d = 0;
    this.#done = true;
    this.port.close();
  }

  #frame() {
    let sum = 0;
    for (let i = 0; i < FRAME; i++) sum += this.#in[i] * this.#in[i];
    const level = 10 * Math.log10(sum / FRAME + 1e-12);
    if (!this.#heard) this.#loudest -= SEARCH;
    else if (this.#wasOpen) this.#loudest -= FORGET;
    this.#loudest = Math.max(level, this.#loudest, LOUD - MOST);
    const want = Math.max(0, LOUD - this.#loudest);
    this.#boostDb = Math.max(want, this.#boostDb - EASE);
    const boost = 10 ** (this.#boostDb / 20);
    for (let i = 0; i < FRAME; i++) this.#in[i] *= boost;
    this.#boosts[this.#boostAt] = boost;
    this.#boostAt = (this.#boostAt + 1) % this.#boosts.length;

    const began = Date.now();
    const ok = this.#w.denoiser_process(this.#d);
    if (this.#in.buffer !== this.#w.memory.buffer) this.#views();
    if (!ok) {
      this.#done = true;
      this.port.postMessage({ type: "failed", error: "a frame failed" });
      return;
    }
    // Date is all a worklet has: coarse, but it evens out over 300 frames
    this.#busy += Date.now() - began;
    if (++this.#frames === SPEED_WINDOW) {
      const share = this.#busy / (SPEED_WINDOW * 10);
      this.port.postMessage({ type: "speed", share });
      if (share > SPEED_LIMIT) this.port.postMessage({ type: "slow" });
      this.#frames = this.#busy = 0;
    }

    sum = 0;
    for (let i = 0; i < FRAME; i++) sum += this.#out[i] * this.#out[i];
    const open = this.#gate.step(this.#info[2], 10 * Math.log10(sum / FRAME + 1e-12));
    if (open) this.#heard = true;
    if (open !== this.#wasOpen) this.port.postMessage({ type: "voice", open: (this.#wasOpen = open) });

    // play the oldest held frame, with the gain the newest one asks for
    const late = this.#late[this.#lateAt];
    for (let i = 0; i < FRAME; i++) {
      this.#gain = open ? Math.min(1, this.#gain + RISE) : Math.max(0, this.#gain - FALL);
      this.#ready[this.#writeAt] = late[i] * this.#gain;
      this.#writeAt = (this.#writeAt + 1) % this.#ready.length;
    }
    // the oldest boost in the ring belongs to the frame that just came out
    const undo = 1 / this.#boosts[this.#boostAt];
    for (let i = 0; i < FRAME; i++) late[i] = this.#out[i] * undo;
    this.#lateAt = (this.#lateAt + 1) % LOOKAHEAD;
    this.#available += FRAME;
  }

  process(inputs, outputs) {
    if (this.#done) return false;
    const input = inputs[0][0];
    const output = outputs[0][0];
    if (!input) return true;

    for (let i = 0; i < input.length && !this.#done; i++) {
      this.#in[this.#filled++] = input[i];
      if (this.#filled === FRAME) {
        this.#filled = 0;
        this.#frame();
      }
    }

    // 480 is not a multiple of 128: start with enough in hand to never run dry
    if (!this.#started && this.#available >= FRAME) this.#started = true;
    if (this.#started && this.#available >= output.length) {
      for (let i = 0; i < output.length; i++) {
        output[i] = this.#ready[this.#readAt];
        this.#readAt = (this.#readAt + 1) % this.#ready.length;
      }
      this.#available -= output.length;
    }
    return true;
  }
}

registerProcessor("gangio-denoiser", GangioDenoiser);
