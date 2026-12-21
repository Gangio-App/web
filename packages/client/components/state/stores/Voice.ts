import { State } from "..";

import { AbstractStore } from ".";

/**
 * Possible noise suppresion states. Browser is browser noise suppresion and enhanced is machine learning suppression via RNNoise.
 */
export type NoiseSuppresionState = "disabled" | "browser" | "enhanced";

const NoiseSuppresionStates: NoiseSuppresionState[] = [
  "disabled",
  "browser",
  "enhanced",
];

export interface TypeVoice {
  preferredAudioInputDevice?: string;
  preferredAudioOutputDevice?: string;

  autoGainControl: boolean;
  echoCancellation: boolean;
  noiseSupression: NoiseSuppresionState;

  inputVolume: number;
  outputVolume: number;

  userVolumes: Record<string, number>;
  userMutes: Record<string, boolean>;

  /** volume and mute for what someone shares (screen share sound), by user */
  streamVolumes: Record<string, number>;
  streamMutes: Record<string, boolean>;

  /** open the mic only above a level; auto follows the room's noise */
  sensitivityAuto: boolean;
  /** manual threshold in dBFS (-90 quiet .. -10 loud); only used when the gate is on and not auto */
  sensitivity: number;
  /** the gate is on at all */
  gateEnabled: boolean;
  /** automatic volume leveling */
  levelerEnabled: boolean;
  /** loudness the leveler aims for, dBFS */
  levelerTarget: number;
  /** most the leveler may boost, dB */
  levelerMaxBoost: number;
  /** push to talk keeps the mic open this long after you let go, ms */
  pttReleaseDelay: number;
}

/**
 * Handles enabling and disabling client experiments.
 */
export class Voice extends AbstractStore<"voice", TypeVoice> {
  /**
   * Construct store
   * @param state State
   */
  constructor(state: State) {
    super(state, "voice");
  }

  /**
   * Hydrate external context
   */
  hydrate(): void {
    /** nothing needs to be done */
  }

  /**
   * Generate default values
   */
  default(): TypeVoice {
    return {
      autoGainControl: true,
      echoCancellation: true,
      noiseSupression: "browser",
      inputVolume: 1.0,
      outputVolume: 1.0,
      userVolumes: {},
      userMutes: {},
      streamVolumes: {},
      streamMutes: {},
      sensitivityAuto: true,
      sensitivity: -55,
      gateEnabled: false,
      levelerEnabled: false,
      levelerTarget: -20,
      levelerMaxBoost: 12,
      pttReleaseDelay: 150,
    };
  }

  /**
   * Validate the given data to see if it is compliant and return a compliant object
   */
  clean(input: Partial<TypeVoice>): TypeVoice {
    const data = this.default();

    if (typeof input.preferredAudioInputDevice === "string") {
      data.preferredAudioInputDevice = input.preferredAudioInputDevice;
    }

    if (typeof input.preferredAudioOutputDevice === "string") {
      data.preferredAudioOutputDevice = input.preferredAudioOutputDevice;
    }

    if (typeof input.autoGainControl === "boolean") data.autoGainControl = input.autoGainControl;
    if (typeof input.echoCancellation === "boolean") {
      data.echoCancellation = input.echoCancellation;
    }

    // migrate legacy noise suppression to new suppression state
    if ((input.noiseSupression as unknown) === "true") {
      data.noiseSupression = "browser";
    } else if ((input.noiseSupression as unknown) === "false") {
      data.noiseSupression = "disabled";
    } else if (
      input.noiseSupression &&
      NoiseSuppresionStates.includes(input.noiseSupression)
    ) {
      data.noiseSupression = input.noiseSupression;
    }

    if (typeof input.inputVolume === "number") {
      data.inputVolume = input.inputVolume;
    }

    if (typeof input.outputVolume === "number") {
      data.outputVolume = input.outputVolume;
    }

    if (typeof input.userVolumes === "object") {
      Object.entries(input.userVolumes)
        .filter(
          ([userId, volume]) =>
            typeof userId === "string" && typeof volume === "number",
        )
        .forEach(([k, v]) => (data.userVolumes[k] = v));
    }

    if (typeof input.userMutes === "object") {
      Object.entries(input.userMutes)
        .filter(
          ([userId, muted]) => typeof userId === "string" && muted === true,
        )
        .forEach(([k, v]) => (data.userMutes[k] = v));
    }

    const num = (v: unknown, min: number, max: number, fallback: number) =>
      typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
    if (typeof input.sensitivityAuto === "boolean") data.sensitivityAuto = input.sensitivityAuto;
    if (typeof input.gateEnabled === "boolean") data.gateEnabled = input.gateEnabled;
    if (typeof input.levelerEnabled === "boolean") data.levelerEnabled = input.levelerEnabled;
    data.sensitivity = num(input.sensitivity, -90, -10, data.sensitivity);
    data.levelerTarget = num(input.levelerTarget, -40, -10, data.levelerTarget);
    data.levelerMaxBoost = num(input.levelerMaxBoost, 0, 30, data.levelerMaxBoost);
    data.pttReleaseDelay = num(input.pttReleaseDelay, 0, 2000, data.pttReleaseDelay);

    if (input.streamVolumes && typeof input.streamVolumes === "object") {
      Object.entries(input.streamVolumes)
        .filter(([, volume]) => typeof volume === "number")
        .forEach(([k, v]) => (data.streamVolumes[k] = v));
    }

    if (input.streamMutes && typeof input.streamMutes === "object") {
      Object.entries(input.streamMutes)
        .filter(([, muted]) => muted === true)
        .forEach(([k, v]) => (data.streamMutes[k] = v));
    }

    return data;
  }

