import { Show, For } from "solid-js";
import type { JSX } from "solid-js";

import { useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { CONFIGURATION } from "@revolt/common";
import {
  useVoice,
  ScreenShareResolution,
  ScreenShareFrameRate,
  CameraQuality,
  GENESIS_CAMERA_QUALITIES,
  GENESIS_FRAME_RATES,
  GENESIS_SCREEN_RESOLUTIONS,
} from "@revolt/rtc";
import { useNavigate } from "@revolt/routing";
import { useState } from "@revolt/state";
import { Button, IconButton } from "@revolt/ui/components/design";
import { Symbol } from "@revolt/ui/components/utils/Symbol";
import { ContextMenu, ContextMenuButton } from "../../../../../app/menus/ContextMenu";
import { useMediaDeviceSelect } from "solid-livekit-components";

const MOD_KEY = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl";

/**
 * Small chevron on a control's corner; opens the same menu as right-clicking it
 */
function MenuChevron(props: { label: string }) {
  return (
    <button
      type="button"
      class="chevron"
      aria-label={props.label}
      onClick={(e) => {
        e.stopPropagation();
        const target = e.currentTarget.parentElement?.querySelector("button:not(.chevron)");
        const r = e.currentTarget.getBoundingClientRect();
        target?.dispatchEvent(
          new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: r.left, clientY: r.top }),
        );
      }}
    >
      <Symbol size={14}>expand_more</Symbol>
    </button>
  );
}

export function VoiceCallCardActions(props: { size: "xs" | "sm"; /** More buttons before Leave (the call stage adds Games) */ extra?: JSX.Element }) {
  const voice = useVoice();
  const { t } = useLingui();

  function isVideoEnabled() {
    return CONFIGURATION.ENABLE_VIDEO;
  }

  return (
    <Actions data-call-actions="">
      <SplitAction data-off={voice.microphone() ? undefined : ""}>
        <IconButton
          size={props.size}
          variant={voice.microphone() ? "filled" : "tonal"}
          onPress={() => voice.toggleMute()}
          use:floating={{
            contextMenu: () => <MicMenu />,
            tooltip: voice.speakingPermission
              ? {
                  placement: "top",
                  content: voice.microphone() ? t`Mute` : t`Unmute`,
                  keys: [MOD_KEY, "Shift", "M"],
                }
              : {
                  placement: "top",
                  content: t`Missing permission`,
                },
          }}
          isDisabled={!voice.speakingPermission}
        >
          <Show when={voice.microphone()} fallback={<Symbol>mic_off</Symbol>}>
            <Symbol>mic</Symbol>
          </Show>
        </IconButton>
        <MenuChevron label={t`Microphone options`} />
      </SplitAction>

      <SplitAction data-off={voice.deafen() || !voice.listenPermission ? "" : undefined}>
        <IconButton
          size={props.size}
          variant={voice.deafen() || !voice.listenPermission ? "tonal" : "filled"}
          onPress={() => voice.toggleDeafen()}
          use:floating={{
            contextMenu: () => <SpeakerMenu />,
            tooltip: voice.listenPermission
              ? {
                  placement: "top",
                  content: voice.deafen() ? t`Undeafen` : t`Deafen`,
                  keys: [MOD_KEY, "Shift", "D"],
                }
              : {
                  placement: "top",
                  content: t`Missing permission`,
                },
          }}
          isDisabled={!voice.listenPermission}
        >
          <Show
            when={voice.deafen() || !voice.listenPermission}
            fallback={<Symbol>headset</Symbol>}
          >
            <Symbol>headset_off</Symbol>
          </Show>
        </IconButton>
        <MenuChevron label={t`Output options`} />
      </SplitAction>
      <SplitAction data-active={voice.video() ? "" : undefined}>
      <IconButton
        size={props.size}
        variant={isVideoEnabled() && voice.video() ? "filled" : "tonal"}
        onPress={() => {
          if (isVideoEnabled()) voice.toggleCamera();
        }}
        use:floating={{
          contextMenu: () => <CameraMenu />,
          tooltip: {
            placement: "top",
            content: isVideoEnabled()
              ? voice.video()
                ? t`Stop Camera`
                : t`Start Camera`
              : t`Coming soon! 👀`,
          },
        }}
        isDisabled={!isVideoEnabled()}
      >
        <Symbol>camera_video</Symbol>
      </IconButton>
      <MenuChevron label={t`Camera options`} />
      </SplitAction>
      <SplitAction data-active={voice.screenshare() ? "" : undefined}>
        <IconButton
          size={props.size}
          variant={isVideoEnabled() && voice.screenshare() ? "filled" : "tonal"}
          onPress={() => {
            if (isVideoEnabled()) voice.toggleScreenshare();
          }}
          use:floating={{
            contextMenu: () => <ScreenshareMenu />,
            tooltip: {
              placement: "top",
              content: isVideoEnabled()
                ? voice.screenshare()
                  ? t`Stop Sharing`
                  : t`Share Screen`
                : t`Coming soon! 👀`,
            },
          }}
          isDisabled={!isVideoEnabled()}
        >
          <Show
            when={voice.screenshare()}
            fallback={<Symbol>screen_share</Symbol>}
          >
            <Symbol>stop_screen_share</Symbol>
          </Show>
        </IconButton>
        <MenuChevron label={t`Screen share options`} />
      </SplitAction>
      {props.extra}
      <div class="leave">
        <Button
          size={props.size}
          variant="_error"
          onPress={() => voice.disconnect()}
          use:floating={{
            tooltip: {
              placement: "top",
              content: t`Leave Call`,
            },
          }}
        >
          <Symbol>call_end</Symbol>
        </Button>
      </div>
    </Actions>
  );
}

