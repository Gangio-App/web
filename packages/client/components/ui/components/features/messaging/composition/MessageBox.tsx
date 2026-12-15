import { BiRegularBlock } from "solid-icons/bi";
import { Accessor, JSX, Match, Show, Switch, onMount } from "solid-js";

import { Trans } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { Row } from "@revolt/ui";
import { AutoCompleteSearchSpace } from "@revolt/ui/components/utils/autoComplete";

import { TextEditor2 } from "../../texteditor/TextEditor2";

interface Props {
  /**
   * Initial content
   */
  initialValue: readonly [string];

  /**
   * Node replacement
   */
  nodeReplacement?: readonly [string | "_focus"];

  /**
   * Text content
   */
  content: string;

  /**
   * Handle event to send message
   */
  onSendMessage: () => void;

  /**
   * Handle event when user is typing
   */
  onTyping: () => void;

  /**
   * Handle event when user wants to edit the last message in chat
   */
  onEditLastMessage: () => void;

  /**
   * Update text content
   * @param v New content
   */
  setContent: (v: string) => void;

  /**
   * Actions to the left of the message box
   */
  actionsStart: JSX.Element;

  /**
   * Actions to the right of the message box
   */
  actionsEnd: JSX.Element;

  /**
   * Elements appended after the message box row
   */
  actionsAppend: JSX.Element;

  /**
   * Whether there are elements appended after the message box row
   */
  hasActionsAppend: boolean;

  /**
   * Placeholder in message box
   */
  placeholder: string;

  /**
   * Whether sending messages is allowed
   */
  sendingAllowed: boolean;

  /**
   * Set while we're timed out in this server
   */
  timedOutUntil?: Date;

  /**
   * Auto complete config
   */
  autoCompleteSearchSpace?: Accessor<AutoCompleteSearchSpace>;

  /**
   * Slow mode delay in seconds
   */
  slowMode?: number;

  /**
   * Current slow mode cooldown in seconds
   */
  slowModeCooldown?: number;

  /**
   * Update the current draft selection
   *
   * @deprecated have to hook into ProseMirror instance now!
   */
  updateDraftSelection?: (start: number, end: number) => void;
}

/**
 * Message box container
 */
const Base = styled("div", {
  base: {
    flexGrow: 1,
    minWidth: 0,
    minHeight: "52px",

    display: "flex",
    alignItems: "flex-end",
    gap: "2px",
    paddingInline: "6px 8px",
    paddingBlock: "6px",
    borderRadius: "16px",

    background: "var(--md-sys-color-surface-container-high)",
    color: "var(--md-sys-color-on-surface)",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 7%, transparent)",
    transition: "box-shadow 0.18s, background 0.18s",

    // typing: the edge picks up the accent
    "&:focus-within": {
      boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-primary) 55%, transparent)",
    },

    // icons sit quiet until you reach for them
    "& button": {
      color: "var(--md-sys-color-on-surface-variant)",
      transition: "color 0.15s, background 0.15s, transform 0.12s",
    },
    "& button:hover": { color: "var(--md-sys-color-on-surface)" },
    "& button:active": { transform: "scale(0.92)" },

    // the attach button is a round one at the start
    "& > div:first-child button": {
      width: "32px",
      height: "32px",
      minWidth: "32px",
      borderRadius: "50%",
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-highest)",
    },
    "& > div:first-child button:hover": {
      color: "var(--md-sys-color-on-primary)",
      background: "var(--md-sys-color-primary)",
    },
  },
  variants: {
    hasActionsAppend: {
      true: {},
      false: {},
    },
  },
  defaultVariants: {
    hasActionsAppend: false,
  },
});

const Parent = styled("div", {
  base: {
    flexGrow: 1,
    flexShrink: 0,

    display: "flex",
    alignItems: "flex-end",
    gap: "8px",
    margin: "0 0 var(--gap-md) 0",
    maxHeight: "var(--layout-height-message-box)",

    // the send button matches the box
    "& > :not(:first-child) button, & > button:not(:first-child)": {
      width: "52px",
      height: "52px",
      borderRadius: "16px",
    },
  },
});