  /** Set the volume of someone's screen share sound */
  setStreamVolume(userId: string, volume: number) {
    this.set("streamVolumes", userId, volume);
  }

  /** Volume of someone's screen share sound (1 = normal) */
  getStreamVolume(userId: string): number {
    return this.get().streamVolumes[userId] ?? 1.0;
  }

  /** Mute or unmute someone's screen share sound */
  setStreamMuted(userId: string, muted: boolean) {
    this.set("streamMutes", userId, muted);
  }

  /** Whether someone's screen share sound is muted */
  getStreamMuted(userId: string): boolean {
    return this.get().streamMutes[userId] || false;
  }

  /**
   * Set a user's volume
   * @param userId User ID
   * @param volume Volume
   */
  setUserVolume(userId: string, volume: number) {
    this.set("userVolumes", userId, volume);
  }

  /**
   * Get a user's volume
   * @param userId User ID
   * @returns Volume or default
   */
  getUserVolume(userId: string): number {
    return this.get().userVolumes[userId] || 1.0;
  }

  /**
   * Set whether a user is muted
   * @param userId User ID
   * @param muted Whether they should be muted
   */
  setUserMuted(userId: string, muted: boolean) {
    this.set("userMutes", userId, muted);
  }

  /**
   * Get whether a user is muted
   * @param userId User ID
   * @returns Whether muted
   */
  getUserMuted(userId: string): boolean {
    return this.get().userMutes[userId] || false;
  }

  /**
   * Set the preferred audio input device
   */
  set preferredAudioInputDevice(value: string) {
    this.set("preferredAudioInputDevice", value);
  }

  /**
   * Set the preferred audio output device
   */
  set preferredAudioOutputDevice(value: string) {
    this.set("preferredAudioOutputDevice", value);
  }

  /**
   * Set echo cancellation
   */
  set echoCancellation(value: boolean) {
    this.set("echoCancellation", value);
  }

  /**
   * Set noise cancellation
   */
  set noiseSupression(value: NoiseSuppresionState) {
    this.set("noiseSupression", value);
  }

  /**
   * Set input volume
   */
  set inputVolume(value: number) {
    this.set("inputVolume", value);
  }

  /**
   * Set output volume
   */
  set outputVolume(value: number) {
    this.set("outputVolume", value);
  }

  /**
   * Get the preferred audio input device
   */
  get preferredAudioInputDevice(): string | undefined {
    return this.get().preferredAudioInputDevice;
  }

  /**
   * Get the preferred audio output device
   */
  get preferredAudioOutputDevice(): string | undefined {
    return this.get().preferredAudioOutputDevice;
  }

  get autoGainControl(): boolean {
    return this.get().autoGainControl ?? true;
  }

  set autoGainControl(value: boolean) {
    this.set("autoGainControl", value);
  }

  /**
   * Get echo cancellation
   */
  get echoCancellation(): boolean | undefined {
    return this.get().echoCancellation;
  }

  /**
   * Get noise supression
   */
  get noiseSupression(): NoiseSuppresionState | undefined {
    return this.get().noiseSupression;
  }

  /**
   * Get input volume
   */
  get inputVolume(): number {
    return this.get().inputVolume;
  }

  /**
   * Get noise supression
   */
  get outputVolume(): number {
    return this.get().outputVolume;
  }
  get sensitivityAuto(): boolean { return this.get().sensitivityAuto ?? true; }
  set sensitivityAuto(value: boolean) { this.set("sensitivityAuto", value); }
  get sensitivity(): number { return this.get().sensitivity ?? -55; }
  set sensitivity(value: number) { this.set("sensitivity", value); }
  get gateEnabled(): boolean { return this.get().gateEnabled ?? false; }
  set gateEnabled(value: boolean) { this.set("gateEnabled", value); }
  get levelerEnabled(): boolean { return this.get().levelerEnabled ?? false; }
  set levelerEnabled(value: boolean) { this.set("levelerEnabled", value); }
  get levelerTarget(): number { return this.get().levelerTarget ?? -20; }
  set levelerTarget(value: number) { this.set("levelerTarget", value); }
  get levelerMaxBoost(): number { return this.get().levelerMaxBoost ?? 12; }
  set levelerMaxBoost(value: number) { this.set("levelerMaxBoost", value); }
  get pttReleaseDelay(): number { return this.get().pttReleaseDelay ?? 150; }
  set pttReleaseDelay(value: number) { this.set("pttReleaseDelay", value); }
}