const Actions = styled("div", {
  base: {
    flexShrink: 0,
    gap: "6px",
    padding: "6px",

    display: "flex",
    alignItems: "center",
    width: "fit-content",
    justifyContent: "center",
    alignSelf: "center",

    borderRadius: "18px",
    background: "var(--md-sys-color-surface-container)",
    border: "1px solid var(--gangio-divider)",
    boxShadow: "0 12px 32px -12px rgba(0, 0, 0, 0.6)",

    // every control is the same rounded square
    "& > button, & > div > button:not(.chevron)": {
      width: "48px !important",
      height: "44px !important",
      minWidth: "0 !important",
      padding: "0 !important",
      borderRadius: "13px !important",
      transition:
        "background-color var(--transitions-fast), color var(--transitions-fast), transform 0.12s cubic-bezier(.23, 1, .32, 1) !important",
    },
    "& > button:active, & > div > button:not(.chevron):active": { transform: "scale(0.94)" },
    // muted / deafened read as off at a glance
    "& [data-off] > button:not(.chevron)": {
      color: "#f87171 !important",
      background: "color-mix(in srgb, #ef4444 16%, var(--md-sys-color-surface-container)) !important",
    },
    "& > .leave > button": {
      width: "64px !important",
      color: "white !important",
      background: "#ef4444 !important",
      "&:hover": { background: "#dc2626 !important" },
    },
  },
});

const SplitAction = styled("div", {
  base: {
    position: "relative",
    display: "flex",
    alignItems: "center",
    "& .chevron": {
      position: "absolute",
      top: "-4px",
      right: "-4px",
      zIndex: 1,
      display: "grid",
      placeItems: "center",
      width: "18px",
      height: "18px",
      padding: 0,
      border: "2px solid var(--md-sys-color-surface-container)",
      borderRadius: "50%",
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "var(--md-sys-color-surface-container-highest)",
      transition: "color var(--transitions-fast), transform var(--transitions-fast)",
      "&:hover": { color: "var(--md-sys-color-on-surface)", transform: "scale(1.12)" },
    },
  },
});

function MicMenu() {
  const state = useState();
  const { activeDeviceId, devices, setActiveMediaDevice } = useMediaDeviceSelect({ kind: "audioinput" });
  
  const activeId = () => (activeDeviceId() === "default" ? state.voice.preferredAudioInputDevice : undefined) ?? activeDeviceId();

  return (
    <ContextMenu>
      <For each={devices()}>
        {(device) => (
          <ContextMenuButton 
            icon={() => <Symbol>{device.deviceId === activeId() ? "radio_button_checked" : "radio_button_unchecked"}</Symbol>}
            onClick={() => {
              state.voice.preferredAudioInputDevice = device.deviceId;
              setActiveMediaDevice(device.deviceId);
            }}
          >
            {device.label || "Default Microphone"}
          </ContextMenuButton>
        )}
      </For>
    </ContextMenu>
  );
}

