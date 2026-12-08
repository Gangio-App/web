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
        gangioNameGlow: {
          "0%, 100%": { textShadow: "0 0 2px color-mix(in srgb, var(--nc) 70%, #fff), 0 0 6px var(--nc), 0 0 14px color-mix(in srgb, var(--nc) 80%, transparent), 0 0 26px color-mix(in srgb, var(--nc) 40%, transparent)" },
          "50%": { textShadow: "0 0 2px color-mix(in srgb, var(--nc) 70%, #fff), 0 0 10px var(--nc), 0 0 22px var(--nc), 0 0 42px color-mix(in srgb, var(--nc) 60%, transparent)" },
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
