import { Show } from "solid-js";

import { Trans } from "@lingui-solid/solid/macro";
import { Channel } from "stoat.js";
import { styled } from "styled-system/jsx";

import { frameFor } from "@revolt/common/lib/gangio";
import { useModals } from "@revolt/modal";
import { useVoice } from "@revolt/rtc";
import { outgoing, redial } from "@revolt/rtc/ringing";

import { Avatar } from "../../../design/Avatar";
import { SolidIcon } from "../../../utils/SolidIcon";
import { RingingAvatar } from "./RingingAvatar";

/**
 * Shown in a direct call until the other person picks up
 */
export function CallingStage(props: { channel: Channel }) {
  const voice = useVoice();
  const { showError } = useModals();
  const person = () => props.channel.recipient;
  const ringing = () => outgoing()?.state === "ringing";

  return (
    <Wrap>
      <RingingAvatar active={ringing()} size={96}>
        <Avatar
          src={person()?.animatedAvatarURL}
          fallback={person()?.displayName ?? person()?.username}
          size={96}
          interactive={false}
          frame={person() ? frameFor(person()!.id) : undefined}
        />
      </RingingAvatar>
      <b>{person()?.displayName ?? person()?.username}</b>
      <Show
        when={ringing()}
        fallback={
          <>
            <span role="status"><Trans>No answer</Trans></span>
            <button
              type="button"
              onClick={() => {
                const channel = props.channel;
                void redial(() => voice.disconnect(), () => voice.connect(channel)).catch(showError);
              }}
            >
              <SolidIcon name="phone" size={16} />
              <Trans>Ring again</Trans>
            </button>
          </>
        }
      >
        <span role="status"><Trans>Ringing...</Trans></span>
      </Show>
    </Wrap>
  );
}

const Wrap = styled("div", {
  base: {
    position: "absolute",
    inset: 0,
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: "4px",
    color: "var(--md-sys-color-on-surface)",
    "& b": { marginTop: "18px", fontSize: "18px", fontWeight: 700 },
    "& span[role=status]": { fontSize: "13.5px", color: "var(--md-sys-color-on-surface-variant)" },
    "& button": {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      marginTop: "12px",
      height: "36px",
      padding: "0 16px",
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "13.5px",
      fontWeight: 600,
      color: "var(--md-sys-color-on-primary)",
      background: "var(--md-sys-color-primary)",
      _hover: { filter: "brightness(1.08)" },
    },
  },
});
