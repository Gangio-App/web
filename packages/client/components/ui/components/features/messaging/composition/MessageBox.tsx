import { BiRegularBlock } from "solid-icons/bi";
import { Accessor, JSX, Match, Show, Switch, onMount } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { Row } from "@revolt/ui";
import { AutoCompleteSearchSpace } from "@revolt/ui/components/utils/autoComplete";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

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
   * Shown instead of the text box, e.g. the voice recorder
   */
  replaceEditor?: JSX.Element;

  /**
   * A short note over the box (an error from the recorder)
   */
  notice?: string;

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
    borderRadius: "12px",

    background: "var(--md-sys-color-surface-container-high)",
    color: "var(--md-sys-color-on-surface)",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 7%, transparent)",
    transition: "box-shadow 0.18s, background 0.18s",

    // typing: the edge picks up the accent
    "&:focus-within": {
      boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 24%, transparent)",
    },

    // icons sit quiet until you reach for them
    "& button": {
      color: "var(--md-sys-color-on-surface-variant)",
      transition: "color 0.15s, background 0.15s, transform 0.12s",
    },
    "& button:hover": { color: "var(--md-sys-color-on-surface)" },
    "& button:active": { transform: "scale(0.92)" },

    // icons on the right: quiet squares that light up under the pointer
    "& :is(button):not([role=menuitem], [role=menu] *)": {
      borderRadius: "10px",
    },
    "& button:not([role=menuitem], [role=menu] *):hover:not(:disabled)": {
      background: "var(--md-sys-color-surface-container-highest)",
    },

    // the + at the start is a soft square
    "& .plus > button": {
      width: "36px",
      height: "36px",
      minWidth: "36px",
      borderRadius: "10px",
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-highest)",
    },
    "& .plus > button:hover": {
      background: "color-mix(in srgb, var(--md-sys-color-on-surface) 14%, var(--md-sys-color-surface-container-highest))",
    },

    // the send button lives in the box, violet once there's something to send
    "& .send[data-ready] button": { color: "var(--md-sys-color-on-primary)", background: "var(--md-sys-color-primary)" },
    "& .send[data-ready] button:hover": { background: "var(--md-sys-color-primary)", filter: "brightness(1.06)" },

    "& .slow": {
      alignSelf: "center",
      display: "inline-flex",
      alignItems: "center",
      gap: "4px",
      flexShrink: 0,
      height: "26px",
      marginInline: "4px",
      padding: "0 9px",
      borderRadius: "999px",
      fontSize: "12px",
      fontWeight: 700,
      whiteSpace: "nowrap",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "var(--md-sys-color-surface-container-highest)",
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

    position: "relative",
    "& .notice": {
      position: "absolute",
      left: "12px",
      bottom: "calc(100% + 6px)",
      padding: "6px 10px",
      borderRadius: "10px",
      fontSize: "13px",
      fontWeight: 600,
      color: "#fff",
      background: "#e5484d",
      animation: "gangioFadeUp 0.18s ease-out",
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
  const { t } = useLingui();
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
      <Show when={props.notice}>
        <span class="notice">{props.notice}</span>
      </Show>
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
            <Show when={!props.replaceEditor} fallback={props.replaceEditor}>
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
            </Show>
          }
        >
          <Match when={props.replaceEditor}>{props.replaceEditor}</Match>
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
              <span
                class="slow"
                use:floating={{
                  tooltip: {
                    placement: "top",
                    content: t`Slowmode is on: one message every ${props.slowMode} seconds`,
                  },
                }}
              >
                <Symbol size={15}>hourglass_top</Symbol>
                {props.slowMode}s
              </span>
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
