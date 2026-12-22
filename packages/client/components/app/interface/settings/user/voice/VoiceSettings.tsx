import { Show, createSignal, onCleanup } from "solid-js";
import { useMediaDeviceSelect } from "solid-livekit-components";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { useGenesisTier } from "@revolt/app/interface/GenesisIcon";
import { useClient } from "@revolt/client";
import { useModals } from "@revolt/modal";
import { useNavigate } from "@revolt/routing";
import { GENESIS_FRAME_RATES, GENESIS_SCREEN_RESOLUTIONS, useVoice } from "@revolt/rtc";
import type { ScreenShareFrameRate, ScreenSharePreset, ScreenShareResolution } from "@revolt/rtc";
import { useState } from "@revolt/state";
import { Column } from "@revolt/ui";

import { Dropdown } from "../../_layout/Dropdown";
import { Range } from "../../_layout/Range";
import { Choice, RowButton, SettingsCard, SettingsRow, Toggle } from "../../_layout/Rows";
import { SettingsSection } from "../../_layout/Section";
import { NoiseGate, dbToMeter, rmsDb } from "@revolt/rtc/micProcessor";

/**
 * Voice: devices, volume and processing; every change applies straight away
 */
export function VoiceSettings() {
  const { t } = useLingui();
  const state = useState();

  const mic = useMediaDeviceSelect({ kind: "audioinput" });
  const speaker = useMediaDeviceSelect({ kind: "audiooutput" });

  const micId = () =>
    (mic.activeDeviceId() === "default" ? state.voice.preferredAudioInputDevice : undefined) ??
    mic.activeDeviceId();
  const speakerId = () =>
    (speaker.activeDeviceId() === "default" ? state.voice.preferredAudioOutputDevice : undefined) ??
    speaker.activeDeviceId();

  const options = (list: MediaDeviceInfo[], fallback: string) =>
    list.length
      ? list.map((d) => ({ value: d.deviceId, label: d.label || fallback }))
      : [{ value: "default", label: fallback }];

  const percent = (v: number) => `${Math.round(v * 100)}%`;

  return (
    <Column gap="lg">
      <SettingsSection id="io" title={<Trans>Input & output</Trans>}>
        <SettingsCard>
          <SettingsRow
            icon="mic"
            title={<Trans>Microphone</Trans>}
            below={
              <Dropdown
                value={micId() ?? "default"}
                options={options(mic.devices(), t`Default microphone`)}
                onChange={(id) => {
                  state.voice.preferredAudioInputDevice = id;
                  mic.setActiveMediaDevice(id);
                }}
                width="100%"
              />
            }
          />
          <SettingsRow
            icon="headphones"
            title={<Trans>Speaker</Trans>}
            below={
              <Dropdown
                value={speakerId() ?? "default"}
                options={options(speaker.devices(), t`Default speaker`)}
                onChange={(id) => {
                  state.voice.preferredAudioOutputDevice = id;
                  speaker.setActiveMediaDevice(id);
                }}
                width="100%"
              />
            }
          />
        </SettingsCard>
      </SettingsSection>

      <SettingsSection id="volume" title={<Trans>Volume</Trans>}>
        <SettingsCard>
          <SettingsRow
            icon="mic"
            title={<Trans>Input volume</Trans>}
            below={
              <Range
                min={0}
                max={3}
                step={0.05}
                value={state.voice.inputVolume}
                reset={1}
                format={percent}
                onInput={(v) => (state.voice.inputVolume = v)}
              />
            }
          />
          <SettingsRow
            icon="volume_up"
            title={<Trans>Output volume</Trans>}
            below={
              <Range
                min={0}
                max={3}
                step={0.05}
                value={state.voice.outputVolume}
                reset={1}
                format={percent}
                onInput={(v) => (state.voice.outputVolume = v)}
              />
            }
          />
        </SettingsCard>
      </SettingsSection>

      <SettingsSection
        id="processing"
        title={<Trans>Voice processing</Trans>}
        description={<Trans>Cleans up your mic before anyone hears it.</Trans>}
      >
        <SettingsCard>
          <SettingsRow
            icon="graphic_eq"
            title={<Trans>Noise suppression</Trans>}
            below={
              <Choice<"disabled" | "browser" | "enhanced">
                value={state.voice.noiseSupression}
                onChange={(v) => (state.voice.noiseSupression = v)}
                options={[
                  { value: "disabled", label: t`Off`, icon: "block" },
                  { value: "browser", label: t`Standard`, icon: "tune", hint: t`Built into your browser` },
                  { value: "enhanced", label: t`Enhanced`, icon: "auto_awesome", hint: t`RNNoise, best for loud rooms` },
                ]}
              />
            }
          />
          <SettingsRow
            icon="graphic_eq"
            title={<Trans>Automatic microphone gain</Trans>}
            description={<Trans>Balances your microphone volume automatically.</Trans>}
            control={
              <Toggle
                checked={state.voice.autoGainControl}
                onChange={(v) => (state.voice.autoGainControl = v)}
              />
            }
          />
          <SettingsRow
            icon="spatial_audio_off"
            title={<Trans>Echo cancellation</Trans>}
            description={<Trans>Stops others hearing themselves through your speakers.</Trans>}
            control={
              <Toggle
                checked={state.voice.echoCancellation}
                onChange={(v) => (state.voice.echoCancellation = v)}
              />
            }
          />
        </SettingsCard>
      </SettingsSection>

      <SettingsSection
        id="sensitivity"
        title={<Trans>Input sensitivity</Trans>}
        description={<Trans>Your mic stays quiet until you speak, so keyboards, fans and breathing don't get through.</Trans>}
      >
        <SettingsCard>
          <SettingsRow
            icon="mic_double"
            title={<Trans>Only send sound above a level</Trans>}
            description={<Trans>Use the mic test below to see where your voice sits.</Trans>}
            control={<Toggle checked={state.voice.gateEnabled} onChange={(v) => (state.voice.gateEnabled = v)} />}
          />
          <Show when={state.voice.gateEnabled}>
            <SettingsRow
              icon="auto_fix_high"
              title={<Trans>Automatically find the level</Trans>}
              description={<Trans>Follows the noise in your room.</Trans>}
              control={<Toggle checked={state.voice.sensitivityAuto} onChange={(v) => (state.voice.sensitivityAuto = v)} />}
            />
            <Show when={!state.voice.sensitivityAuto}>
              <SettingsRow
                icon="tune"
                title={<Trans>Sensitivity</Trans>}
                description={<Trans>Further right lets less through. Your voice should light the bar past the marker.</Trans>}
                below={
                  <Range
                    min={-90}
                    max={-10}
                    step={1}
                    value={state.voice.sensitivity}
                    reset={-55}
                    format={(v) => `${Math.round(v)} dB`}
                    onInput={(v) => (state.voice.sensitivity = v)}
                  />
                }
              />
            </Show>
          </Show>
          <MicTest deviceId={micId()} />
        </SettingsCard>
      </SettingsSection>

      <SettingsSection
        id="leveling"
        title={<Trans>Volume leveling</Trans>}
        description={<Trans>Evens out how loud you are, so quiet moments aren't lost and shouting doesn't blast people.</Trans>}
      >
        <SettingsCard>
          <SettingsRow
            icon="equalizer"
            title={<Trans>Level my voice automatically</Trans>}
            control={<Toggle checked={state.voice.levelerEnabled} onChange={(v) => (state.voice.levelerEnabled = v)} />}
          />
          <Show when={state.voice.levelerEnabled}>
            <SettingsRow
              icon="adjust"
              title={<Trans>Target loudness</Trans>}
              below={
                <Range
                  min={-40}
                  max={-10}
                  step={1}
                  value={state.voice.levelerTarget}
                  reset={-20}
                  format={(v) => `${Math.round(v)} dB`}
                  onInput={(v) => (state.voice.levelerTarget = v)}
                />
              }
            />
            <SettingsRow
              icon="trending_up"
              title={<Trans>Most it may boost</Trans>}
              description={<Trans>A higher boost also lifts background noise a little.</Trans>}
              below={
                <Range
                  min={0}
                  max={30}
                  step={1}
                  value={state.voice.levelerMaxBoost}
                  reset={12}
                  format={(v) => `+${Math.round(v)} dB`}
                  onInput={(v) => (state.voice.levelerMaxBoost = v)}
                />
              }
            />
          </Show>
        </SettingsCard>
      </SettingsSection>

      <SettingsSection
        id="ptt"
        title={<Trans>Push to talk</Trans>}
        description={<Trans>Set the key under Keybinds. The mic can stay open a moment after you let go, so word endings aren't cut.</Trans>}
      >
        <SettingsCard>
          <SettingsRow
            icon="timer"
            title={<Trans>Release delay</Trans>}
            below={
              <Range
                min={0}
                max={1000}
                step={10}
                value={state.voice.pttReleaseDelay}
                reset={150}
                format={(v) => `${Math.round(v)} ms`}
                onInput={(v) => (state.voice.pttReleaseDelay = v)}
              />
            }
          />
        </SettingsCard>
      </SettingsSection>

      <ScreenShareSettings />
    </Column>
  );
}

/**
 * Screen share quality, kept between calls: a preset, or your own resolution and frame rate
 */
function ScreenShareSettings() {
  const { t } = useLingui();
  const voice = useVoice();
  const navigate = useNavigate();
  const { closeAll } = useModals();
  const client = useClient();
  const tierOf = useGenesisTier();
  const hasGenesis = () => voice.genesis() || tierOf(client().user?.id) > 0;

  const resolutions: { value: ScreenShareResolution; label: string }[] = [
    { value: "4k", label: "4K (2160p)" },
    { value: "ultra", label: "1440p" },
    { value: "high", label: "1080p" },
    { value: "medium", label: "720p" },
    { value: "low", label: "360p" },
  ];
  const rates: ScreenShareFrameRate[] = [60, 30, 24, 15];
  const locked = (r?: ScreenShareResolution, f?: ScreenShareFrameRate) =>
    !hasGenesis() && ((!!r && GENESIS_SCREEN_RESOLUTIONS.includes(r)) || (!!f && GENESIS_FRAME_RATES.includes(f)));
  const genesis = () => {
    closeAll();
    navigate("/genesis");
  };

  return (
    <SettingsSection
      id="screenshare"
      title={<Trans>Screen share</Trans>}
      description={<Trans>Used every time you share. You can also change it from the arrow next to the share button.</Trans>}
    >
      <SettingsCard>
        <SettingsRow
          icon="tune"
          title={<Trans>Preset</Trans>}
          below={
            <Choice<ScreenSharePreset>
              value={voice.screenPreset()}
              onChange={(v) => voice.setScreenPreset(v)}
              options={[
                { value: "gaming", label: t`Gaming`, icon: "sports_esports", hint: t`Smooth motion, 60 FPS` },
                { value: "screen", label: t`Screen share`, icon: "text_fields", hint: t`Sharp text, 1440p` },
                { value: "custom", label: t`Custom`, icon: "edit", hint: t`Pick below` },
              ]}
            />
          }
        />
        <SettingsRow
          icon="high_quality"
          title={<Trans>Resolution</Trans>}
          description={
            <Show when={voice.screenPreset() !== "custom"} fallback={<Trans>Higher looks sharper and uses more upload.</Trans>}>
              <Trans>Set by the preset. Picking a value here switches to Custom.</Trans>
            </Show>
          }
          control={
            <Dropdown
              value={voice.screenshareResolution()}
              options={resolutions.map((r) => ({
                value: r.value,
                label: locked(r.value) ? `${r.label} · Genesis` : r.label,
              }))}
              onChange={(v) =>
                locked(v as ScreenShareResolution)
                  ? genesis()
                  : voice.setScreenQuality(v as ScreenShareResolution, voice.screenshareFrameRate())
              }
            />
          }
        />
        <SettingsRow
          icon="speed"
          title={<Trans>Frame rate</Trans>}
          control={
            <Dropdown
              value={String(voice.screenshareFrameRate())}
              options={rates.map((f) => ({
                value: String(f),
                label: locked(undefined, f) ? `${f} FPS · Genesis` : `${f} FPS`,
              }))}
              onChange={(v) =>
                locked(undefined, Number(v) as ScreenShareFrameRate)
                  ? genesis()
                  : voice.setScreenQuality(voice.screenshareResolution(), Number(v) as ScreenShareFrameRate)
              }
            />
          }
        />
        <SettingsRow
          icon="volume_up"
          title={<Trans>Share system sound</Trans>}
          description={<Trans>Others hear what's playing on the screen or tab you share.</Trans>}
          control={<Toggle checked={voice.screenshareAudio()} onChange={(v) => voice.setScreenAudio(v)} />}
        />
        <SettingsRow
          icon="pause_presentation"
          title={<Trans>Pause my preview when Gangio isn't focused</Trans>}
          description={<Trans>Saves resources while you're in a game. Others still see your stream.</Trans>}
          control={<Toggle checked={voice.autoPausePreview()} onChange={(v) => voice.setAutoPausePreview(v)} />}
        />
        <SettingsRow
          icon="visibility"
          title={<Trans>Show my screen share</Trans>}
          description={<Trans>Turn off to hide your own stream tile in the call. Everyone else still sees it.</Trans>}
          control={<Toggle checked={voice.showOwnShare()} onChange={(v) => voice.setShowOwnShare(v)} />}
        />
      </SettingsCard>
      <Show when={!hasGenesis()}>
        <SettingsCard>
          <SettingsRow
            icon="workspace_premium"
            tone="purple"
            title={<Trans>Unlock HD screen share with Genesis</Trans>}
            description={<Trans>1440p and 4K, and 60 FPS at any resolution.</Trans>}
            control={<RowButton onClick={genesis}>{t`See Genesis`}</RowButton>}
          />
        </SettingsCard>
      </Show>
    </SettingsSection>
  );
}

/**
 * Listen to the chosen microphone and show how loud it is
 */
function MicTest(props: { deviceId?: string }) {
  const state = useState();
  const [level, setLevel] = createSignal(0);
  const [marker, setMarker] = createSignal(0);
  const [passing, setPassing] = createSignal(false);
  const [on, setOn] = createSignal(false);
  const [failed, setFailed] = createSignal(false);
  let stop: (() => void) | undefined;

  async function start() {
    setFailed(false);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: props.deviceId && props.deviceId !== "default" ? { deviceId: props.deviceId } : true,
      });
      const ctx = new AudioContext();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      ctx.createMediaStreamSource(stream).connect(analyser);
      const data = new Float32Array(analyser.fftSize);
      const gate = new NoiseGate();
      let frame = 0;
      const tick = () => {
        analyser.getFloatTimeDomainData(data);
        // the test hears your mic with the input volume you set
        const db = rmsDb(data) + 20 * Math.log10(Math.max(0.001, state.voice.inputVolume));
        const open = gate.step(db, performance.now(), {
          sensitivityAuto: state.voice.sensitivityAuto,
          sensitivity: state.voice.sensitivity,
        });
        setLevel(dbToMeter(db));
        setMarker(dbToMeter(gate.threshold));
        setPassing(!state.voice.gateEnabled || open);
        frame = requestAnimationFrame(tick);
      };
      tick();
      stop = () => {
        cancelAnimationFrame(frame);
        stream.getTracks().forEach((track) => track.stop());
        void ctx.close();
        setLevel(0);
        setPassing(false);
        setOn(false);
        stop = undefined;
      };
      setOn(true);
    } catch {
      setFailed(true);
    }
  }

  onCleanup(() => stop?.());

  return (
    <SettingsRow
      icon="settings_voice"
      title={<Trans>Mic test</Trans>}
      description={
        <Show when={!failed()} fallback={<Trans>Couldn't open your microphone. Check the browser permission.</Trans>}>
          <Trans>Say something and watch the bar move.</Trans>
        </Show>
      }
      control={
        <RowButton type="button" data-kind={on() ? undefined : "primary"} onClick={() => (on() ? stop?.() : start())}>
          <Show when={on()} fallback={<Trans>Let's check</Trans>}>
            <Trans>Stop</Trans>
          </Show>
        </RowButton>
      }
      below={
        <Meter data-passing={passing() ? "" : undefined}>
          <i style={{ width: `${level() * 100}%` }} />
          <Show when={on() && state.voice.gateEnabled}>
            <span class="marker" style={{ left: `${marker() * 100}%` }} />
          </Show>
        </Meter>
      }
    />
  );
}

const Meter = styled("div", {
  base: {
    position: "relative",
    height: "8px",
    borderRadius: "999px",
    overflow: "hidden",
    background: "color-mix(in srgb, var(--md-sys-color-on-surface) 12%, transparent)",
    "& i": {
      display: "block",
      height: "100%",
      borderRadius: "inherit",
      background: "color-mix(in srgb, var(--md-sys-color-on-surface) 38%, transparent)",
      transition: "width 60ms linear, background .12s",
    },
    "&[data-passing] i": { background: "#10b981" },
    "& .marker": {
      position: "absolute",
      top: 0,
      bottom: 0,
      width: "2px",
      marginLeft: "-1px",
      borderRadius: "2px",
      background: "var(--md-sys-color-on-surface)",
    },
  },
});
