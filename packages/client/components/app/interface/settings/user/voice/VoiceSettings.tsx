import { Show, createSignal, onCleanup } from "solid-js";
import { useMediaDeviceSelect } from "solid-livekit-components";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { useState } from "@revolt/state";
import { Column } from "@revolt/ui";

import { Dropdown } from "../../_layout/Dropdown";
import { Range } from "../../_layout/Range";
import { Choice, RowButton, SettingsCard, SettingsRow, Toggle } from "../../_layout/Rows";
import { SettingsSection } from "../../_layout/Section";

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
          <MicTest deviceId={micId()} />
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
    </Column>
  );
}

/**
 * Listen to the chosen microphone and show how loud it is
 */
function MicTest(props: { deviceId?: string }) {
  const [level, setLevel] = createSignal(0);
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
      analyser.fftSize = 512;
      ctx.createMediaStreamSource(stream).connect(analyser);
      const data = new Uint8Array(analyser.fftSize);
      let frame = 0;
      const tick = () => {
        analyser.getByteTimeDomainData(data);
        let peak = 0;
        for (const v of data) peak = Math.max(peak, Math.abs(v - 128));
        setLevel(Math.min(1, peak / 64));
        frame = requestAnimationFrame(tick);
      };
      tick();
      stop = () => {
        cancelAnimationFrame(frame);
        stream.getTracks().forEach((track) => track.stop());
        void ctx.close();
        setLevel(0);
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
        <Meter>
          <i style={{ width: `${level() * 100}%` }} />
        </Meter>
      }
    />
  );
}

const Meter = styled("div", {
  base: {
    height: "8px",
    borderRadius: "999px",
    overflow: "hidden",
    background: "color-mix(in srgb, var(--md-sys-color-on-surface) 12%, transparent)",
    "& i": {
      display: "block",
      height: "100%",
      borderRadius: "inherit",
      background: "#10b981",
      transition: "width 60ms linear",
    },
  },
});
