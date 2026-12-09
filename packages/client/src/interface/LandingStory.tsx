import { For, Show, onCleanup, onMount } from "solid-js";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { styled } from "styled-system/jsx";

import desktopShot from "../../assets/web/landing/desktop-screenshot.png";
import streamVideo from "../../assets/web/landing/video-stream_gangioHD_Homepage.mp4?url";

/**
 * Everything the scroll story shows lives here, so images and text can be
 * swapped in one place (and later from the admin panel).
 */
export const STORY_PANELS: {
  eyebrow: string;
  title: string;
  body: string;
  media: { type: "image" | "video"; src: string };
  tint: string;
}[] = [
  {
    eyebrow: "Voice & video",
    title: "Hang out like you're in the same room",
    body: "Crystal clear voice, HD video and smooth screen sharing. Hop in, stream a game, watch something together or just talk.",
    media: { type: "video", src: streamVideo },
    tint: "124, 92, 255",
  },
  {
    eyebrow: "Servers",
    title: "Your server, your rules",
    body: "Channels, roles and permissions that make sense. Boost your favourite servers to unlock Server Tags, animated icons and more.",
    media: { type: "image", src: desktopShot },
    tint: "16, 185, 129",
  },
  {
    eyebrow: "Gang Shop",
    title: "Make your profile yours",
    body: "Earn Gang Coins just by hanging out, then spend them on avatar frames, glowing names and gifts for your friends.",
    media: { type: "image", src: "/assets/web/shop-hero.webp" },
    tint: "251, 191, 36",
  },
  {
    eyebrow: "Everywhere",
    title: "Always one click away",
    body: "Desktop, web and mobile. Your chats, servers and friends follow you wherever you go.",
    media: { type: "image", src: desktopShot },
    tint: "56, 189, 248",
  },
];

/** The big picture that opens up to full width at the end of the story */
export const STORY_REVEAL = {
  src: desktopShot,
  title: "Where your gang hangs out.",
  body: "Free, no ads, no tracking.",
};

/**
 * Scroll story for the landing page.
 * Panels stick and stack like cards: each new one slides over the last,
 * which shrinks and dims behind it. Media inside opens up as it arrives.
 * Then one image grows from a card to the full screen.
 */
