import { SelectedTheme } from "@revolt/state/stores/Theme";

/**
 * Generate Stoat for Web variables
 * @param theme Theme
 * @returns CSS Variables
 */
export function createStoatWebVariables(theme: SelectedTheme) {
  const branded = theme.accent.toLowerCase() === "#7c5cff" && theme.contrast === 0 && theme.variant === "tonal_spot";
  return {
    "--gangio-action": branded ? "#7049ed" : "var(--md-sys-color-primary)",
    "--gangio-on-action": branded ? "#ffffff" : "var(--md-sys-color-on-primary)",
    "--gangio-voice-ok": theme.darkMode ? "#36d9a1" : "#07694e",
    // helper variables
    "--unset-fg": "var(--md-sys-color-on-surface-variant)",
    "--unset-bg": "var(--md-sys-color-surface-container-high)",

    // message size
    "--message-size": `${theme.messageSize}px`,
    "--message-group-spacing": `${theme.messageGroupSpacing}px`,

    // emoji size
    "--emoji-size": "1.4em",
    "--emoji-size-medium": "48px",
    "--emoji-size-large": "96px",

    // effects
    "--effects-blur-md": theme.blur ? "blur(20px)" : "unset",
    "--effects-invert-black": theme.darkMode ? "invert(100%)" : "invert(0%)",
    "--effects-invert-light": theme.darkMode ? "invert(0%)" : "invert(1000%)",

    // transitions
    // one timing and one settle curve for every hover and movement
    "--transitions-fast": ".15s cubic-bezier(.23, 1, .32, 1)",
    "--transitions-medium": ".2s cubic-bezier(.23, 1, .32, 1)",
    "--ease-settle": "cubic-bezier(.23, 1, .32, 1)",

    // flat shell: panels sit edge to edge, split by one thin line
    "--gangio-divider":
      "color-mix(in srgb, var(--md-sys-color-outline-variant) 55%, transparent)",
    "--gangio-header-height": "54px",

    "--gangio-row-hover": theme.darkMode ? "rgb(255 255 255 / 5%)" : "rgb(0 0 0 / 5%)",
    "--gangio-row-selected": theme.darkMode ? "rgb(255 255 255 / 8.5%)" : "rgb(0 0 0 / 9%)",
    "--gangio-nav-label": "color-mix(in srgb, var(--md-sys-color-on-surface-variant) 72%, var(--md-sys-color-outline))",
    "--gangio-chat": theme.darkMode ? "var(--md-sys-color-surface-container)" : "var(--md-sys-color-surface)",
    "--gangio-control": "color-mix(in srgb, var(--md-sys-color-on-surface) 7%, transparent)",

    // brand
    "--brand-presence-online": "#3ABF7E",
    "--brand-presence-idle": "#F39F00",
    "--brand-presence-busy": "#F84848",
    "--brand-presence-focus": "#4799F0",
    "--brand-presence-invisible": "#A5A5A5",

    // font
    "--fonts-primary": `"${theme.interfaceFont}", "Inter", sans-serif`,
    "--fonts-monospace": `"${theme.monospaceFont}", "Jetbrains Mono", sans-serif`,

    // load constants
    ...reduceWithPrefix(themeConstants.borderRadius, "--borderRadius-"),
    ...reduceWithPrefix(themeConstants.gap, "--gap-"),
    ...reduceWithPrefix(themeConstants.layout, "--layout-"),
  };
}

/**
 * Add prefix to all keys in an object
 * @param object Object
 * @param prefix Prefix
 * @returns New object
 */
function reduceWithPrefix(object: Record<string, string>, prefix: string) {
  return Object.entries(object).reduce(
    (d, [k, v]) => ({ ...d, [`${prefix}${k}`]: v }),
    {},
  );
}

const themeConstants = {
  borderRadius: {
    // Material 3 Expressive ten-level shape scale
    // https://m3.material.io/styles/shape/corner-radius-scale
    none: "0px",
    xs: "4px",
    sm: "8px",
    md: "12px",
    lg: "16px",
    li: "20px",
    xl: "28px",
    xli: "32px",
    xxl: "48px",
    full: "calc(infinity * 1px)",
    circle: "100%",
  },
  /**
   * @deprecated decide this at a component level
   */
  gap: {
    none: "0",
    xxs: "1px",
    xs: "2px",
    s: "6px",
    sm: "4px",
    md: "8px",
    l: "12px",
    lg: "15px",
    x: "28px",
    xl: "32px",
    xxl: "64px",
  },
  layout: {
    "width-channel-sidebar": "264px",
    "width-user-context-menu-truncate": "300px",
    "height-message-box": "32vh",
  },
};
