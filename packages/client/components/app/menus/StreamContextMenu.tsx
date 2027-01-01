import { Show } from "solid-js";

import { Trans } from "@lingui-solid/solid/macro";
import type { User } from "stoat.js";

import { useModals } from "@revolt/modal";
import { useState } from "@revolt/state";
import { Slider, Text } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import MdChecked from "@material-symbols/svg-400/outlined/check_box.svg?component-solid";
import MdUnchecked from "@material-symbols/svg-400/outlined/check_box_outline_blank.svg?component-solid";

import {
  ContextMenu,
  ContextMenuButton,
  ContextMenuDivider,
} from "./ContextMenu";

const icon = (name: string) => <Symbol size={16}>{name}</Symbol>;

/**
 * Right click on someone's screen share: stream volume, fullscreen,
 * picture in picture and what the stream is
 */
export function StreamContextMenu(props: {
  user: User;
  /** the tile showing the stream, to go fullscreen or pop out its video */
  tile: () => HTMLElement | undefined;
  /** focus (enlarge) or unfocus this stream in the call */
  onFocus?: () => void;
  focused?: boolean;
  /** stop or resume watching this remote stream */
  stopped?: boolean;
  onToggleWatch?: () => void;
  /** the stream is yours: no volume to set */
  local?: boolean;
}) {
  const state = useState();
  const { openModal } = useModals();

  const video = () => props.tile()?.querySelector("video") ?? undefined;
  const canPip = () => !!document.pictureInPictureEnabled && !!video();
  const inPip = () => !!video() && document.pictureInPictureElement === video();

  function fullscreen() {
    const el = props.tile();
    if (!el) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void el.requestFullscreen();
  }

  function pip() {
    const el = video();
    if (!el) return;
    if (document.pictureInPictureElement) void document.exitPictureInPicture().catch(() => {});
    else void el.requestPictureInPicture().catch(() => {});
  }

  async function copyFrame() {
    const el = video();
    if (!el || !el.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = el.videoWidth;
    canvas.height = el.videoHeight;
    canvas.getContext("2d")?.drawImage(el, 0, 0);
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/png"));
    if (blob) await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]).catch(() => {});
  }

  return (
    <ContextMenu>
      <Show when={!props.local}>
        <ContextMenuButton
          onMouseDown={(e) => e.stopImmediatePropagation()}
          onClick={(e) => e.stopImmediatePropagation()}
        >
          <Text class="label">
            <Trans>Stream volume</Trans>
          </Text>
          <Slider
            min={0}
            max={3}
            step={0.1}
            value={state.voice.getStreamVolume(props.user.id)}
            onInput={(event) => state.voice.setStreamVolume(props.user.id, event.currentTarget.value)}
            labelFormatter={(label) => (label * 100).toFixed(0) + "%"}
          />
        </ContextMenuButton>
        <ContextMenuButton
          icon={icon("volume_off")}
          onClick={() =>
            state.voice.setStreamMuted(props.user.id, !state.voice.getStreamMuted(props.user.id))
          }
          actionSymbol={state.voice.getStreamMuted(props.user.id) ? MdChecked : MdUnchecked}
        >
          <Trans>Mute stream</Trans>
        </ContextMenuButton>
        <ContextMenuDivider />
      </Show>

      <ContextMenuButton icon={icon("fullscreen")} onClick={fullscreen}>
        <Trans>Fullscreen</Trans>
      </ContextMenuButton>
      <Show when={props.onFocus}>
        <ContextMenuButton icon={icon(props.focused ? "zoom_out_map" : "zoom_in_map")} onClick={() => props.onFocus?.()}>
          {props.focused ? <Trans>Back to the grid</Trans> : <Trans>Focus this stream</Trans>}
        </ContextMenuButton>
      </Show>
      <Show when={canPip()}>
        <ContextMenuButton icon={icon("picture_in_picture_alt")} onClick={pip}>
          {inPip() ? <Trans>Close picture in picture</Trans> : <Trans>Picture in picture</Trans>}
        </ContextMenuButton>
      </Show>
      <ContextMenuButton icon={icon("photo_camera")} onClick={copyFrame}>
        <Trans>Copy screenshot</Trans>
      </ContextMenuButton>
      <Show when={!props.local && props.onToggleWatch}>
        <ContextMenuButton
          icon={icon(props.stopped ? "visibility" : "visibility_off")}
          onClick={() => props.onToggleWatch?.()}
        >
          {props.stopped ? <Trans>Watch stream</Trans> : <Trans>Stop watching</Trans>}
        </ContextMenuButton>
      </Show>
      <ContextMenuDivider />
      <ContextMenuButton icon={icon("person")} onClick={() => openModal({ type: "user_profile", user: props.user })}>
        <Trans>View profile</Trans>
      </ContextMenuButton>
    </ContextMenu>
  );
}