export function LandingStory(props: { scroller: () => HTMLElement | undefined }) {
  let stack!: HTMLDivElement;
  let reveal!: HTMLDivElement;
  let revealMedia!: HTMLDivElement;
  let revealCopy!: HTMLDivElement;
  const triggers: ScrollTrigger[] = [];

  onMount(() => {
    gsap.registerPlugin(ScrollTrigger);
    const scroller = props.scroller();
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) return;

    // The stack is driven by where each panel really is on screen
    // (scroll triggers mis-measure sticky elements).
    const panels = [...stack.querySelectorAll<HTMLElement>("[data-panel]")];
    const parts = panels.map((slot) => ({
      slot,
      card: slot.firstElementChild as HTMLElement,
      media: slot.querySelector<HTMLElement>("[data-media]"),
      copy: slot.querySelector<HTMLElement>("[data-copy]"),
      orb: slot.querySelector<HTMLElement>("[data-orb]"),
    }));
    const clamp = (v: number) => Math.max(0, Math.min(1, v));
    const ease = (v: number) => 1 - Math.pow(1 - v, 3);

    let frame = 0;
    const update = () => {
      frame = 0;
      const vh = (scroller ?? document.documentElement).clientHeight || window.innerHeight;
      parts.forEach((p, i) => {
        const top = p.slot.getBoundingClientRect().top;
        const stickAt = parseFloat(getComputedStyle(p.slot).top) || 96;

        // arriving: 0 when it enters at the bottom, 1 when it sticks
        const enter = ease(clamp((vh - top) / Math.max(1, vh - stickAt)));
        p.slot.style.transform = `translateY(${(1 - enter) * 60}px) scale(${0.9 + enter * 0.1})`;
        if (p.media) {
          const inset = (1 - enter) * 14;
          p.media.style.clipPath = `inset(${inset}% ${inset}% ${inset}% ${inset}% round ${22 + (1 - enter) * 18}px)`;
          p.media.style.transform = `scale(${1 + (1 - enter) * 0.18})`;
        }
        if (p.copy) {
          const c = clamp((enter - 0.15) / 0.85);
          p.copy.style.transform = `translateY(${(1 - c) * 50}px)`;
          p.copy.style.opacity = String(0.2 + c * 0.8);
        }
        if (p.orb) p.orb.style.transform = `translateY(${(1 - enter) * 40 - enter * 30}%)`;

        // covered: the next panel climbing over this one shrinks and dims it
        const next = parts[i + 1];
        let cover = 0;
        if (next) {
          const nTop = next.slot.getBoundingClientRect().top;
          const nStick = parseFloat(getComputedStyle(next.slot).top) || 96;
          // start once the next panel is past the middle of the screen
          cover = clamp((vh * 0.6 - nTop) / Math.max(1, vh * 0.6 - nStick));
        }
        p.card.style.transform = `scale(${1 - cover * 0.08})`;
        p.card.style.filter = cover > 0 ? `brightness(${1 - cover * 0.45}) saturate(${1 - cover * 0.2})` : "";
      });
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    const target: HTMLElement | Window = scroller ?? window;
    target.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    update();
    onCleanup(() => {
      target.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      cancelAnimationFrame(frame);
    });

    // reveal: pinned while the picture grows from a card to the full screen
    const tl = gsap.timeline();
    tl.fromTo(
      revealMedia,
      { clipPath: "inset(22% 26% 22% 26% round 36px)", scale: 1.12 },
      { clipPath: "inset(0% 0% 0% 0% round 0px)", scale: 1, ease: "none" },
    ).fromTo(revealCopy, { opacity: 0, y: 40 }, { opacity: 1, y: 0, ease: "none" }, 0.55);
    triggers.push(
      ScrollTrigger.create({
        scroller,
        trigger: reveal,
        start: "top top",
        end: "+=120%",
        pin: true,
        scrub: 0.6,
        animation: tl,
      }),
    );

    ScrollTrigger.refresh();
  });

  onCleanup(() => triggers.forEach((t) => t.kill()));

  return (
    <>
      <Stack ref={stack}>
        <For each={STORY_PANELS}>
          {(p, i) => (
            <Slot data-panel style={{ "--i": i(), "--tint": p.tint }}>
              <Panel data-flip={i() % 2 ? "" : undefined}>
                <div class="orb" data-orb />
                <div class="copy" data-copy>
                  <span class="eyebrow">{p.eyebrow}</span>
                  <h3>{p.title}</h3>
                  <p>{p.body}</p>
                </div>
                <div class="media" data-media>
                  <Show when={p.media.type === "video"} fallback={<img src={p.media.src} alt="" loading="lazy" />}>
                    <video src={p.media.src} autoplay muted loop playsinline />
                  </Show>
                </div>
              </Panel>
            </Slot>
          )}
        </For>
      </Stack>

      <Reveal ref={reveal}>
        <div class="media" ref={revealMedia}>
          <img src={STORY_REVEAL.src} alt="" loading="lazy" />
          <div class="shade" />
        </div>
        <div class="copy" ref={revealCopy}>
          <h3>{STORY_REVEAL.title}</h3>
          <p>{STORY_REVEAL.body}</p>
        </div>
      </Reveal>
    </>
  );
}

const Stack = styled("section", {
  base: {
    position: "relative",
    maxWidth: "1180px",
    margin: "0 auto",
    padding: "40px 32px 120px",
    "@media (max-width: 768px)": { padding: "24px 16px 80px" },
  },
});

/** Each slot sticks a little lower than the last, so the stack shows its edges */
const Slot = styled("div", {
  base: {
    position: "sticky",
    top: "calc(96px + var(--i) * 18px)",
    height: "min(640px, 78vh)",
    marginBottom: "22vh",
    transformOrigin: "50% 0%",
    willChange: "transform",
    "&:last-child": { marginBottom: 0 },
    "& > *": { transformOrigin: "50% 0%", willChange: "transform, filter" },
    "@media (max-width: 768px)": { height: "auto", position: "relative", top: 0, marginBottom: "24px" },
  },
});

