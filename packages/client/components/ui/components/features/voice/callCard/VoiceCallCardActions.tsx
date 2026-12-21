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

const GENESIS_MARK = "/assets/badges/genesis-tier-1.svg";

/** Close the open menu, then go buy Genesis */
function useGenesisLink() {
  const navigate = useNavigate();
  return () => {
    // the menu closes on an outside mousedown
    document.dispatchEvent(new MouseEvent("mousedown"));
    navigate("/genesis");
  };
}

/** One row of options: picked one filled, Genesis ones carry the mark and open the Genesis page */
function Chips<T extends string | number>(props: {
  options: { value: T; label: string; locked?: boolean }[];
  value: T;
  onPick: (value: T) => void;
  onLocked: () => void;
}) {
  return (
    <ChipRow>
      <For each={props.options}>
        {(o) => (
          <button
            type="button"
            class="chip"
            data-on={o.value === props.value && !o.locked ? "" : undefined}
            data-locked={o.locked ? "" : undefined}
            onClick={(e) => {
              if (o.locked) return props.onLocked();
              e.stopImmediatePropagation();
              props.onPick(o.value);
            }}
          >
            {o.label}
            <Show when={o.locked}>
              <img src={GENESIS_MARK} alt="Genesis" width={14} height={14} />
            </Show>
          </button>
        )}
      </For>
    </ChipRow>
  );
}

function SwitchRow(props: { label: string; on: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      class="switch-row"
      role="switch"
      aria-checked={props.on}
      onClick={(e) => {
        e.stopImmediatePropagation();
        props.onToggle();
      }}
    >
      <span>{props.label}</span>
      <i data-on={props.on ? "" : undefined} />
    </button>
  );
}

/** Shown to everyone without Genesis, under the options that need it */
function Upsell(props: { text: string; onGo: () => void }) {
  const { t } = useLingui();
  return (
    <button type="button" class="upsell" onClick={props.onGo}>
      <img src={GENESIS_MARK} alt="" width={22} height={22} />
      <span>{props.text}</span>
      <b>{t`Get Genesis`}</b>
    </button>
  );
}

function CameraMenu() {
  const voice = useVoice();
  const goGenesis = useGenesisLink();
  const { t } = useLingui();
  const locked = (q: CameraQuality) => !voice.genesis() && GENESIS_CAMERA_QUALITIES.includes(q);
  const active = () => (locked(voice.cameraQuality()) ? "720p" : voice.cameraQuality());
  const options: { value: CameraQuality; label: string }[] = [
    { value: "360p", label: "360p" },
    { value: "720p", label: "720p" },
    { value: "1080p", label: "1080p" },
    { value: "1080p60", label: "1080p 60" },
  ];

  return (
    <ContextMenu>
      <Panel>
        <section>
          <h4>{t`Camera quality`}</h4>
          <Chips<CameraQuality>
            value={active()}
            options={options.map((o) => ({ ...o, locked: locked(o.value) }))}
            onPick={(q) => voice.setCameraQuality(q)}
            onLocked={goGenesis}
          />
        </section>
        <Show when={!voice.genesis()}>
          <Upsell text={t`Unlock 1080p and 60 FPS`} onGo={goGenesis} />
        </Show>
      </Panel>
    </ContextMenu>
  );
}

function ScreenshareMenu() {
  const voice = useVoice();
  const goGenesis = useGenesisLink();
  const { t } = useLingui();
  const lockedRes = (r: ScreenShareResolution) => !voice.genesis() && GENESIS_SCREEN_RESOLUTIONS.includes(r);
  const lockedFps = (f: ScreenShareFrameRate) => !voice.genesis() && GENESIS_FRAME_RATES.includes(f);
  const current = () => voice.allowedScreen(voice.screenshareResolution(), voice.screenshareFrameRate());

  const resolutions: { label: string; value: ScreenShareResolution }[] = [
    { label: "360p", value: "low" },
    { label: "720p", value: "medium" },
    { label: "1080p", value: "high" },
    { label: "1440p", value: "ultra" },
    { label: "4K", value: "4k" },
  ];
  const frameRates: ScreenShareFrameRate[] = [15, 24, 30, 60];
  const presets = () =>
    [
      { value: "gaming" as const, label: t`Gaming`, hint: t`Smooth motion` },
      { value: "screen" as const, label: t`Screen share`, hint: t`Sharp text` },
      { value: "custom" as const, label: t`Custom`, hint: t`Your own pick` },
    ];

  return (
    <ContextMenu>
      <Panel>
        <Segments>
          <For each={presets()}>
            {(p) => (
              <button
                type="button"
                title={p.hint}
                data-on={voice.screenPreset() === p.value ? "" : undefined}
                onClick={(e) => {
                  e.stopImmediatePropagation();
                  voice.setScreenPreset(p.value);
                }}
              >
                {p.label}
              </button>
            )}
          </For>
        </Segments>

        <section>
          <h4>{t`Resolution`}</h4>
          <Chips<ScreenShareResolution>
            value={current().resolution}
            options={resolutions.map((r) => ({ ...r, locked: lockedRes(r.value) }))}
            onPick={(r) => voice.setScreenQuality(r, voice.screenshareFrameRate())}
            onLocked={goGenesis}
          />
        </section>

        <section>
          <h4>{t`Frame Rate`}</h4>
          <Chips<ScreenShareFrameRate>
            value={current().frameRate}
            options={frameRates.map((f) => ({ value: f, label: `${f} FPS`, locked: lockedFps(f) }))}
            onPick={(f) => voice.setScreenQuality(voice.screenshareResolution(), f)}
            onLocked={goGenesis}
          />
        </section>

        <Show when={!voice.genesis()}>
          <Upsell text={t`Unlock 1440p, 4K and 60 FPS`} onGo={goGenesis} />
        </Show>

        <section class="switches">
          <SwitchRow label={t`Include System Audio`} on={voice.screenshareAudio()} onToggle={() => voice.setScreenAudio(!voice.screenshareAudio())} />
          <SwitchRow label={t`Pause preview`} on={voice.previewPaused()} onToggle={() => voice.togglePreviewPause()} />
          <SwitchRow
            label={t`Pause preview when Gangio isn't focused`}
            on={voice.autoPausePreview()}
            onToggle={() => voice.setAutoPausePreview(!voice.autoPausePreview())}
          />
          <SwitchRow label={t`Show my screen share`} on={voice.showOwnShare()} onToggle={() => voice.setShowOwnShare(!voice.showOwnShare())} />
        </section>
      </Panel>
    </ContextMenu>
  );
}

