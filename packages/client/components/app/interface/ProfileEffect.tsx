import { resourceMode, pageHidden } from "@revolt/common/lib/resourceMode";
import { Show, onCleanup, onMount } from "solid-js";

import { styled } from "styled-system/jsx";

import { type ProfileEffectInfo, profileEffectFor } from "@revolt/common/lib/gangio";
import { EFFECTS, type Effect } from "@revolt/common/lib/profileEffects";

// Admin-uploaded transparent clips fit the full profile, including the crest.
const videoEntrance: Effect = {
  duration: 6,
  async load(url) {
    const clip = document.createElement("video");
    clip.muted = true;
    clip.playsInline = true;
    clip.src = url;
    try {
      await clip.play();
      return clip;
    } catch { return null; }
  },
  draw(g, { w, h }, t, asset) {
    const clip = asset as HTMLVideoElement | null;
    if (!clip || clip.ended || clip.readyState < 2) return;
    if (t >= 6) { clip.pause(); return; }
    g.save();
    g.globalAlpha = Math.min(1, (6 - t) * 4);
    g.drawImage(clip, -w / 4, -114, w * 1.5, h + 228);
    g.restore();
  },
};

/** A card marks where the avatar is with this attribute, so effects can land on it */
export const FX_ANCHOR = "data-fx-anchor";

/**
 * Plays a profile effect over the box it sits in (a positioned box that
 * doesn't clip). It runs once when it appears, or again and again with `loop`.
 */
export function ProfileEffectOverlay(props: {
  userId?: string;
  /** an effect to show instead of the user's own (shop previews) */
  effect?: ProfileEffectInfo;
  /** play over and over, with a pause between */
  loop?: boolean;
  /** stay still until the pointer is over the nearest `data-fx-host` box (shop tiles) */
  hover?: boolean;
}) {
  const info = () => props.effect ?? profileEffectFor(props.userId);
  return (
    <Show when={!pageHidden() && (props.hover || resourceMode() !== "eco") && info()} keyed>
      {(i) => <Player info={i} loop={props.loop} hover={props.hover} />}
    </Show>
  );
}

function Player(props: { info: ProfileEffectInfo; loop?: boolean; hover?: boolean }) {
  let box!: HTMLDivElement;
  let canvas!: HTMLCanvasElement;
  let raf = 0;
  let loopTimer: ReturnType<typeof setTimeout> | undefined;
  let token = 0;
  let looping = !!props.loop;
  let activeClip: HTMLVideoElement | undefined;
  function releaseClip() {
    activeClip?.pause();
    activeClip = undefined;
  }

  const reduced = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  async function run() {
    const effect = /^clip-[a-f0-9]+\.webm$/.test(props.info.key) ? videoEntrance : EFFECTS[props.info.key];
    if (!effect || !box.isConnected) return;
    const mine = ++token;
    cancelAnimationFrame(raf);
    clearTimeout(loopTimer);
    const assets = await effect.load?.(props.info.url);
    if (mine !== token || !box.isConnected) {
      if (assets instanceof HTMLVideoElement) assets.pause();
      return;
    }
    if (assets instanceof HTMLVideoElement) activeClip = assets;

    const w = box.offsetWidth;
    const h = box.offsetHeight;
    if (!w || !h) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * 1.5 * dpr);
    canvas.height = Math.round((h + 228) * dpr);

    // land on the avatar if the card marks it, else a typical spot
    const stage = box.closest("[data-fx-stage]") ?? box.parentElement;
    const anchor = stage?.querySelector<HTMLElement>(`[${FX_ANCHOR}]`);
    let ax = 75;
    let ay = 140;
    let ar = 46;
    if (anchor) {
      const a = anchor.getBoundingClientRect();
      const b = box.getBoundingClientRect();
      const scale = b.width / w || 1;
      ax = (a.left + a.width / 2 - b.left) / scale;
      ay = (a.top + a.height / 2 - b.top) / scale;
      ar = a.width / scale / 2;
    }

    const g = canvas.getContext("2d")!;
    const start = performance.now();
    const step = (now: number) => {
      const t = (now - start) / 1000;
      g.setTransform(dpr, 0, 0, dpr, w * 0.25 * dpr, 114 * dpr);
      g.clearRect(-w * 0.25, -114, w * 1.5, h + 228);
      effect.draw(g, { w, h, ax, ay, ar }, t, assets);
      if (t < effect.duration) raf = requestAnimationFrame(step);
      else {
        g.clearRect(-w * 0.25, -114, w * 1.5, h + 228);
        releaseClip();
        if (looping && (props.hover || resourceMode() === "balanced")) loopTimer = setTimeout(run, 2200);
      }
    };
    raf = requestAnimationFrame(step);
  }

  function stop() {
    token++;
    releaseClip();
    cancelAnimationFrame(raf);
    clearTimeout(loopTimer);
    canvas.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);
  }

  onMount(() => {
    if (reduced()) return;
    if (!props.hover) return void run();
    // shop tiles only move while the pointer is on them
    const host = box.closest<HTMLElement>("[data-fx-host]") ?? box.parentElement;
    if (!host) return;
    const enter = () => {
      looping = true;
      run();
    };
    host.addEventListener("pointerenter", enter);
    host.addEventListener("pointerleave", stop);
    onCleanup(() => {
      host.removeEventListener("pointerenter", enter);
      host.removeEventListener("pointerleave", stop);
    });
  });
  onCleanup(() => {
    token++;
    releaseClip();
    cancelAnimationFrame(raf);
    clearTimeout(loopTimer);
  });

  return (
    <Box ref={box} aria-hidden="true">
      <canvas ref={canvas} />
    </Box>
  );
}

const Box = styled("div", {
  base: {
    position: "absolute",
    inset: 0,
    zIndex: 6,
    pointerEvents: "none",
    "& canvas": {
      position: "absolute",
      left: "-25%",
      top: "-114px",
      width: "150%",
      height: "calc(100% + 228px)",
      pointerEvents: "none",
    },
  },
});
