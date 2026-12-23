import { styled } from "styled-system/jsx";

import { ServerBoost } from "@revolt/app/interface/settings/server/Boost";
import { Dialog, DialogProps } from "@revolt/ui";

import { Modals } from "../types";

/**
 * Boost a server (opened from the server banner)
 */
export function ServerBoostModal(
  props: DialogProps & Modals & { type: "server_boost" },
) {
  return (
    <Dialog show={props.show} onClose={props.onClose} wide>
      <Box role="dialog" aria-modal="true" aria-label={props.server.name}>
        <ServerBoost server={props.server} onClose={props.onClose} />
      </Box>
    </Dialog>
  );
}

const Box = styled("div", {
  base: {
    width: "min(940px, 100vw - 24px)",
    maxHeight: "calc(100dvh - 40px)",
    overflowY: "auto",
    scrollbarWidth: "thin",
    scrollbarColor: "var(--md-sys-color-outline-variant) transparent",
    padding: "clamp(12px, 2.5vw, 20px)",
    borderRadius: "24px",
    background: "var(--md-sys-color-surface-container-low)",
    boxShadow: "0 24px 64px -16px rgba(0, 0, 0, 0.6)",
  },
});
