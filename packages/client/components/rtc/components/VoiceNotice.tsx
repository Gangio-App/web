import { Show, createSignal } from "solid-js";
import { Portal } from "solid-js/web";

import { styled } from "styled-system/jsx";

import { Symbol } from "@revolt/ui/components/utils/Symbol";

const [notice, setNotice] = createSignal<{ icon: string; text: string; key: number }>();
let timer: ReturnType<typeof setTimeout> | undefined;

/**
 * Show a short notice about your voice connection ("You were moved to Lounge")
 */
export function showVoiceNotice(icon: string, text: string) {
  setNotice({ icon, text, key: Date.now() });
  clearTimeout(timer);
  timer = setTimeout(() => setNotice(undefined), 4500);
}

/**
 * Where voice notices appear: a pill at the bottom of the screen
 */
export function VoiceNoticeHost() {
  return (
    <Show when={notice()} keyed>
      {(n) => (
        <Portal>
          <Pill role="status" onClick={() => setNotice(undefined)}>
            <span class="icon">
              <Symbol size={18}>{n.icon}</Symbol>
            </span>
            {n.text}
          </Pill>
        </Portal>
      )}
    </Show>
  );
}

const Pill = styled("div", {
  base: {
    position: "fixed",
    left: "50%",
    bottom: "28px",
    zIndex: 100,
    display: "flex",
    alignItems: "center",
    gap: "10px",
    maxWidth: "min(480px, calc(100vw - 32px))",
    padding: "8px 18px 8px 8px",
    borderRadius: "999px",
    cursor: "pointer",
    fontSize: "14px",
    fontWeight: 600,
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container-high)",
    boxShadow: "0 12px 32px -8px rgba(0,0,0,0.5), inset 0 0 0 1px rgba(255,255,255,0.05)",
    transform: "translateX(-50%)",
    animation: "voiceNoticeIn 0.35s cubic-bezier(.34,1.56,.64,1)",

    "& .icon": {
      display: "grid",
      placeItems: "center",
      width: "30px",
      height: "30px",
      flexShrink: 0,
      borderRadius: "50%",
      color: "var(--md-sys-color-on-primary)",
      background: "var(--md-sys-color-primary)",
    },
  },
});