function SpeakerMenu() {
  const state = useState();
  const { activeDeviceId, devices, setActiveMediaDevice } = useMediaDeviceSelect({ kind: "audiooutput" });
  
  const activeId = () => (activeDeviceId() === "default" ? state.voice.preferredAudioOutputDevice : undefined) ?? activeDeviceId();

  return (
    <ContextMenu>
      <For each={devices()}>
        {(device) => (
          <ContextMenuButton 
            icon={() => <Symbol>{device.deviceId === activeId() ? "radio_button_checked" : "radio_button_unchecked"}</Symbol>}
            onClick={() => {
              state.voice.preferredAudioOutputDevice = device.deviceId;
              setActiveMediaDevice(device.deviceId);
            }}
          >
            {device.label || "Default Speaker"}
          </ContextMenuButton>
        )}
      </For>
    </ContextMenu>
  );
}

/** Section title in the call quality menus */
const menuTitle = {
  padding: "8px 12px",
  "font-size": "11px",
  "font-weight": "bold",
  color: "var(--md-sys-color-on-surface-variant)",
  "text-transform": "uppercase",
} as const;

/** "Genesis" tag on a quality you need Genesis for */
function GenesisTag() {
  return (
    <span
      style={{
        "margin-left": "8px",
        padding: "1px 6px",
        "border-radius": "999px",
        "font-size": "10px",
        "font-weight": 800,
        color: "#7C5CFF",
        background: "color-mix(in srgb, #7C5CFF 16%, transparent)",
      }}
    >
      Genesis
    </span>
  );
}

function CameraMenu() {
  const voice = useVoice();
  const navigate = useNavigate();
  const { t } = useLingui();
  const options: { label: string; value: CameraQuality }[] = [
    { label: "1080p 60 FPS", value: "1080p60" },
    { label: "1080p", value: "1080p" },
    { label: "720p", value: "720p" },
    { label: "360p", value: "360p" },
  ];
  const locked = (q: CameraQuality) => !voice.genesis() && GENESIS_CAMERA_QUALITIES.includes(q);
  const active = () =>
    locked(voice.cameraQuality()) ? "720p" : voice.cameraQuality();

  return (
    <ContextMenu>
      <div style={menuTitle}>{t`Camera quality`}</div>
      <For each={options}>
        {(o) => (
          <ContextMenuButton
            icon={() => (
              <Symbol>{locked(o.value) ? "lock" : o.value === active() ? "radio_button_checked" : "radio_button_unchecked"}</Symbol>
            )}
            onClick={() => (locked(o.value) ? navigate("/genesis") : voice.setCameraQuality(o.value))}
          >
            {o.label}
            <Show when={locked(o.value)}>
              <GenesisTag />
            </Show>
          </ContextMenuButton>
        )}
      </For>
    </ContextMenu>
  );
}