/**
 * Blocked message
 */
const Blocked = styled(Row, {
  base: {
    flexGrow: 1,
    fontSize: "14px",
    userSelect: "none",
    padding: "var(--gap-md)",
  },
});

/**
 * Specific-width icon container
 */
export const InlineIcon = styled("div", {
  base: {
    flexShrink: 0,
    display: "flex",
    // stays on the last line while a long message grows the box
    alignItems: "flex-end",
    alignSelf: "stretch",
    justifyContent: "center",
  },
  variants: {
    size: {
      short: {
        width: "14px",
      },
      normal: {
        width: "38px",
      },
      wide: {
        width: "46px",
      },
    },
  },
});

/**
 * Message box
 */
export function MessageBox(props: Props) {
  // props.updateDraftSelection?.(
  //   event.currentTarget.selectionStart,
  //   event.currentTarget.selectionEnd,
  // );

  /**
   * Set initial draft selection
   */
  onMount(() =>
    props.updateDraftSelection?.(props.content.length, props.content.length),
  );

  return (
    <Parent>
      <Base hasActionsAppend={props.hasActionsAppend}>
        <Switch fallback={props.actionsStart}>
          <Match when={!props.sendingAllowed || (props.slowModeCooldown !== undefined && props.slowModeCooldown > 0)}>
            <InlineIcon size="wide">
              <Blocked>
                <BiRegularBlock size={24} />
              </Blocked>
            </InlineIcon>
          </Match>
        </Switch>
        <Switch
          fallback={
            <>
              <TextEditor2
                placeholder={props.placeholder}
                initialValue={props.initialValue}
                nodeReplacement={props.nodeReplacement}
                onChange={props.setContent}
                onComplete={props.onSendMessage}
                onTyping={props.onTyping}
                onPreviousContext={props.onEditLastMessage}
                autoCompleteSearchSpace={props.autoCompleteSearchSpace}
              />
              <Show when={props.sendingAllowed && (!props.slowModeCooldown || props.slowModeCooldown <= 0)}>
                {props.actionsEnd}
              </Show>
            </>
          }
        >
          <Match when={props.timedOutUntil}>
            <Blocked align>
              <Trans>
                You're timed out. You can talk again at{" "}
                {props.timedOutUntil!.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}.
              </Trans>
            </Blocked>
          </Match>
          <Match when={!props.sendingAllowed}>
            <Blocked align>
              <Trans>
                You don't have permission to send messages in this channel.
              </Trans>
            </Blocked>
          </Match>
          <Match when={props.slowModeCooldown !== undefined && props.slowModeCooldown > 0}>
            <Blocked align>
              <Trans>
                Slowmode is enabled. You can send another message in {props.slowModeCooldown} seconds.
              </Trans>
            </Blocked>
          </Match>
          <Match when={props.slowMode !== undefined && props.slowMode > 0}>
            <TextEditor2
              placeholder={props.placeholder}
              initialValue={props.initialValue}
              nodeReplacement={props.nodeReplacement}
              onChange={props.setContent}
              onComplete={props.onSendMessage}
              onTyping={props.onTyping}
              onPreviousContext={props.onEditLastMessage}
              autoCompleteSearchSpace={props.autoCompleteSearchSpace}
            />
            <Show when={props.sendingAllowed && (!props.slowModeCooldown || props.slowModeCooldown <= 0)}>
              <div style={{ "align-content": "center", "margin-left": "auto", "padding-right": "10px", "font-size": "12px", opacity: 0.6 }}>
                <Trans>Slowmode is active</Trans>
              </div>
              {props.actionsEnd}
            </Show>
          </Match>
        </Switch>
      </Base>
      <Show when={props.sendingAllowed && (!props.slowModeCooldown || props.slowModeCooldown <= 0)}>
        {props.actionsAppend}
      </Show>
    </Parent>
  );
}

MessageBox.InlineIcon = InlineIcon;
