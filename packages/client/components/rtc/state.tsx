import { trackStream } from "../common/lib/streamTime";
import {
  Accessor,
  JSX,
  Setter,
  batch,
  createContext,
  createSignal,
  useContext,
  createEffect,
  on,
  onCleanup,
} from "solid-js";
import { useClient } from "@revolt/client";
import { useLingui } from "@lingui-solid/solid/macro";
import { useModals } from "@revolt/modal";
import { useLocation, useNavigate } from "@revolt/routing";
import { RoomContext } from "solid-livekit-components";

import { type AudioCaptureOptions, AudioPresets, DisconnectReason, Room, RoomEvent, Track, ScreenSharePresets, VideoPresets } from "livekit-client";
import { monitorShare, streamUnderLoad } from "./streamPerformance";
import E2EEWorker from "livekit-client/e2ee-worker?worker";
import { Channel } from "stoat.js";

import { useState } from "@revolt/state";
import { Voice as VoiceSettings } from "@revolt/state/stores/Voice";
import { VoiceCallCardContext } from "@revolt/ui/components/features/voice/callCard/VoiceCallCard";

import { MicProcessor, micCapture, micSettings } from "./micProcessor";
import { InRoom } from "./components/InRoom";
import { RoomAudioManager } from "./components/RoomAudioManager";
import { VoiceNoticeHost, showVoiceNotice } from "./components/VoiceNotice";
import { CallEncryption, callEncryptionSupported } from "./e2ee";
import { nodeUrl, pickVoiceNode } from "./nodes";
import { playSound } from "../common/lib/sounds";
import { activityFromTitle, afkSettings, pingStreaming, serverBoostLevel, setMyActivity, setStreamThumb, snapshotTrack } from "../common/lib/gangio";

/** Title of the window picked in the desktop share picker */
let lastShareTitle: string | undefined;

type State =
  | "READY"
  | "DISCONNECTED"
  | "CONNECTING"
  | "CONNECTED"
  | "RECONNECTING";

// ---------------------------------------------------------------------------
// Screen share quality types & presets
// ---------------------------------------------------------------------------

export type ScreenShareResolution = "low" | "medium" | "high" | "ultra" | "4k";
export type ScreenShareFrameRate = 15 | 24 | 30 | 60;
export type CameraQuality = "360p" | "720p" | "1080p" | "1080p60";

/**
 * What Genesis unlocks for calls. Free: screen share up to 1080p 30, camera
 * up to 720p 30 (micup's free tier stops at 720p for both). Genesis: 1440p
 * and 4K screen share, 60 FPS, and 1080p / 1080p 60 camera.
 */
export const GENESIS_SCREEN_RESOLUTIONS: ScreenShareResolution[] = ["ultra", "4k"];
export const GENESIS_FRAME_RATES: ScreenShareFrameRate[] = [60];
export const GENESIS_CAMERA_QUALITIES: CameraQuality[] = ["1080p", "1080p60"];

/**
 * A boosted server lifts some of these for everyone in its voice channels:
 * the boost level each one needs. 4K isn't listed, it stays with Genesis.
 */
const BOOST_UNLOCKS: Partial<Record<ScreenShareResolution | ScreenShareFrameRate | CameraQuality, number>> = {
  60: 1,
  ultra: 2,
  "1080p": 2,
  "1080p60": 3,
};

/** Voice bitrate by the server's boost level */
export const VOICE_BITRATES = [64_000, 96_000, 128_000, 192_000];

const CAMERA: Record<CameraQuality, { width: number; height: number; frameRate: number; maxBitrate: number }> = {
  "360p": { width: 640, height: 360, frameRate: 30, maxBitrate: 600_000 },
  "720p": { width: 1280, height: 720, frameRate: 30, maxBitrate: 2_500_000 },
  "1080p": { width: 1920, height: 1080, frameRate: 30, maxBitrate: 4_000_000 },
  "1080p60": { width: 1920, height: 1080, frameRate: 60, maxBitrate: 6_000_000 },
};

const CAMERA_KEY = "gangio:camera-quality";

/** Screen share quality you picked, kept between calls */
const SCREEN_KEY = "gangio:screen-share";

/** Gaming favours smooth motion, Screen share sharp text; Custom is your own pick */
export type ScreenSharePreset = "gaming" | "screen" | "custom";
export const SCREEN_SHARE_PRESET_VALUES: Record<
  Exclude<ScreenSharePreset, "custom">,
  { resolution: ScreenShareResolution; frameRate: ScreenShareFrameRate }
> = {
  gaming: { resolution: "high", frameRate: 60 },
  screen: { resolution: "ultra", frameRate: 30 },
};

type SavedScreen = {
  resolution?: ScreenShareResolution;
  frameRate?: ScreenShareFrameRate;
  audio?: boolean;
  preset?: ScreenSharePreset;
  autoPause?: boolean;
  performanceMode?: boolean;
  showOwn?: boolean;
};

function readScreen(): SavedScreen {
  try {
    return JSON.parse((typeof localStorage !== "undefined" && localStorage.getItem(SCREEN_KEY)) || "{}");
  } catch {
    return {};
  }
}

/**
 * Maps each resolution tier to the closest LiveKit ScreenSharePreset.
 * "ultra" (1440p) uses h1080fps30 for the encoding profile — the actual
 * capture resolution is overridden via captureOptions.
 */
export const SCREEN_SHARE_PRESETS = {
  low:    ScreenSharePresets.h360fps15,
  medium: ScreenSharePresets.h720fps30,
  high:   ScreenSharePresets.h1080fps30,
  ultra:  ScreenSharePresets.h1080fps30, // encoding profile; capture is 1440p
  "4k":   ScreenSharePresets.original,
} as const;