const Panel = styled("div", {
  base: {
    position: "relative",
    height: "100%",
    display: "grid",
    gridTemplateColumns: "0.9fr 1.1fr",
    alignItems: "center",
    gap: "40px",
    padding: "44px",
    overflow: "hidden",
    borderRadius: "36px",
    color: "#fff",
    background:
      "radial-gradient(70% 90% at 0% 100%, rgba(var(--tint), 0.35), transparent 60%), radial-gradient(60% 60% at 100% 0%, rgba(var(--tint), 0.18), transparent 70%), #0d0d14",
    boxShadow: "0 40px 90px -40px rgba(0, 0, 0, 0.55), inset 0 0 0 1px rgba(255, 255, 255, 0.08)",
    "&[data-flip]": { gridTemplateColumns: "1.1fr 0.9fr" },
    "&[data-flip] .copy": { order: 2 },
    "& .orb": {
      position: "absolute",
      width: "340px",
      height: "340px",
      right: "-90px",
      bottom: "-120px",
      borderRadius: "50%",
      background: "radial-gradient(circle at 35% 35%, rgba(var(--tint), 0.75), rgba(var(--tint), 0) 70%)",
      filter: "blur(30px)",
      pointerEvents: "none",
    },
    "&[data-flip] .orb": { right: "auto", left: "-90px" },
    "& .copy": { position: "relative", display: "flex", flexDirection: "column", gap: "14px" },
    "& .eyebrow": {
      alignSelf: "flex-start",
      padding: "5px 12px",
      borderRadius: "999px",
      fontSize: "12px",
      fontWeight: 800,
      letterSpacing: "0.12em",
      textTransform: "uppercase",
      color: "rgb(var(--tint))",
      background: "rgba(var(--tint), 0.14)",
      boxShadow: "inset 0 0 0 1px rgba(var(--tint), 0.35)",
    },
    "& h3": { margin: 0, fontSize: "clamp(1.9rem, 3.6vw, 3.1rem)", lineHeight: 1.04, fontWeight: 900, letterSpacing: "-0.03em" },
    "& p": { margin: 0, fontSize: "17px", lineHeight: 1.6, color: "rgba(255, 255, 255, 0.72)", maxWidth: "440px" },
    "& .media": {
      position: "relative",
      height: "100%",
      maxHeight: "480px",
      overflow: "hidden",
      borderRadius: "22px",
      boxShadow: "0 30px 60px -20px rgba(0, 0, 0, 0.6), 0 0 0 1px rgba(255, 255, 255, 0.08)",
      background: "#000",
    },
    "& .media img, & .media video": { width: "100%", height: "100%", objectFit: "cover", display: "block" },
    "@media (max-width: 900px)": {
      gridTemplateColumns: "1fr !important",
      padding: "28px",
      gap: "24px",
      borderRadius: "28px",
      "& .copy": { order: "0 !important" },
      "& .media": { height: "260px" },
    },
  },
});

const Reveal = styled("section", {
  base: {
    position: "relative",
    height: "100vh",
    overflow: "hidden",
    background: "#0a0a0a",
    "& .media": { position: "absolute", inset: 0, willChange: "clip-path, transform" },
    "& .media img": { width: "100%", height: "100%", objectFit: "cover", display: "block" },
    "& .shade": {
      position: "absolute",
      inset: 0,
      background: "linear-gradient(180deg, rgba(0,0,0,0) 35%, rgba(0,0,0,0.75) 100%)",
    },
    "& .copy": {
      position: "absolute",
      left: 0,
      right: 0,
      bottom: "10vh",
      textAlign: "center",
      color: "#fff",
      padding: "0 24px",
    },
    "& h3": { margin: 0, fontSize: "clamp(2.4rem, 6vw, 5.2rem)", fontWeight: 900, letterSpacing: "-0.035em", lineHeight: 1 },
    "& p": { margin: "14px 0 0", fontSize: "18px", color: "rgba(255, 255, 255, 0.75)" },
  },
});
