import { Show, For } from "solid-js";
import type { JSX } from "solid-js";

import { useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { CONFIGURATION } from "@revolt/common";
import { useVoice, ScreenShareResolution, ScreenShareFrameRate } from "@revolt/rtc";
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
    <Actions>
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
      <IconButton
        size={props.size}
        variant={isVideoEnabled() && voice.video() ? "filled" : "tonal"}
        onPress={() => {
          if (isVideoEnabled()) voice.toggleCamera();
        }}
        use:floating={{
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
      <SplitAction>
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

function ScreenshareMenu() {
  const voice = useVoice();
  const { t } = useLingui();
  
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
    voice.updateScreenShareSettings(
      res ?? voice.screenshareResolution(),
      fps ?? voice.screenshareFrameRate(),
      audio ?? voice.screenshareAudio()
    );
  };

  return (
    <ContextMenu>
      <div style={{ padding: "8px 12px", "font-size": "11px", "font-weight": "bold", color: "var(--md-sys-color-on-surface-variant)", "text-transform": "uppercase" }}>{t`Resolution`}</div>
      <For each={resolutions}>
        {(res: { label: string; value: ScreenShareResolution }) => (
          <ContextMenuButton 
            icon={() => <Symbol>{res.value === voice.screenshareResolution() ? "radio_button_checked" : "radio_button_unchecked"}</Symbol>}
            onClick={() => update(res.value)}
          >
            {res.label}
          </ContextMenuButton>
        )}
      </For>
      <div style={{ "border-top": "1px solid var(--md-sys-color-outline-variant)", "margin-top": "4px", "padding-top": "4px" }} />
      <div style={{ padding: "8px 12px", "font-size": "11px", "font-weight": "bold", color: "var(--md-sys-color-on-surface-variant)", "text-transform": "uppercase" }}>{t`Frame Rate`}</div>
      <For each={frameRates}>
        {(fps: { label: string; value: ScreenShareFrameRate }) => (
          <ContextMenuButton 
            icon={() => <Symbol>{fps.value === voice.screenshareFrameRate() ? "radio_button_checked" : "radio_button_unchecked"}</Symbol>}
            onClick={() => update(undefined, fps.value)}
          >
            {fps.label}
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
    </ContextMenu>
  );
}
