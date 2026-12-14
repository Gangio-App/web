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
