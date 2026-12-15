import { Accessor, Show } from "solid-js";

import { Trans } from "@lingui-solid/solid/macro";
import { css } from "styled-system/css";
import { styled } from "styled-system/jsx";
import { decodeTime } from "ulid";

import { useTime } from "@revolt/i18n";
import { iconSize } from "@revolt/ui/components/utils";

import MdClose from "@material-design-icons/svg/filled/close.svg?component-solid";

import { FloatingIndicator } from "./FloatingIndicator";

interface Props {
  /**
   * The last Id of the message the user read
   */
  lastId: Accessor<string | undefined>;

  /**
   * How many new messages there are (0 when unknown)
   */
  count?: number;

  /**
   * Jump back to the last message
   */
  jumpBack: () => void;

  /**
   * Dismiss the message
   */
  dismiss: () => void;
}

/**
 * Component indicating to user there were new messages in chat
 */
export function NewMessages(props: Props) {
  // TODO: hook escape button

  const dayjs = useTime();

  /** A fixed time ("14:32", or "Dec 14, 14:32" on another day) so the bar never changes while you read */
  const since = () => {
    const at = dayjs(decodeTime(props.lastId()!));
    return at.isSame(dayjs(), "day") ? at.format("HH:mm") : at.format("MMM D, HH:mm");
  };

  /**
   * Remove the message
   */
  function onCancel(e: MouseEvent) {
    e.stopPropagation();
    props.dismiss();
  }

  return (
    <Show when={props.lastId()}>
      <FloatingIndicator position="top" onClick={props.jumpBack}>
        <span class="dot" />
        <span class={css({ flexGrow: 1 })}>
          <Show
            when={props.count}
            fallback={<Trans>New messages since {since()}</Trans>}
          >
            <Trans>
              {props.count} new messages since {since()}
            </Trans>
          </Show>
        </span>
        <CancelIcon onClick={onCancel} aria-label="Mark as read">
          <span class="action">
            <Trans>Mark as read</Trans>
          </span>
          <MdClose {...iconSize(14)} />
        </CancelIcon>
      </FloatingIndicator>
    </Show>
  );
}

const CancelIcon = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "4px",
    height: "26px",
    padding: "0 6px 0 8px",
    borderRadius: "8px",
    flexShrink: 0,
    "&:hover": {
      backgroundColor:
        "color-mix(in srgb, var(--md-sys-color-on-surface) 10%, transparent)",
    },
  },
});
