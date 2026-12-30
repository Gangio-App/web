import { pageHidden, resourceMode } from "@revolt/common/lib/resourceMode";
import { createEffect, createSignal, Show, onCleanup, onMount } from "solid-js";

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
  /** Darken it so text and buttons on top stay readable */
  dim?: boolean | "strong";
}) {
  const src = () => props.src ?? plateFor(props.userId);
  return (
    <Show when={src()} keyed>
      {(url) => <Plate url={url} playing={props.playing} hoverHost={props.hoverHost} dim={props.dim} />}
    </Show>
  );
}

function Plate(props: { url: string; playing?: boolean; hoverHost?: string; dim?: boolean | "strong" }) {
  let video!: HTMLVideoElement;
  const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

  const [visible, setVisible] = createSignal(false);
  const [hover, setHover] = createSignal(false);
  onMount(() => {
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(video);
    const row = (props.hoverHost && video.closest(props.hoverHost)) || video.parentElement?.parentElement;
    const enter = () => setHover(true);
    const leave = () => setHover(false);
    row?.addEventListener("pointerenter", enter);
    row?.addEventListener("pointerleave", leave);
    onCleanup(() => {
      observer.disconnect();
      row?.removeEventListener("pointerenter", enter);
      row?.removeEventListener("pointerleave", leave);
      video.pause();
    });
  });
  createEffect(() => {
    if (visible() && !pageHidden() && !still() && (hover() || (props.playing && resourceMode() === "balanced"))) {
      void video.play().catch(() => {});
    } else {
      video.pause();
      if (!hover() && !props.playing && video.currentTime) video.currentTime = 0;
    }
  });

  return (
    <Box aria-hidden="true" data-nameplate="" data-dim={props.dim ? (props.dim === "strong" ? "strong" : "") : undefined}>
      <video ref={video} src={props.url} muted loop playsinline preload="metadata" disablepictureinpicture />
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
    // a shade over the art: soft on the left where the name is, deeper on the right under buttons
    "&[data-dim]::after": {
      content: '""',
      position: "absolute",
      inset: 0,
      background: "linear-gradient(90deg, rgba(0, 0, 0, 0.2), rgba(0, 0, 0, 0.45) 70%, rgba(0, 0, 0, 0.55))",
    },
    "&[data-dim=strong]::after": {
      background: "linear-gradient(90deg, rgba(0, 0, 0, 0.3) 20%, rgba(0, 0, 0, 0.62) 60%, rgba(0, 0, 0, 0.72))",
    },
  },
});