function ScreenshareMenu() {
  const voice = useVoice();
  const navigate = useNavigate();
  const { t } = useLingui();
  const lockedRes = (r: ScreenShareResolution) => !voice.genesis() && GENESIS_SCREEN_RESOLUTIONS.includes(r);
  const lockedFps = (f: ScreenShareFrameRate) => !voice.genesis() && GENESIS_FRAME_RATES.includes(f);
  const current = () => voice.allowedScreen(voice.screenshareResolution(), voice.screenshareFrameRate());
  
  const resolutions: { label: string; value: ScreenShareResolution }[] = [
    { label: "4K (2160p)", value: "4k" },
    { label: "Ultra (1440p)", value: "ultra" },
    { label: "High (1080p)", value: "high" },
    { label: "Medium (720p)", value: "medium" },
    { label: "Low (360p)", value: "low" },
  ];

  const frameRates: { label: string; value: ScreenShareFrameRate }[] = [
    { label: "60 FPS", value: 60 },
    { label: "30 FPS", value: 30 },
    { label: "24 FPS", value: 24 },
    { label: "15 FPS", value: 15 },
  ];

  const update = (res?: ScreenShareResolution, fps?: ScreenShareFrameRate, audio?: boolean) => {
    if (audio !== undefined) {
      voice.setScreenAudio(audio);
      return;
    }
    voice.setScreenQuality(res ?? voice.screenshareResolution(), fps ?? voice.screenshareFrameRate());
  };

  return (
    <ContextMenu>
      <div style={menuTitle}>{t`Preset`}</div>
      <For each={[
        { value: "gaming" as const, label: t`Gaming`, hint: t`Smooth motion` },
        { value: "screen" as const, label: t`Screen share`, hint: t`Sharp text` },
        { value: "custom" as const, label: t`Custom`, hint: t`Your own pick` },
      ]}>
        {(p) => (
          <ContextMenuButton
            icon={() => (
              <Symbol>{voice.screenPreset() === p.value ? "radio_button_checked" : "radio_button_unchecked"}</Symbol>
            )}
            onClick={() => voice.setScreenPreset(p.value)}
          >
            {p.label}
            <span style={{ "margin-left": "8px", opacity: 0.6, "font-size": "12px" }}>{p.hint}</span>
          </ContextMenuButton>
        )}
      </For>
      <div style={{ "border-top": "1px solid var(--md-sys-color-outline-variant)", "margin-top": "4px", "padding-top": "4px" }} />
      <div style={menuTitle}>{t`Resolution`}</div>
      <For each={resolutions}>
        {(res: { label: string; value: ScreenShareResolution }) => (
          <ContextMenuButton
            icon={() => (
              <Symbol>
                {lockedRes(res.value) ? "lock" : res.value === current().resolution ? "radio_button_checked" : "radio_button_unchecked"}
              </Symbol>
            )}
            onClick={() => (lockedRes(res.value) ? navigate("/genesis") : update(res.value))}
          >
            {res.label}
            <Show when={lockedRes(res.value)}>
              <GenesisTag />
            </Show>
          </ContextMenuButton>
        )}
      </For>
      <div style={{ "border-top": "1px solid var(--md-sys-color-outline-variant)", "margin-top": "4px", "padding-top": "4px" }} />
      <div style={menuTitle}>{t`Frame Rate`}</div>
      <For each={frameRates}>
        {(fps: { label: string; value: ScreenShareFrameRate }) => (
          <ContextMenuButton
            icon={() => (
              <Symbol>
                {lockedFps(fps.value) ? "lock" : fps.value === current().frameRate ? "radio_button_checked" : "radio_button_unchecked"}
              </Symbol>
            )}
            onClick={() => (lockedFps(fps.value) ? navigate("/genesis") : update(undefined, fps.value))}
          >
            {fps.label}
            <Show when={lockedFps(fps.value)}>
              <GenesisTag />
            </Show>
          </ContextMenuButton>
        )}
      </For>
      <div style={{ "border-top": "1px solid var(--md-sys-color-outline-variant)", "margin-top": "4px", "padding-top": "4px" }} />
      <ContextMenuButton 
        icon={() => <Symbol>{voice.screenshareAudio() ? "check_box" : "check_box_outline_blank"}</Symbol>}
        onClick={() => update(undefined, undefined, !voice.screenshareAudio())}
      >
        {t`Include System Audio`}
      </ContextMenuButton>
      <div style={{ "border-top": "1px solid var(--md-sys-color-outline-variant)", "margin-top": "4px", "padding-top": "4px" }} />
      <ContextMenuButton 
        icon={() => <Symbol>{voice.previewPaused() ? "play_circle" : "pause_circle"}</Symbol>}
        onClick={() => voice.togglePreviewPause()}
      >
        {voice.previewPaused() ? t`Resume Preview` : t`Pause Preview`}
      </ContextMenuButton>
      <ContextMenuButton
        icon={() => <Symbol>{voice.autoPausePreview() ? "check_box" : "check_box_outline_blank"}</Symbol>}
        onClick={() => voice.setAutoPausePreview(!voice.autoPausePreview())}
      >
        {t`Pause preview when Gangio isn't focused`}
      </ContextMenuButton>
      <ContextMenuButton
        icon={() => <Symbol>{voice.showOwnShare() ? "check_box" : "check_box_outline_blank"}</Symbol>}
        onClick={() => voice.setShowOwnShare(!voice.showOwnShare())}
      >
        {t`Show my screen share`}
      </ContextMenuButton>
    </ContextMenu>
  );
}
