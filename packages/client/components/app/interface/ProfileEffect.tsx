import { resourceMode, pageHidden } from "@revolt/common/lib/resourceMode";
import { Show, onCleanup, onMount } from "solid-js";

import { styled } from "styled-system/jsx";

import { type ProfileEffectInfo, profileEffectFor } from "@revolt/common/lib/gangio";
import { EFFECTS, type Effect } from "@revolt/common/lib/profileEffects";

const washes = new WeakMap<HTMLVideoElement, CanvasRenderingContext2D>();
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
    // Gangio exports leave transparent space around a 380 × 660 card for
    // flying particles. Size to the card, not the padded 570 × 888 stage.
    const padded = clip.videoWidth === 570 && clip.videoHeight === 888;
    const sx = padded ? 95 : 0, sy = padded ? 114 : 0;
    const sw = clip.videoWidth - 2 * sx, sh = clip.videoHeight - 2 * sy;
    const cover = Math.max(w / sw, h / sh);
    // Keep the subject intact on wide profiles. Extend just the light and colour
    // behind it using a tiny, smoothed sample of the same decoded frame.
    const scale = Math.min(cover, 1.12 * Math.min(w / sw, h / sh));
    if (cover > scale) {
      let wash = washes.get(clip);
      if (!wash) {
        const buffer = document.createElement("canvas");
        buffer.width = buffer.height = 24;
        wash = buffer.getContext("2d")!;
        washes.set(clip, wash);
      }
      wash.clearRect(0, 0, 24, 24);
      wash.drawImage(clip, sx, sy, sw, sh, 0, 0, 24, 24);
      g.save();
      g.globalAlpha *= 0.55;
      g.drawImage(wash.canvas, (w - sw * cover) / 2, (h - sh * cover) / 2, sw * cover, sh * cover);
      g.restore();
    }
    g.drawImage(clip, sx, sy, sw, sh, (w - sw * scale) / 2, (h - sh * scale) / 2, sw * scale, sh * scale);
    g.restore();
  },
};

/** A card marks where the avatar is with this attribute, so effects can land on it */
export const FX_ANCHOR = "data-fx-anchor";

/**
 * Plays a profile effect over the box it sits in (a positioned box). It runs once when it appears, or again and again with `loop`.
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
  let observer: ResizeObserver | undefined;
  function releaseClip() {
    observer?.disconnect();
    observer = undefined;
    activeClip?.pause();
    activeClip = undefined;
  }

  const reduced = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  async function run() {
    const effect = /\.webm$/i.test(props.info.key) ? videoEntrance : EFFECTS[props.info.key];
    if (!effect || !box.isConnected) return;
    releaseClip();
    const mine = ++token;
    cancelAnimationFrame(raf);
    clearTimeout(loopTimer);
    const assets = await effect.load?.(props.info.url);
    if (mine !== token || !box.isConnected) {
      if (assets instanceof HTMLVideoElement) assets.pause();
      return;
    }
    if (assets instanceof HTMLVideoElement) activeClip = assets;

    // The dragon flies through both side margins. Keep those pixels on the
    // preview canvas while the painted backdrop stays aligned to the card.
    const flight = props.info.flight && activeClip?.videoWidth === 570 && activeClip.videoHeight === 888;
    let w = 0, h = 0, margin = 0;
    if (!box.offsetWidth || !box.offsetHeight) return releaseClip();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let ax = 75, ay = 140, ar = 46;
    function measure() {
      w = box.offsetWidth;
      h = box.offsetHeight;
      margin = flight && Math.abs(w / h - 9 / 16) < 0.02 ? w / 4 : 0;
      box.style.overflow = margin ? "visible" : "hidden";
      canvas.style.width = margin ? "150%" : "100%";
      canvas.style.left = margin ? "-25%" : "0";
      canvas.width = Math.round((w + 2 * margin) * dpr);
      canvas.height = Math.round(h * dpr);
      const stage = box.closest("[data-fx-stage]") ?? box.parentElement;
      const anchor = stage?.querySelector<HTMLElement>("[data-fx-anchor]");
      if (anchor) {
        const a = anchor.getBoundingClientRect();
        const b = box.getBoundingClientRect();
        const scale = b.width / w || 1;
        ax = (a.left + a.width / 2 - b.left) / scale;
        ay = (a.top + a.height / 2 - b.top) / scale;
        ar = a.width / scale / 2;
      }
    }
    measure();
    observer = new ResizeObserver(() => {
      if (w !== box.offsetWidth || h !== box.offsetHeight) measure();
    });
    observer.observe(box);

    const g = canvas.getContext("2d")!;
    const start = performance.now();
    const step = (now: number) => {
      const t = (now - start) / 1000;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w + 2 * margin, h);
      if (margin && activeClip && activeClip.readyState >= 2 && !activeClip.ended) {
        const scale = h / 660;
        const width = 570 * scale;
        g.drawImage(activeClip, 0, 114, 570, 660, (w + 2 * margin - width) / 2, 0, width, h);
      } else if (w && h) effect.draw(g, { w, h, ax, ay, ar }, t, assets);
      if (t < effect.duration) raf = requestAnimationFrame(step);
      else {
        g.clearRect(0, 0, w + 2 * margin, h);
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
    borderRadius: "inherit",
    overflow: "hidden",
    "& canvas": {
      position: "absolute",
      inset: 0,
      width: "100%",
      height: "100%",
      pointerEvents: "none",
    },
  },
});