/**
 * Capture resolution dimensions per tier.
 * These are passed into getDisplayMedia / LiveKit captureOptions.
 */
const SCREEN_SHARE_DIMENSIONS: Record<
  ScreenShareResolution,
  { width: number; height: number }
> = {
  low:    { width: 640,  height: 360  },
  medium: { width: 1280, height: 720  },
  high:   { width: 1920, height: 1080 },
  ultra:  { width: 2560, height: 1440 },
  "4k":   { width: 3840, height: 2160 },
};

/** Bitrate ceilings at 30 fps, tuned so text stays sharp */
const SCREEN_SHARE_BITRATES: Record<ScreenShareResolution, number> = {
  low: 600_000,
  medium: 2_200_000,
  high: 6_000_000,
  ultra: 9_000_000,
  "4k": 12_000_000,
};

/**
 * Whether this device encodes H.264 on the graphics card. Like micup, we send
 * shares and camera as H.264 when it does: a hardware encoder keeps 1080p60
 * smooth where VP9 in software drops frames and heats the CPU.
 */
let hardwareH264 = false;
(async () => {
  try {
    const probe = (width: number, height: number, framerate: number) =>
      navigator.mediaCapabilities?.encodingInfo({
        type: "webrtc",
        video: { contentType: "video/h264", width, height, bitrate: 6_000_000, framerate },
      } as MediaEncodingConfiguration);
    const info = await probe(1920, 1080, 60);
    hardwareH264 = !!info?.supported && !!info.powerEfficient;
  } catch {
    hardwareH264 = false;
  }
})();

/** The codec to send video with, and the one to fall back on */
export function pickVideoCodec(motion: boolean) {
  if (hardwareH264) return { videoCodec: "h264" as const, backupCodec: { codec: "vp8" as const } };
  // no hardware encoder: VP8 is the cheapest to encode for fast motion, VP9 keeps text sharp at low bitrates
  return motion
    ? { videoCodec: "vp8" as const, backupCodec: false as const }
    : { videoCodec: "vp9" as const, backupCodec: { codec: "vp8" as const } };
}

/** Clamp any stored framerate to a valid option; fall back to 30. */
export function resolveFrameRate(fps: number): ScreenShareFrameRate {
  if (fps === 15 || fps === 24 || fps === 60) return fps;
  return 30;
}

/**
 * Build LiveKit capture + publish options for a given resolution / framerate.
 * This is the single source of truth used by both initial start and live updates.
 */
export function buildScreenShareOptions(
  resolution: ScreenShareResolution,
  frameRate: ScreenShareFrameRate,
  includeAudio: boolean,
) {
  const preset = SCREEN_SHARE_PRESETS[resolution];
  const dimensions = SCREEN_SHARE_DIMENSIONS[resolution];

  // high frame rates are usually games/video, low ones code and documents
  const motion = frameRate >= 60;

  const captureOptions = {
    audio: includeAudio
      ? ({ echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 2, restrictOwnAudio: true } as any)
      : false,
    selfBrowserSurface: "include" as const,
    systemAudio: "include" as const,
    contentHint: motion ? ("motion" as const) : ("detail" as const),
    resolution: {
      ...dimensions,
      frameRate,
    },
  };

  const bitrate = Math.round(
    SCREEN_SHARE_BITRATES[resolution] * (frameRate >= 60 ? 1.6 : frameRate <= 15 ? 0.6 : 1),
  );

  const publishOptions = {
    screenShareEncoding: {
      ...preset.encoding,
      maxBitrate: Math.max(preset.encoding.maxBitrate ?? 0, bitrate),
      maxFramerate: frameRate,
    },
    // hardware H.264 when there is one, so 60 fps stays smooth (see pickVideoCodec)
    ...pickVideoCodec(motion),
    degradationPreference: motion ? ("maintain-framerate" as const) : ("maintain-resolution" as const),
    // shared tab/system audio: full-band stereo, no silence cutting
    audioPreset: AudioPresets.musicHighQualityStereo,
    dtx: false,
    red: true,
  };

  return { captureOptions, publishOptions };
}

// ---------------------------------------------------------------------------
// Voice class
// ---------------------------------------------------------------------------

class Voice {
  #settings: VoiceSettings;

  /** Called when a moderator removes us from the voice channel */
  onRemoved?: (channel: Channel) => void;

  /** End-to-end encryption for the current call (undefined if unsupported) */
  encryption: Accessor<CallEncryption | undefined>;
  #setEncryption: Setter<CallEncryption | undefined>;
  #encryption?: CallEncryption;
  #readyForParticipantSounds = false;

  channel: Accessor<Channel | undefined>;
  #setChannel: Setter<Channel | undefined>;

  room: Accessor<Room | undefined>;
  #setRoom: Setter<Room | undefined>;

  state: Accessor<State>;
  #setState: Setter<State>;

  deafen: Accessor<boolean>;
  #setDeafen: Setter<boolean>;

  microphone: Accessor<boolean>;
  #setMicrophone: Setter<boolean>;

  /** Muted before joining: the mic stays off when the next call starts */
  selfMuted: Accessor<boolean>;
  #setSelfMuted: Setter<boolean>;

  video: Accessor<boolean>;
  #setVideo: Setter<boolean>;

  screenshare: Accessor<boolean>;
  #setScreenshare: Setter<boolean>;

  /** Currently active screenshare resolution tier */
  screenshareResolution: Accessor<ScreenShareResolution>;
  #setScreenshareResolution: Setter<ScreenShareResolution>;

