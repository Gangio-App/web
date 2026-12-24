import { defineConfig } from "@pandacss/dev";

export default defineConfig({
  // Whether to use css reset
  preflight: true,

  // Where to look for your css declarations
  include: ["./src/**/*.{js,jsx,ts,tsx}", "./components/**/*.{js,jsx,ts,tsx}"],

  // Files to exclude
  exclude: [],

  // Useful for theme customization
  theme: {
    extend: {
      keyframes: {
        gangioRailIn: {
          from: { transform: "scaleY(0)", opacity: 0 },
          to: { transform: "none", opacity: 1 },
        },
        voiceNoticeIn: {
          from: { opacity: 0, transform: "translate(-50%, 16px) scale(0.96)" },
          to: { opacity: 1, transform: "translate(-50%, 0)" },
        },
        tagOfferOut: {
          from: { opacity: 1, transform: "none" },
          to: { opacity: 0, transform: "translateY(8px) scale(0.96)" },
        },
        tagArtIn: {
          "0%": { opacity: 0, transform: "scale(0.6) rotate(-6deg)" },
          "100%": { opacity: 1, transform: "none" },
        },
        tagOfferIn: {
          from: { opacity: 0, transform: "translateY(10px) scale(0.94)" },
          to: { opacity: 1, transform: "none" },
        },
        gangioNoteIn: {
          from: { opacity: 0, transform: "translateY(-4px)" },
          to: { opacity: 1, transform: "none" },
        },
        gangioNameGlow: {
          "0%, 100%": { textShadow: "0 0 2px color-mix(in srgb, var(--nc) 70%, #fff), 0 0 6px var(--nc), 0 0 14px color-mix(in srgb, var(--nc) 80%, transparent), 0 0 26px color-mix(in srgb, var(--nc) 40%, transparent)" },
          "50%": { textShadow: "0 0 2px color-mix(in srgb, var(--nc) 70%, #fff), 0 0 10px var(--nc), 0 0 22px var(--nc), 0 0 42px color-mix(in srgb, var(--nc) 60%, transparent)" },
        },
        gangioDrop: {
          from: { opacity: 0, transform: "translateY(-6px) scale(0.98)" },
          to: { opacity: 1, transform: "none" },
        },
        gangioLava: {
          "0%, 100%": { transform: "translateY(0) scale(1.15, 0.9)" },
          "50%": { transform: "translateY(-19px) scale(0.8, 1.05)" },
        },
        gangioBob: {
          "0%, 100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-4px)" },
        },
        gangioBannerGlow: {
          "0%, 100%": { boxShadow: "inset 0 0 0 1.5px rgba(52, 211, 153, 0.55), inset 0 0 26px rgba(52, 211, 153, 0.22), 0 0 14px -2px rgba(52, 211, 153, 0.45)" },
          "50%": { boxShadow: "inset 0 0 0 1.5px rgba(110, 231, 183, 0.85), inset 0 0 38px rgba(52, 211, 153, 0.34), 0 0 22px 0 rgba(52, 211, 153, 0.6)" },
        },
        gangioBannerSweep: {
          "0%, 55%": { transform: "translateX(-130%) skewX(-18deg)" },
          "85%, 100%": { transform: "translateX(330%) skewX(-18deg)" },
        },
        gangioSheen: {
          "0%": { transform: "translateX(-120%) skewX(-20deg)" },
          "60%, 100%": { transform: "translateX(320%) skewX(-20deg)" },
        },
        gangioSuperParticle: {
          "0%": { opacity: 0, transform: "translate(-50%, -50%) scale(0.3)" },
          "15%": { opacity: 1 },
          "100%": { opacity: 0, transform: "translate(calc(-50% + var(--dx)), calc(-50% + var(--dy))) scale(var(--s, 1)) rotate(var(--r, 0deg))" },
        },
        gangioSuperFlash: {
          "0%": { opacity: 0.9, transform: "translate(-50%, -50%) scale(0.4)" },
          "100%": { opacity: 0, transform: "translate(-50%, -50%) scale(2.6)" },
        },
        gangioSuperSheen: {
          "0%": { backgroundPosition: "0% 50%" },
          "100%": { backgroundPosition: "200% 50%" },
        },
        gangioHeroDrift: {
          "0%": { transform: "scale(1.02) translate(0, 0)" },
          "100%": { transform: "scale(1.06) translate(-1%, 1%)" },
        },
        // Typing Vibes
        vibeBounce: { "0%, 100%": { transform: "translateY(0)" }, "50%": { transform: "translateY(-4px)" } },
        vibePulse: { "0%, 100%": { transform: "scale(1)", opacity: 1 }, "50%": { transform: "scale(1.22)", opacity: 0.8 } },
        vibeFloat: { "0%, 100%": { transform: "translateY(0) rotate(-4deg)" }, "50%": { transform: "translateY(-3px) rotate(4deg)" } },
        vibeSpin: { "0%": { transform: "rotate(0)" }, "100%": { transform: "rotate(360deg)" } },
        vibeShake: { "0%, 100%": { transform: "translateX(0)" }, "20%, 60%": { transform: "translateX(-2px) rotate(-6deg)" }, "40%, 80%": { transform: "translateX(2px) rotate(6deg)" } },
        vibeWave: { "0%, 100%": { transform: "translateY(0)" }, "25%": { transform: "translateY(-3px)" }, "75%": { transform: "translateY(2px)" } },
        vibePop: { "0%, 70%, 100%": { transform: "scale(1)" }, "80%": { transform: "scale(1.35)" }, "90%": { transform: "scale(0.9)" } },
        vibeRainbow: {
          "0%, 100%": { color: "#f472b6" },
          "20%": { color: "#fbbf24" },
          "40%": { color: "#34d399" },
          "60%": { color: "#38bdf8" },
          "80%": { color: "#a78bfa" },
        },
        gangioFadeUp: {
          "0%": { opacity: 0, transform: "translateY(8px)" },
          "100%": { opacity: 1, transform: "translateY(0)" },
        },
        gangioFlyIn: {
          "0%": { opacity: 0, transform: "translateX(-8px) scale(0.98)" },
          "100%": { opacity: 1, transform: "translateX(0) scale(1)" },
        },
        // small springy "pop" for menus, tooltips and dialogs
        gangioRoleShimmer: {
          "0%": { backgroundPosition: "0% 50%" },
          "100%": { backgroundPosition: "200% 50%" },
        },
        gangioMfaFade: {
          "0%": { opacity: 0, transform: "translateY(6px)" },
          "100%": { opacity: 1, transform: "translateY(0)" },
        },
        gangioFade: {
          from: { opacity: 0 },
        },
        // Genesis welcome: badge pop, light rays, rings, cards rising, ticks drawing
        gangioBadgePop: {
          "0%": { opacity: 0, transform: "scale(0.2) rotate(-25deg)" },
          "60%": { opacity: 1, transform: "scale(1.12) rotate(4deg)" },
          "80%": { transform: "scale(0.96) rotate(-1deg)" },
          "100%": { opacity: 1, transform: "scale(1) rotate(0)" },
        },
        // Genesis page: orbit of tier marks, twinkling stars, drifting light, falling coins, shine
        gangioHeroBreath: {
          from: { scale: "1" },
          to: { scale: "1.07" },
        },
        gangioShadowBreath: {
          "0%, 100%": { opacity: 0.55, transform: "scaleX(1)" },
          "50%": { opacity: 0.35, transform: "scaleX(0.85)" },
        },
        gangioHaloLeft: {
          to: { transform: "translateX(-50%)" },
        },
        gangioHaloRight: {
          to: { transform: "translateX(0)" },
        },
        gangioOrbit: {
          from: { transform: "rotate(0deg)" },
          to: { transform: "rotate(360deg)" },
        },
        gangioCounter: {
          from: { transform: "translate(-50%, -50%) rotate(0deg)" },
          to: { transform: "translate(-50%, -50%) rotate(-360deg)" },
        },
        gangioTwinkle: {
          "0%, 100%": { opacity: 0.15, transform: "scale(0.7)" },
          "50%": { opacity: 1, transform: "scale(1)" },
        },
        gangioBlob: {
          "0%, 100%": { transform: "translate(0, 0) scale(1)" },
          "33%": { transform: "translate(40px, -30px) scale(1.15)" },
          "66%": { transform: "translate(-30px, 20px) scale(0.9)" },
        },
        gangioCoinFall: {
          "0%": { transform: "translateY(-40px) rotate(0deg)", opacity: 0 },
          "15%": { opacity: 1 },
          "100%": { transform: "translateY(150px) rotate(240deg)", opacity: 0 },
        },
        gangioSweep: {
          "0%": { opacity: 1, transform: "translateX(0) skewX(-20deg)" },
          "100%": { opacity: 1, transform: "translateX(420%) skewX(-20deg)" },
        },
        gangioShine: {
          "0%, 70%": { transform: "translateX(-160%) skewX(-20deg)" },
          "100%": { transform: "translateX(260%) skewX(-20deg)" },
        },
        gangioFill: {
          from: { transform: "scaleX(0)" },
        },
        gangioRays: {
          from: { transform: "rotate(0deg)" },
          to: { transform: "rotate(360deg)" },
        },
        gangioRing: {
          "0%": { opacity: 0.7, transform: "scale(0.6)" },
          "100%": { opacity: 0, transform: "scale(2.4)" },
        },
        gangioRise: {
          "0%": { opacity: 0, transform: "translateY(18px) scale(0.97)" },
          "100%": { opacity: 1, transform: "translateY(0) scale(1)" },
        },
        gangioTick: {
          from: { strokeDashoffset: 24 },
          to: { strokeDashoffset: 0 },
        },
        gangioFloat: {
          "0%, 100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-6px)" },
        },
        gangioSpin: {
          to: { transform: "rotate(360deg)" },
        },
        gangioBarIn: {
          from: { transform: "scaleY(0)" },
        },
        gangioSegFill: {
          from: { transform: "scaleX(0)" },
        },
        gangioBlink: {
          "0%, 100%": { opacity: 1 },
          "50%": { opacity: 0.45 },
        },
        gangioReactIn: {
          "0%": { opacity: 0, transform: "scale(0.6)" },
          "100%": { opacity: 1, transform: "scale(1)" },
        },
        gangioEmojiPop: {
          "0%": { transform: "scale(1)" },
          "35%": { transform: "scale(1.4) rotate(-8deg)" },
          "65%": { transform: "scale(0.92) rotate(3deg)" },
          "100%": { transform: "scale(1)" },
        },
        gangioCountIn: {
          "0%": { opacity: 0, transform: "translateY(70%)" },
          "100%": { opacity: 1, transform: "translateY(0)" },
        },
        gangioCountInDown: {
          "0%": { opacity: 0, transform: "translateY(-70%)" },
          "100%": { opacity: 1, transform: "translateY(0)" },
        },
        gangioCountOut: {
          "0%": { opacity: 1, transform: "translateY(0)" },
          "100%": { opacity: 0, transform: "translateY(-70%)" },
        },
        gangioCountOutDown: {
          "0%": { opacity: 1, transform: "translateY(0)" },
          "100%": { opacity: 0, transform: "translateY(70%)" },
        },
        gangioMenuRise: {
          "0%": { opacity: 0, transform: "translateY(8px) scale(0.97)" },
          "100%": { opacity: 1, transform: "translateY(0) scale(1)" },
        },
        gangioPanelIn: {
          "0%": { opacity: 0, transform: "translateX(16px)" },
          "100%": { opacity: 1, transform: "translateX(0)" },
        },
        // tooltips and hover cards: quick pop with a touch of spring
        gangioTipPop: {
          "0%": { opacity: 0, transform: "scale(0.88)" },
          "55%": { opacity: 1, transform: "scale(1.025)" },
          "100%": { opacity: 1, transform: "scale(1)" },
        },
        // same, for cards centred with translateX(-50%)
        gangioTipPopCentered: {
          "0%": { opacity: 0, transform: "translateX(-50%) translateY(-4px) scale(0.9)" },
          "55%": { opacity: 1, transform: "translateX(-50%) translateY(0) scale(1.02)" },
          "100%": { opacity: 1, transform: "translateX(-50%) translateY(0) scale(1)" },
        },
        // the next picture in the viewer, from the side you are going to
        gangioHeroBreathe: {
          "0%, 100%": { transform: "scale(1, 1)" },
          "50%": { transform: "scale(1.008, 0.988)" },
        },
        gangioEmberRise: {
          "0%": { transform: "translate3d(0, 0, 0)", opacity: 0 },
          "12%": { opacity: 1 },
          "55%": { transform: "translate3d(34px, -210px, 0)", opacity: 0.9 },
          "100%": { transform: "translate3d(-22px, -430px, 0)", opacity: 0 },
        },
        gangioTurn: { to: { transform: "rotate(360deg)" } },
        gangioDrift: { to: { transform: "translate3d(-50%, 0, 0)" } },
        gangioRuneGlow: { "0%, 100%": { opacity: 0.65 }, "50%": { opacity: 1 } },
        gangioRavenFlap: { to: { backgroundPosition: "calc(800% / 7) 0" } },
        gangioRavenFly: {
          "0%": { transform: "translate3d(104%, 0, 0)" },
          "35%": { transform: "translate3d(66%, 26px, 0)" },
          "70%": { transform: "translate3d(24%, -14px, 0)" },
          "100%": { transform: "translate3d(-12%, 12px, 0)" },
        },
        gangioSnowFall: {
          "0%": { transform: "translate3d(0, 0, 0)" },
          "50%": { transform: "translate3d(-46px, 260px, 0)" },
          "100%": { transform: "translate3d(-30px, 540px, 0)" },
        },
        gangioPictureIn: {
          from: { opacity: 0, translate: "var(--from) 0" },
          to: { opacity: 1, translate: "0 0" },
        },
        gangioSettleIn: {
          "0%": { opacity: 0, transform: "scale(0.96)" },
          "100%": { opacity: 1, transform: "scale(1)" },
        },
        gangioPopIn: {
          "0%": { opacity: 0, transform: "scale(0.86)" },
          "60%": { opacity: 1, transform: "scale(1.03)" },
          "100%": { opacity: 1, transform: "scale(1)" },
        },
        gangioPop: {
          "0%": { transform: "scale(1)" },
          "40%": { transform: "scale(1.06)" },
          "100%": { transform: "scale(1)" },
        },
        gangioRing: {
          "0%": { opacity: 0.9, transform: "scale(0.85)" },
          "100%": { opacity: 0, transform: "scale(1.35)" },
        },
        gangioToastIn: {
          "0%": { opacity: 0, transform: "translate(-50%, 12px) scale(0.98)" },
          "100%": { opacity: 1, transform: "translate(-50%, 0) scale(1)" },
        },
        gangioSpinSlow: {
          "0%": { transform: "rotate(0deg)" },
          "100%": { transform: "rotate(360deg)" },
        },
        gangioShimmer: {
          "0%": { backgroundPosition: "0% 0" },
          "100%": { backgroundPosition: "-200% 0" },
        },
        gangioNeon: {
          "0%, 18%, 22%, 25%, 53%, 57%, 100%": { opacity: 1, textShadow: "0 0 2px #fff, 0 0 7px var(--nc), 0 0 16px var(--nc), 0 0 30px var(--nc)" },
          "20%, 24%, 55%": { opacity: 0.55, textShadow: "none" },
        },
        gangioFire: {
          "0%": { backgroundPosition: "0 0" },
          "100%": { backgroundPosition: "0 200%" },
        },
        materialPhysicsButtonSelect: {
          "0%": {
            paddingInline: "var(--padding-inline)",
          },
          "50%": {
            paddingInline: "calc(var(--padding-inline) + 8px)",
          },
          "100%": {
            paddingInline: "var(--padding-inline)",
          },
        },
        scrimFadeIn: {
          "0%": {
            background: "transparent",
          },
          "100%": {
            background: "var(--background)",
            backgroundSize: "cover",
            backgroundPosition: "center",
            backgroundRepeat: "no-repeat",
          },
        },
        slideIn: {
          "0%": {
            transform: "translateY(var(--translateY))",
          },
          "100%": {
            transform: "translateY(0px)",
          },
        },
        highlightMessage: {
          "0%": {
            background: "transparent",
          },
          "5%": {
            background: "var(--md-sys-color-primary-container)",
          },
          "95%": {
            background: "var(--md-sys-color-primary-container)",
          },
          "100%": {
            background: "transparent",
          },
        },
        skeletonShimmer: {
          "0%": {
            backgroundPosition: "200% 0",
          },
          "100%": {
            backgroundPosition: "-200% 0",
          },
        },
      },
    },
  },

  // The output directory for your css system
  outdir: "styled-system",

  // Enable jsx code gen
  jsxFramework: "solid",

  // Use template style
  // syntax: "template-literal",
});
