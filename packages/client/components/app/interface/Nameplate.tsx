import { Show, onCleanup, onMount } from "solid-js";

import { styled } from "styled-system/jsx";

import { plateFor } from "@revolt/common/lib/gangio";

/**
 * Animated nameplate behind a name row. Put it first inside a row that is
 * `position: relative; isolation: isolate; overflow: hidden`.
 *
 * It rests on its first frame and plays while the pointer is over the row,
 * unless `playing` is set, so a long member list isn't running dozens of
 * videos at once.
 */
export function Nameplate(props: {
  userId?: string;
  src?: string;
  playing?: boolean;
  /** Element (by selector) whose hover plays it; the row by default */
  hoverHost?: string;
}) {
  const src = () => props.src ?? plateFor(props.userId);
  return (
    <Show when={src()} keyed>
      {(url) => <Plate url={url} playing={props.playing} hoverHost={props.hoverHost} />}
    </Show>
  );
}

function Plate(props: { url: string; playing?: boolean; hoverHost?: string }) {
  let video!: HTMLVideoElement;
  const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

  onMount(() => {
    if (props.playing && !still()) {
      video.play().catch(() => {});
      return;
    }
    const row = (props.hoverHost && video.closest(props.hoverHost)) || video.parentElement?.parentElement;
    if (!row) return;
    const play = () => !still() && video.play().catch(() => {});
    const stop = () => {
      video.pause();
      video.currentTime = 0;
    };
    row.addEventListener("pointerenter", play);
    row.addEventListener("pointerleave", stop);
    onCleanup(() => {
      row.removeEventListener("pointerenter", play);
      row.removeEventListener("pointerleave", stop);
    });
  });

  return (
    <Box aria-hidden="true">
      <video ref={video} src={props.url} muted loop playsinline preload="auto" disablepictureinpicture />
    </Box>
  );
}

const Box = styled("span", {
  base: {
    position: "absolute",
    inset: 0,
    zIndex: -1,
    overflow: "hidden",
    borderRadius: "inherit",
    pointerEvents: "none",
    "& video": {
      position: "absolute",
      top: 0,
      right: 0,
      height: "100%",
      width: "100%",
      objectFit: "cover",
      objectPosition: "right center",
    },
  },
});