  /** Currently active screenshare framerate */
  screenshareFrameRate: Accessor<ScreenShareFrameRate>;
  #setScreenshareFrameRate: Setter<ScreenShareFrameRate>;

  screenshareAudio: Accessor<boolean>;
  #setScreenshareAudio: Setter<boolean>;

  /** Whether the local preview is paused to save resources */
  previewPaused: Accessor<boolean>;
  #setPreviewPaused: Setter<boolean>;

  /** Quality preset for screen shares */
  screenPreset: Accessor<ScreenSharePreset>;
  #setScreenPreset: Setter<ScreenSharePreset>;

  /** Pause your own preview while Gangio isn't focused */
  autoPausePreview: Accessor<boolean>;
  performanceMode: Accessor<boolean>;
  #setPerformanceMode: Setter<boolean>;
  #setAutoPausePreview: Setter<boolean>;

  /** Show your own screen share as a tile in the call */
  showOwnShare: Accessor<boolean>;
  #setShowOwnShare: Setter<boolean>;

  /** What you picked, before Genesis limits: comes back when Genesis does */
  #wantScreen: { resolution: ScreenShareResolution; frameRate: ScreenShareFrameRate };

  /** You have Genesis: the higher call qualities are unlocked */
  genesis: Accessor<boolean>;
  setGenesis: Setter<boolean>;

  /** Camera quality you picked (capped to 720p without Genesis) */
  cameraQuality: Accessor<CameraQuality>;
  #setCameraQuality: Setter<CameraQuality>;

  constructor(voiceSettings: VoiceSettings) {
    this.#settings = voiceSettings;

    const [encryption, setEncryption] = createSignal<CallEncryption>();
    this.encryption = encryption;
    this.#setEncryption = setEncryption;

    const [channel, setChannel] = createSignal<Channel>();
    this.channel = channel;
    this.#setChannel = setChannel;

    const [room, setRoom] = createSignal<Room>();
    this.room = room;
    this.#setRoom = setRoom;

    const [state, setState] = createSignal<State>("READY");
    this.state = state;
    this.#setState = setState;

    const [deafen, setDeafen] = createSignal<boolean>(false);
    this.deafen = deafen;
    this.#setDeafen = setDeafen;

    const [microphone, setMicrophone] = createSignal(false);
    this.microphone = microphone;
    this.#setMicrophone = setMicrophone;

    const [selfMuted, setSelfMuted] = createSignal(false);
    this.selfMuted = selfMuted;
    this.#setSelfMuted = setSelfMuted;

    const [video, setVideo] = createSignal(false);
    this.video = video;
    this.#setVideo = setVideo;

    const [screenshare, setScreenshare] = createSignal(false);
    this.screenshare = screenshare;
    this.#setScreenshare = setScreenshare;

    // Screenshare quality state — defaults to 1080p @ 30fps, no audio
    const savedScreen = readScreen();
    this.#wantScreen = {
      resolution: savedScreen.resolution && savedScreen.resolution in SCREEN_SHARE_PRESETS ? savedScreen.resolution : "high",
      frameRate: resolveFrameRate(savedScreen.frameRate ?? 30),
    };
    const [screenshareResolution, setScreenshareResolution] =
      createSignal<ScreenShareResolution>(this.#wantScreen.resolution);
    this.screenshareResolution = screenshareResolution;
    this.#setScreenshareResolution = setScreenshareResolution;

    const [screenshareFrameRate, setScreenshareFrameRate] =
      createSignal<ScreenShareFrameRate>(this.#wantScreen.frameRate);
    this.screenshareFrameRate = screenshareFrameRate;
    this.#setScreenshareFrameRate = setScreenshareFrameRate;

    const [screenshareAudio, setScreenshareAudio] = createSignal(!!savedScreen.audio);
    this.screenshareAudio = screenshareAudio;
    this.#setScreenshareAudio = setScreenshareAudio;

    const [previewPaused, setPreviewPaused] = createSignal(false);
    this.previewPaused = previewPaused;
    this.#setPreviewPaused = setPreviewPaused;

    const [screenPreset, setScreenPreset] = createSignal<ScreenSharePreset>(savedScreen.preset ?? "custom");
    this.screenPreset = screenPreset;
    this.#setScreenPreset = setScreenPreset;

    const [autoPausePreview, setAutoPausePreview] = createSignal(savedScreen.autoPause ?? true);
    this.autoPausePreview = autoPausePreview;
    const [performanceMode, setPerformanceMode] = createSignal(savedScreen.performanceMode === true);
    this.performanceMode = performanceMode;
    this.#setPerformanceMode = setPerformanceMode;
    this.#setAutoPausePreview = setAutoPausePreview;

    const [showOwnShare, setShowOwnShare] = createSignal(savedScreen.showOwn ?? true);
    this.showOwnShare = showOwnShare;
    this.#setShowOwnShare = setShowOwnShare;

    const [genesis, setGenesis] = createSignal(false);
    this.genesis = genesis;
    this.setGenesis = setGenesis;

    const saved = (typeof localStorage !== "undefined" && localStorage.getItem(CAMERA_KEY)) as CameraQuality | null;
    const [cameraQuality, setCameraQuality] = createSignal<CameraQuality>(saved && saved in CAMERA ? saved : "720p");
    this.cameraQuality = cameraQuality;
    this.#setCameraQuality = setCameraQuality;
  }

  /** Is this quality out of reach here? Genesis unlocks all of them, a boosted server some */
  locked(quality: ScreenShareResolution | ScreenShareFrameRate | CameraQuality) {
    if (this.genesis()) return false;
    const paid = [...GENESIS_SCREEN_RESOLUTIONS, ...GENESIS_FRAME_RATES, ...GENESIS_CAMERA_QUALITIES] as unknown[];
    if (!paid.includes(quality)) return false;
    return serverBoostLevel(this.channel()?.serverId) < (BOOST_UNLOCKS[quality] ?? Infinity);
  }

  /** The screen share settings you're allowed here, lowered to the best one below a locked pick */
  allowedScreen(resolution: ScreenShareResolution, frameRate: ScreenShareFrameRate) {
    return {
      resolution: !this.locked(resolution)
        ? resolution
        : resolution === "4k" && !this.locked("ultra")
          ? ("ultra" as const)
          : ("high" as const),
      frameRate: this.locked(frameRate) ? (30 as const) : frameRate,
    };
  }

  /** The camera quality you're allowed here */
  allowedCamera(quality: CameraQuality): CameraQuality {
    if (!this.locked(quality)) return quality;
    return quality === "1080p60" && !this.locked("1080p") ? "1080p" : "720p";
  }

  #camera() {
    const c = CAMERA[this.allowedCamera(this.cameraQuality())];
    return {
      capture: { resolution: { width: c.width, height: c.height, frameRate: c.frameRate } },
      publish: { videoEncoding: { maxBitrate: c.maxBitrate, maxFramerate: c.frameRate, priority: "high" as const } },
    };
  }

