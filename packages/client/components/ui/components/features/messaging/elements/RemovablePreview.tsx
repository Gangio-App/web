import { JSX, Show, createSignal } from "solid-js";

import { useLingui } from "@lingui-solid/solid/macro";
import type { Message, MessageEmbed, WebsiteEmbed } from "stoat.js";
import { styled } from "styled-system/jsx";

import { canRemovePreviews, removePreviews } from "@revolt/common/lib/previews";
import { useModals } from "@revolt/modal";
import { useState } from "@revolt/state";
import { Symbol } from "@revolt/ui/components/utils/Symbol";
import { floating as attachFloating } from "@revolt/ui/directives";

/** A link preview with a button to take it off the message, for those who may */
export function RemovablePreview(props: { message: Message; embed: MessageEmbed; children: JSX.Element }) {
  const { t } = useLingui();
  const { showError } = useModals();
  const state = useState();
  const [busy, setBusy] = createSignal(false);
  // a GIF is the message itself, and without it only a bare link would stay
  const gif = () => {
    const e = props.embed as WebsiteEmbed;
    return e.type === "Website" && (e.specialContent?.type === "GIF" || !!e.originalUrl?.startsWith("https://tenor.com"));
  };
  const card = () => (props.embed.type === "Website" && !gif()) || props.embed.type === "Text";

  return (
    <Base data-card={card() ? "" : undefined}>
      {props.children}
      <Show when={props.embed.type !== "Text" && props.embed.type !== "None" && !gif() && canRemovePreviews(props.message)}>
        <button
          type="button"
          class="remove"
          aria-label={t`Remove preview`}
          ref={(el: HTMLElement) => attachFloating(el, () => ({ tooltip: { placement: "top", content: t`Remove preview` } }))}
          disabled={busy()}
          onClick={async (e) => {
            e.stopPropagation();
            setBusy(true);
            if (!(await removePreviews(state.auth.getSession()?.token, props.message, props.embed))) showError(new Error(t`Could not remove previews.`));
            setBusy(false);
          }}
        >
          <Symbol size={18}>close</Symbol>
        </button>
      </Show>
    </Base>
  );
}

const Base = styled("div", {
  base: {
    position: "relative",
    width: "fit-content",
    maxWidth: "100%",
    // as wide as the card itself, so the button stays in its corner
    "&[data-card]": { maxWidth: "min(100%, 420px)" },
    "&[data-card] > :first-child": { maxWidth: "100%" },
    "& > .remove": {
      position: "absolute",
      top: "8px",
      right: "8px",
      zIndex: 2,
      display: "grid",
      placeItems: "center",
      width: "28px",
      height: "28px",
      border: "none",
      borderRadius: "9px",
      cursor: "pointer",
      color: "#fff",
      background: "rgba(0, 0, 0, 0.55)",
      backdropFilter: "blur(6px)",
      opacity: 0,
      transition: "opacity 0.15s, background 0.15s, transform 0.12s",
      _hover: { background: "rgba(0, 0, 0, 0.8)" },
      "&:active": { transform: "scale(0.92)" },
      "&:disabled": { cursor: "default" },
    },
    "&:hover > .remove, & > .remove:focus-visible": { opacity: 1 },
  },
});