/** Call quality menus: one compact panel of chips and switches instead of a tall list */
const Panel = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    width: "292px",
    padding: "6px",
    "& h4": {
      margin: "0 0 6px",
      fontSize: "11px",
      fontWeight: 700,
      letterSpacing: "0.06em",
      textTransform: "uppercase",
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& .switches": {
      display: "flex",
      flexDirection: "column",
      gap: "1px",
      paddingTop: "8px",
      borderTop: "1px solid var(--gangio-divider)",
    },
    "& .switch-row": {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: "12px",
      height: "32px",
      padding: "0 6px",
      border: "none",
      borderRadius: "8px",
      font: "inherit",
      fontSize: "13px",
      textAlign: "left",
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface)",
      background: "transparent",
      transition: "background 0.12s",
      _hover: { background: "color-mix(in srgb, var(--md-sys-color-on-surface) 7%, transparent)" },
    },
    "& .switch-row i": {
      position: "relative",
      flexShrink: 0,
      width: "30px",
      height: "18px",
      borderRadius: "9px",
      background: "color-mix(in srgb, var(--md-sys-color-on-surface) 22%, transparent)",
      transition: "background 0.15s",
    },
    "& .switch-row i::after": {
      content: '""',
      position: "absolute",
      top: "2px",
      left: "2px",
      width: "14px",
      height: "14px",
      borderRadius: "50%",
      background: "#fff",
      transition: "transform 0.15s cubic-bezier(.2,.8,.2,1)",
    },
    "& .switch-row i[data-on]": { background: "#7C5CFF" },
    "& .switch-row i[data-on]::after": { transform: "translateX(12px)" },
    "& .upsell": {
      display: "flex",
      alignItems: "center",
      gap: "10px",
      padding: "8px 10px",
      border: "none",
      borderRadius: "10px",
      font: "inherit",
      fontSize: "13px",
      textAlign: "left",
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface)",
      background: "color-mix(in srgb, #7C5CFF 14%, transparent)",
      boxShadow: "inset 0 0 0 1px color-mix(in srgb, #7C5CFF 35%, transparent)",
      transition: "background 0.15s",
      _hover: { background: "color-mix(in srgb, #7C5CFF 22%, transparent)" },
    },
    "& .upsell span": { flex: 1, lineHeight: 1.3 },
    "& .upsell b": { flexShrink: 0, color: "#a996ff", fontWeight: 700 },
  },
});

const Segments = styled("div", {
  base: {
    display: "flex",
    gap: "2px",
    padding: "3px",
    borderRadius: "10px",
    background: "var(--md-sys-color-surface-container-lowest, rgba(0,0,0,0.25))",
    "& button": {
      flex: 1,
      height: "28px",
      border: "none",
      borderRadius: "8px",
      font: "inherit",
      fontSize: "13px",
      fontWeight: 600,
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "transparent",
      transition: "background 0.15s, color 0.15s",
      _hover: { color: "var(--md-sys-color-on-surface)" },
    },
    "& button[data-on]": {
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-highest)",
    },
  },
});

const ChipRow = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    gap: "6px",
    "& .chip": {
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      gap: "5px",
      flex: "1 0 auto",
      minWidth: "54px",
      height: "32px",
      padding: "0 10px",
      border: "none",
      borderRadius: "8px",
      font: "inherit",
      fontSize: "13px",
      fontWeight: 600,
      fontVariantNumeric: "tabular-nums",
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-highest)",
      transition: "background 0.12s, color 0.12s, transform 0.1s",
      _hover: { background: "color-mix(in srgb, var(--md-sys-color-on-surface) 14%, var(--md-sys-color-surface-container-highest))" },
      _active: { transform: "scale(0.96)" },
    },
    "& .chip[data-on]": { color: "#fff", background: "#7C5CFF" },
    "& .chip[data-locked]": {
      color: "var(--md-sys-color-on-surface-variant)",
      boxShadow: "inset 0 0 0 1px color-mix(in srgb, #7C5CFF 40%, transparent)",
    },
    "& .chip img": { flexShrink: 0 },
  },
});