  /** Pick a camera quality; restarts the camera if it's on */
  async setCameraQuality(quality: CameraQuality) {
    this.#setCameraQuality(quality);
    try {
      localStorage.setItem(CAMERA_KEY, quality);
    } catch {
      // private mode
    }
    const room = this.room();
    if (!room?.localParticipant.isCameraEnabled) return;
    const { capture, publish } = this.#camera();
    await room.localParticipant.setCameraEnabled(false);
    await room.localParticipant.setCameraEnabled(true, capture, publish);
  }

  #joinVersion = 0;
  #pendingJoin?: { id: string; promise: Promise<void> };

  connect(channel: Channel, auth?: { url: string; token: string }) {
    if (!auth && this.#pendingJoin?.id === channel.id) return this.#pendingJoin.promise;
    const version = ++this.#joinVersion;
    const promise = this.#join(channel, version, auth).catch(error => {
      // A newer selection or an explicit hang-up supersedes this attempt.
      if (version === this.#joinVersion) throw error;
    }).finally(() => {
      if (this.#pendingJoin?.promise === promise) this.#pendingJoin = undefined;
    });
    this.#pendingJoin = { id: channel.id, promise };
    return promise;
  }

  async #join(channel: Channel, version: number, auth?: { url: string; token: string }) {
    if (!auth) {
      const node = await pickVoiceNode();
      if (version !== this.#joinVersion) throw new Error("Call cancelled");
      auth = await channel.joinCall(node);
    }
    if (version !== this.#joinVersion) throw new Error("Call cancelled");
    this.#leaveRoom();

    const encryption = callEncryptionSupported() ? new CallEncryption() : undefined;
    this.#encryption?.destroy();
    this.#encryption = encryption;
    this.#setEncryption(encryption);

    const room = new Room({
      audioCaptureDefaults: {
        deviceId: this.#settings.preferredAudioInputDevice,
        ...micCapture(this.#settings),
      },
      audioOutput: {
        deviceId: this.#settings.preferredAudioOutputDevice,
      },
      videoCaptureDefaults: {
        resolution: VideoPresets.h720.resolution,
      },
      publishDefaults: {
        // voice: 64 kbps Opus (well above the 32 kbps default) and more in
        // boosted servers, with redundant
        // packets so a lost packet doesn't become a gap, and silence skipped
        audioPreset: { maxBitrate: VOICE_BITRATES[serverBoostLevel(channel.serverId)] ?? VOICE_BITRATES[0], priority: "high" },
        red: true,
        dtx: true,
        // camera: VP9 with layers so slow connections get a lower layer
        // instead of freezing, VP8 for devices without VP9
        ...pickVideoCodec(true),
        videoEncoding: { maxBitrate: 2_500_000, maxFramerate: 30, priority: "high" },
        videoSimulcastLayers: [VideoPresets.h180, VideoPresets.h360],
        screenShareEncoding: {
          maxBitrate: 4_500_000,
          maxFramerate: 30,
        },
        degradationPreference: "balanced",
      },
      dynacast: true,
      // Like micup: no adaptive stream. It stepped shares between layers on
      // every tile resize and paused video in background tabs, and each step
      // waits for a keyframe, so the picture blinked. Only sustained small
      // previews request a lower layer, without toggling subscriptions.
      adaptiveStream: false,
      e2ee: encryption ? { keyProvider: encryption.keyProvider, worker: new E2EEWorker() } : undefined,
    });

    if (encryption) {
      try {
        await encryption.attach(room);
      } catch (error) {
        encryption.destroy();
        throw error;
      }
      if (version !== this.#joinVersion) {
        encryption.destroy();
        throw new Error("Call cancelled");
      }
      room.on(RoomEvent.EncryptionError, (e) => console.warn("[e2ee]", e));
    }

    batch(() => {
      this.#setRoom(room);
      this.#setChannel(channel);
      this.#setState("CONNECTING");

      this.#setMicrophone(false);
      this.#setDeafen(false);
      this.#setVideo(false);
      this.#setScreenshare(false);
      this.#setPreviewPaused(false);
    });

    room.addListener("connected", () => {
      this.#setState("CONNECTED");

      if (encryption) {
        void room
          .setE2EEEnabled(true)
          .then(() => encryption.start())
          .catch((e) => console.error("[e2ee] could not start", e));
      }

      this.#readyForParticipantSounds = false;
      setTimeout(() => {
        this.#readyForParticipantSounds = true;
      }, 1500);

      void playSound("user_join_voice");

      if (this.speakingPermission && !this.selfMuted())
        room.localParticipant.setMicrophoneEnabled(true).then((track) => {
          this.#setMicrophone(typeof track !== "undefined");
          this.applyMicProcessing();
        });
    });

    room.addListener("disconnected", (reason?: DisconnectReason) => {
      if (this.room() !== room) return;
      // Issuing a token for the next room can evict this session first.
      // Clean up just the old room without cancelling the pending join.
      if (this.#pendingJoin && this.#pendingJoin.id !== channel.id) {
        this.#leaveRoom();
        return;
      }
      // kicked from the channel by someone with Move Members: leave properly
      if (reason === DisconnectReason.PARTICIPANT_REMOVED) {
        void playSound("user_leave_voice");
        this.disconnect();
        this.onRemoved?.(channel);
        return;
      }

      this.#setState("DISCONNECTED");
      void playSound("user_leave_voice");
    });

    room.addListener("participantConnected", () => {
      if (this.#readyForParticipantSounds) void playSound("user_join_voice");
    });

    room.addListener("participantDisconnected", () => {
      if (this.#readyForParticipantSounds) void playSound("user_leave_voice");
    });

    try {
      await room.connect(auth.url, auth.token, { autoSubscribe: false });
      if (version !== this.#joinVersion) throw new Error("Call cancelled");
    } catch (error) {
      if (this.room() === room) this.#leaveRoom();
      throw error;
    }
  }

  switchingFrom(id: string) {
    return this.channel()?.id === id && !!this.#pendingJoin && this.#pendingJoin.id !== id;
  }

  disconnect() {
    this.#joinVersion++;
    this.#pendingJoin = undefined;
    this.#leaveRoom();
  }

  #leaveRoom() {
    const room = this.room();
    if (!room) return;

    room.removeAllListeners();
    room.disconnect();
    this.#encryption?.destroy();
    this.#encryption = undefined;
    this.#setEncryption(undefined);

    batch(() => {
      this.#setState("READY");
      this.#setRoom(undefined);
      this.#setChannel(undefined);
      this.#setPreviewPaused(false);
    });

    this.#readyForParticipantSounds = false;
  }

  /** Set by the provider: tells the server so others see the deafened icon */
  onDeafen?: (channel: Channel, deafened: boolean) => void;

  async toggleDeafen() {
    const next = !this.deafen();
    this.#setDeafen(next);
    void playSound(next ? "user_deafen" : "user_undeafen");

    // let everyone else in the call see the deafened icon
    const channel = this.channel();
    if (channel && this.state() === "CONNECTED") this.onDeafen?.(channel, next);
  }

  #micProcessor?: MicProcessor;
  #micQueue: Promise<unknown> = Promise.resolve();

  /**
   * Put the mic chain (input volume, leveler, sensitivity, enhanced noise
   * suppression) on the microphone, or take it off when nothing needs it.
   * Called when the mic starts and whenever one of those settings changes.
   */
  applyMicProcessing() {
    this.#micQueue = this.#micQueue
      .then(async () => {
        const room = this.room();
        const track = room?.localParticipant.getTrackPublication(Track.Source.Microphone)?.audioTrack;
        if (!room || !track) return;
        const s = this.#settings;

        // the browser's own processing is fixed when the mic opens: reopen it to change
        const capture = async (next: AudioCaptureOptions) => {
          const defaults = (room.options.audioCaptureDefaults ??= {});
          if (
            defaults.echoCancellation === next.echoCancellation &&
            defaults.noiseSuppression === next.noiseSuppression &&
            defaults.autoGainControl === next.autoGainControl
          )
            return;
          // reopening while muted could let a moment of sound out: unmuting applies it
          if (track.isMuted) return;
          await track.restartTrack({ deviceId: defaults.deviceId, ...next });
          Object.assign(defaults, next);
        };
        const enhanced = s.noiseSupression === "enhanced";
        const want = enhanced || s.inputVolume !== 1 || s.gateEnabled || s.levelerEnabled;
        const current = track.getProcessor();
        const keep = !!current && current === this.#micProcessor && this.#micProcessor.enhanced === enhanced;
        // when no filter of ours could start, the browser's stands in for it
        await capture(micCapture(s, s.noiseSupression === "browser" || (enhanced && keep && !this.#micProcessor!.filtering)));
        if (!want) {
          if (current) await track.stopProcessor();
          this.#micProcessor = undefined;
          return;
        }
        if (keep) return;
        const proc = new MicProcessor(
          () => micSettings(s),
          enhanced,
          undefined,
          () => this.applyMicProcessing(),
        );
        this.#micProcessor = proc;
        try {
          await track.setProcessor(proc);
        } finally {
          if (enhanced && !proc.filtering) await capture(micCapture(s, true));
        }
      })
      .catch((e) => console.warn("[mic] processing", e));
  }

  async toggleMute() {
    const room = this.room();
    if (!room) {
      // not in a call: remember it for the next one
      this.#setSelfMuted(!this.selfMuted());
      void playSound("user_mute_unmute");
      return;
    }
    await room.localParticipant.setMicrophoneEnabled(
      !room.localParticipant.isMicrophoneEnabled,
    );
    // the first unmute of a call creates the mic track
    this.applyMicProcessing();

    this.#setMicrophone(room.localParticipant.isMicrophoneEnabled);
    this.#setSelfMuted(!room.localParticipant.isMicrophoneEnabled);
    void playSound("user_mute_unmute");
  }

  async toggleCamera() {
    const room = this.room();
    if (!room) throw "invalid state";
    const { capture, publish } = this.#camera();
    await room.localParticipant.setCameraEnabled(
      !room.localParticipant.isCameraEnabled,
      capture,
      publish,
    );

    this.#setVideo(room.localParticipant.isCameraEnabled);
  }

  async togglePreviewPause() {
    this.#setPreviewPaused(!this.previewPaused());
  }

  togglePerformanceMode() {
    const performanceMode = !this.performanceMode();
    this.#setPerformanceMode(performanceMode);
    this.#saveScreen({ performanceMode });
  }

  #saveScreen(patch: SavedScreen) {
    try {
      localStorage.setItem(SCREEN_KEY, JSON.stringify({ ...readScreen(), ...patch }));
    } catch {
      /* private mode */
    }
  }

  /** Pick a preset: Gaming or Screen share set resolution and frame rate, Custom keeps yours */
  setScreenPreset(preset: ScreenSharePreset) {
    this.#setScreenPreset(preset);
    this.#saveScreen({ preset });
    if (preset !== "custom") {
      const v = SCREEN_SHARE_PRESET_VALUES[preset];
      this.updateScreenShareSettings(v.resolution, v.frameRate, this.screenshareAudio());
    }
  }

  /** Pick a resolution or frame rate yourself: switches the preset to Custom */
  setScreenQuality(resolution: ScreenShareResolution, frameRate: ScreenShareFrameRate) {
    this.#setScreenPreset("custom");
    this.#saveScreen({ preset: "custom" });
    return this.updateScreenShareSettings(resolution, frameRate, this.screenshareAudio());
  }

  /** Include system sound or not, keeping your quality pick */
  setScreenAudio(on: boolean) {
    return this.updateScreenShareSettings(this.#wantScreen.resolution, this.#wantScreen.frameRate, on);
  }

  setShowOwnShare(on: boolean) {
    this.#setShowOwnShare(on);
    this.#saveScreen({ showOwn: on });
  }

  setAutoPausePreview(on: boolean) {
    this.#setAutoPausePreview(on);
    this.#saveScreen({ autoPause: on });
  }

  /**
   * Start or stop screensharing using the currently stored quality settings.
   * Pass explicit overrides (e.g. from a settings modal) to start with
   * non-default quality without needing a separate updateScreenShareSettings call.
   */
  async toggleScreenshare(opts?: {
    resolution?: ScreenShareResolution;
    frameRate?: ScreenShareFrameRate;
    includeAudio?: boolean;
  }) {
    const room = this.room();
    if (!room || this.state() !== "CONNECTED") return;

    const isEnabled = room.localParticipant.isScreenShareEnabled;

    if (isEnabled) {
      try {
        await room.localParticipant.setScreenShareEnabled(false);
      } catch (e) {
        console.error("Failed to stop screenshare", e);
      }
      this.#setScreenshare(false);
      return;
    }

    // Merge caller overrides into stored state
    const { resolution, frameRate } = this.allowedScreen(
      opts?.resolution ?? this.#wantScreen.resolution,
      opts?.frameRate ?? this.#wantScreen.frameRate,
    );
    const includeAudio = opts?.includeAudio ?? this.screenshareAudio();

    const { captureOptions, publishOptions } = buildScreenShareOptions(
      resolution,
      frameRate,
      includeAudio,
    );

    try {
      await room.localParticipant.setScreenShareEnabled(
        true,
        captureOptions,
        publishOptions,
      );

      // Persist the settings that were actually used
      batch(() => {
        this.#setScreenshareResolution(resolution);
        this.#setScreenshareFrameRate(frameRate);
        this.#setScreenshareAudio(includeAudio);
        this.#setScreenshare(true);
      });
    } catch (e) {
      console.error("Failed to start screenshare", e);
      this.#setScreenshare(false);
    }
  }

  /**
   * Update screenshare quality while a share is already active.
   * Restarts the screen share track with new capture + publish options.
   * No-op if not currently sharing.
   */
  async updateScreenShareSettings(
    wantResolution: ScreenShareResolution,
    wantFrameRate: ScreenShareFrameRate,
    includeAudio: boolean,
  ) {
    this.#wantScreen = { resolution: wantResolution, frameRate: wantFrameRate };
    const { resolution, frameRate } = this.allowedScreen(wantResolution, wantFrameRate);
    this.#saveScreen({ resolution: wantResolution, frameRate: wantFrameRate, audio: includeAudio });
    const room = this.room();
    if (!room || !room.localParticipant.isScreenShareEnabled) {
       // Just update the settings for next time
       batch(() => {
          this.#setScreenshareResolution(resolution);
          this.#setScreenshareFrameRate(frameRate);
          this.#setScreenshareAudio(includeAudio);
       });
       return;
    }

    const { captureOptions, publishOptions } = buildScreenShareOptions(
      resolution,
      frameRate,
      includeAudio,
    );

    try {
      // Stop then restart with new options — LiveKit has no "update" API for screenshare
      await room.localParticipant.setScreenShareEnabled(false);
      await room.localParticipant.setScreenShareEnabled(
        true,
        captureOptions,
        publishOptions,
      );

      batch(() => {
        this.#setScreenshareResolution(resolution);
        this.#setScreenshareFrameRate(frameRate);
        this.#setScreenshareAudio(includeAudio);
        this.#setScreenshare(true);
      });
    } catch (e) {
      console.error("Failed to update screenshare settings", e);
      // If restart failed, mark as stopped
      this.#setScreenshare(room.localParticipant.isScreenShareEnabled);
    }
  }

  getConnectedUser(userId: string) {
    return this.room()?.getParticipantByIdentity(userId);
  }

  get listenPermission() {
    return !!this.channel()?.havePermission("Listen");
  }

  get speakingPermission() {
    return !!this.channel()?.havePermission("Speak");
  }

  get active() {
    return !!this.channel();
  }
}

const voiceContext = createContext<Voice>(null as unknown as Voice);

/**
 * Mount global voice context and room audio manager
 */
export function VoiceContext(props: { children: JSX.Element }) {
  const state = useState();
  const voice = new Voice(state.voice);
  const modals = useModals();
  const client = useClient();
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useLingui();

  voice.onDeafen = (channel, deafened) => {
    void client()
      ?.api.put(`/channels/${channel.id}/voice/deafen` as never, { deafened } as never)
      .catch(() => void 0);
  };

  voice.onRemoved = (channel) => {
    const name = channel.name ?? "";
    showVoiceNotice("call_end", t`You were disconnected from ${name}`);
  };

  // Someone with Move Members moved us: reconnect to the new channel with the token we were given
  createEffect(() => {
    const c = client();
    if (!c) return;
    const onMove = async (move: { from: string; to: string; node: string; token: string }) => {
      if (voice.channel()?.id !== move.from || voice.switchingFrom(move.from)) return;
      const target = c.channels.get(move.to);
      const url = await nodeUrl(move.node);
      if (!target || !url || voice.channel()?.id !== move.from || voice.switchingFrom(move.from)) return;

      // looking at the old channel's call? follow the move
      const viewingOld = location.pathname.includes(move.from);
      await voice.connect(target, { url, token: move.token });
      if (viewingOld) navigate(target.path);

      const name = target.name ?? "";
      showVoiceNotice("move_down", t`You were moved to ${name}`);
    };
    c.on("voiceMove", onMove);
    onCleanup(() => c.removeListener("voiceMove", onMove));
  });

  /**
   * AFK: in a server with an AFK channel, someone who hasn't talked (or had
   * their camera or screen share on) for the server's idle time is moved to
   * it, through the normal join so everyone sees the move. In the AFK channel
   * itself the mic stays off.
   */
  createEffect(
    on(
      () => [voice.room(), voice.channel()] as const,
      ([room, channel]) => {
        const server = channel?.server;
        if (!room || !channel || !server) return;

        let last = Date.now();
        let settings: { channel: string | null; minutes: number } | undefined;
        let moving = false;
        const inAfk = () => settings?.channel === channel.id;

        const muteForAfk = () => {
          if (inAfk() && room.localParticipant.isMicrophoneEnabled) {
            void voice.toggleMute();
            showVoiceNotice("bedtime", t`This is the AFK channel, so your mic stays off here`);
          }
        };
        const onSpeakers = (speakers: { isLocal: boolean }[]) => {
          if (speakers.some((p) => p.isLocal)) last = Date.now();
        };
        const onLocalMic = (pub: { source?: Track.Source }, participant?: { isLocal: boolean }) => {
          if (participant && !participant.isLocal) return;
          if (pub.source === Track.Source.Microphone) muteForAfk();
        };
        room.on(RoomEvent.ActiveSpeakersChanged, onSpeakers);
        room.on(RoomEvent.LocalTrackPublished, onLocalMic as never);
        room.on(RoomEvent.TrackUnmuted, onLocalMic as never);

        void afkSettings(state.auth.getSession()?.token, server.id).then((s) => {
          settings = s;
          muteForAfk();
        });

        const timer = setInterval(async () => {
          if (moving || !settings?.channel || inAfk() || voice.state() !== "CONNECTED") return;
          const me = room.localParticipant;
          if (me.isCameraEnabled || me.isScreenShareEnabled) last = Date.now();
          if (Date.now() - last < settings.minutes * 60_000) return;

          const target = client()?.channels.get(settings.channel);
          if (!target) return;
          moving = true;
          const viewing = location.pathname.includes(channel.id);
          try {
            await voice.connect(target);
            if (viewing) navigate(target.path);
            const name = target.name ?? "";
            showVoiceNotice("bedtime", t`You were quiet for a while, so you were moved to ${name}`);
          } catch (e) {
            console.warn("[afk] could not move", e);
            moving = false;
          }
        }, 15_000);

        onCleanup(() => {
          clearInterval(timer);
          room.off(RoomEvent.ActiveSpeakersChanged, onSpeakers);
          room.off(RoomEvent.LocalTrackPublished, onLocalMic as never);
          room.off(RoomEvent.TrackUnmuted, onLocalMic as never);
        });
      },
    ),
  );

  // While sharing, upload a small preview frame for the voice list hover card
  let firstThumb: ReturnType<typeof setTimeout>;
  let thumbTimer: ReturnType<typeof setInterval> | undefined;
  createEffect(() => {
    const room = voice.room();
    if (room && voice.screenshare()) {
      window.dispatchEvent(new Event("gangio:sharing"));
      onCleanup(() => window.dispatchEvent(new Event("gangio:share-ended")));
      onCleanup(monitorShare(room));
      onCleanup(trackStream(room, room.localParticipant.identity, state.auth.getSession()?.token));
    }
  });
  let questTimer: ReturnType<typeof setInterval> | undefined;
  let sentThumb = false;
  createEffect(
    on(voice.screenshare, (sharing) => {
      const token = state.auth.getSession()?.token;
      clearTimeout(firstThumb);
      clearInterval(thumbTimer);
      clearInterval(questTimer);
      thumbTimer = undefined;
      questTimer = undefined;
      if (sharing) {
        // weekly "stream for 15 minutes" quest
        questTimer = setInterval(() => pingStreaming(state.auth.getSession()?.token), 60_000);
        let busy = false;
        let lastPreview = 0;
        let cancelled = false;
        onCleanup(() => { cancelled = true; });
        const upload = async () => {
          if (busy || cancelled || (voice.performanceMode() && (streamUnderLoad() || Date.now() - lastPreview < 35_000))) return;
          const track = voice
            .room()
            ?.localParticipant.getTrackPublication(Track.Source.ScreenShare)
            ?.track?.mediaStreamTrack;
          if (!track) return;
          busy = true;
          const image = await snapshotTrack(track, voice.performanceMode() ? 256 : 384).catch(() => null);
          busy = false;
          if (image && !cancelled && voice.screenshare() && voice.room()?.localParticipant.getTrackPublication(Track.Source.ScreenShare)?.track?.mediaStreamTrack === track) {
            lastPreview = Date.now();
            sentThumb = true;
            setStreamThumb(token, image);
          }
        };
        firstThumb = setTimeout(upload, 1500);
        thumbTimer = setInterval(upload, 20_000);
      } else if (sentThumb) {
        sentThumb = false;
        setStreamThumb(token, null);
      }
    }),
  );
  onCleanup(() => {
    clearInterval(thumbTimer);
    clearTimeout(firstThumb);
    clearInterval(questTimer);
  });

  // While sharing, tell others what's on screen ("Watching YouTube")
  let publishedActivity = false;
  createEffect(
    on(voice.screenshare, (sharing) => {
      const token = state.auth.getSession()?.token;
      if (sharing) {
        const label = voice
          .room()
          ?.localParticipant.getTrackPublication(Track.Source.ScreenShare)
          ?.track?.mediaStreamTrack?.label;
        const activity = activityFromTitle(lastShareTitle ?? label);
        if (activity || publishedActivity) {
          setMyActivity(token, activity);
          publishedActivity = !!activity;
        }
      } else {
        lastShareTitle = undefined;
        if (publishedActivity) {
          setMyActivity(token, null);
          publishedActivity = false;
        }
      }
    }),
  );

  createEffect(() => {
    if ((window as any).native?.getDesktopSources) {
      // Monkey-patch to use our own Electron Screenshare picker since Chromium's is missing
      if (!navigator.mediaDevices.getDisplayMedia.toString().includes("desktop_screenshare")) {
        const nativeGetDisplayMedia = navigator.mediaDevices.getDisplayMedia?.bind(navigator.mediaDevices);
        navigator.mediaDevices.getDisplayMedia = async () => {
          return new Promise((resolve, reject) => {
            modals.openModal({
              type: "desktop_screenshare",
              callback: async (sourceId?: string, name?: string) => {
                lastShareTitle = name;
                if (!sourceId) {
                  return reject(new DOMException("Canceled by user", "NotAllowedError"));
                }

                const isScreen = sourceId.startsWith("screen");
                const wantsAudio = voice.screenshareAudio();

                // Use the current quality settings from voice state
                const dims = SCREEN_SHARE_DIMENSIONS[voice.screenshareResolution()];
                const fps = voice.screenshareFrameRate();

                // Prefer getDisplayMedia + restrictOwnAudio so Gangio's own voice audio is excluded from system loopback
                // (works for both window and screen sources via Electron's setDisplayMediaRequestHandler)
                const prepare = (window as any).native?.prepareDisplayMedia;
                if (prepare && nativeGetDisplayMedia) {
                  try {
                    await prepare(sourceId, wantsAudio);
                    const stream = await nativeGetDisplayMedia({
                      video: {
                        width: { max: dims.width },
                        height: { max: dims.height },
                        frameRate: { max: fps },
                      },
                      audio: wantsAudio
                        ? ({ restrictOwnAudio: true, suppressLocalAudioPlayback: true } as any)
                        : false,
                    });
                    if (stream && stream.getTracks().length > 0) {
                      return resolve(stream);
                    }
                  } catch (displayErr) {
                    console.warn("getDisplayMedia with restrictOwnAudio failed, falling back", displayErr);
                  }
                }

                try {
                  const stream = await navigator.mediaDevices.getUserMedia({
                    audio: isScreen && wantsAudio ? {
                      mandatory: {
                        chromeMediaSource: "desktop",
                        chromeMediaSourceId: sourceId,
                      }
                    } : false as any,
                    video: {
                      mandatory: {
                        chromeMediaSource: "desktop",
                        chromeMediaSourceId: sourceId,
                        maxWidth: dims.width,
                        maxHeight: dims.height,
                        maxFrameRate: fps,
                      }
                    }
                  } as any);

                  if (!stream || stream.getTracks().length === 0) {
                    throw new Error("Captured stream is empty");
                  }

                  resolve(stream);
                } catch (err) {
                  console.error("Primary capture failed, trying fallback", err);
                  try {
                    const stream = await navigator.mediaDevices.getUserMedia({
                      audio: false,
                      video: {
                        mandatory: {
                          chromeMediaSource: "desktop",
                          chromeMediaSourceId: sourceId,
                          maxWidth: dims.width,
                          maxHeight: dims.height,
                          maxFrameRate: fps,
                        }
                      }
                    } as any);
                    resolve(stream);
                  } catch (finalErr) {
                    console.error("Screenshare capture failed completely", finalErr);
                    reject(finalErr);
                  }
                }
              }
            });
          });
        };
      }
    }
  });

  return (
    <voiceContext.Provider value={voice}>
      <RoomContext.Provider value={voice.room}>
        <VoiceCallCardContext>{props.children}</VoiceCallCardContext>
        <InRoom>
          <RoomAudioManager />
        </InRoom>
        <VoiceNoticeHost />
      </RoomContext.Provider>
    </voiceContext.Provider>
  );
}

export const useVoice = () => useContext(voiceContext);
