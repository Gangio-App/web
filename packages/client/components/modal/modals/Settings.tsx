import { Show } from "solid-js";
import { Portal } from "solid-js/web";
import { Motion, Presence } from "solid-motionone";

import { css } from "styled-system/css";

import { Settings, SettingsConfigurations } from "@revolt/app";
import { DialogProps } from "@revolt/ui";

import { Modals } from "../types";

/**
 * Settings open as a floating window over the app (full screen on phones)
 */
export function SettingsModal(
  props: DialogProps & Modals & { type: "settings" },
) {
  // eslint-disable-next-line solid/reactivity
  const config = SettingsConfigurations[props.config];

  return (
    <Portal mount={document.getElementById("floating")!}>
      <div
        class={scrim}
        data-show={props.show ? "" : undefined}
        onClick={(e) => e.target === e.currentTarget && props.onClose?.()}
      >
        <Presence>
          <Show when={props?.show}>
            <Motion.div
              class={windowStyle}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95, transition: { duration: 0.14, easing: "ease-in" } }}
              transition={{ duration: 0.32, easing: [0.34, 1.4, 0.64, 1] }}
            >
              <Settings
                onClose={props.onClose}
                render={config.render}
                title={config.title}
                list={config.list}
                context={props.context as never}
                page={props.page}
              />
            </Motion.div>
          </Show>
        </Presence>
      </div>
    </Portal>
  );
}

const scrim = css({
  zIndex: 100,
  position: "fixed",
  inset: 0,
  display: "grid",
  placeItems: "center",
  pointerEvents: "none",
  background: "transparent",
  transition: "background 0.2s ease",
  "&[data-show]": {
    pointerEvents: "all",
    background: "rgba(0, 0, 0, 0.6)",
  },
});

const windowStyle = css({
  display: "flex",
  width: "min(1280px, calc(100vw - 80px))",
  height: "min(860px, calc(100vh - 80px))",
  overflow: "hidden",
  borderRadius: "16px",
  color: "var(--md-sys-color-on-surface)",
  background: "var(--md-sys-color-surface-container-highest)",
  boxShadow: "0 24px 64px rgba(0, 0, 0, 0.5), 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
  transformOrigin: "center",
  "@media (max-width: 768px)": {
    width: "100vw",
    // the part of the screen the browser's bars leave free
    height: "100dvh",
    borderRadius: 0,
  },
});
