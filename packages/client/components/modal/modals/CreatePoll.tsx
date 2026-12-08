import { For, Index, Show, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { createPoll } from "@revolt/common/lib/gangio";
import { useState } from "@revolt/state";
import { Dialog, DialogProps } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { Modals } from "../types";

const MAX_OPTIONS = 10;

/**
 * Ask a question with a live poll in the current channel
 */
export function CreatePollModal(
  props: DialogProps & Modals & { type: "create_poll" },
) {
  const { t } = useLingui();
  const state = useState();

  const [question, setQuestion] = createSignal("");
  const [options, setOptions] = createSignal(["", ""]);
  const [multi, setMulti] = createSignal(false);
  const [hours, setHours] = createSignal(24);
  const [error, setError] = createSignal<string>();
  const [sending, setSending] = createSignal(false);

  const durations = () => [
    { hours: 1, label: t`1 hour` },
    { hours: 24, label: t`1 day` },
    { hours: 72, label: t`3 days` },
    { hours: 168, label: t`1 week` },
    { hours: 0, label: t`No end` },
  ];

  const filled = () => options().map((o) => o.trim()).filter(Boolean);
  const valid = () => !!question().trim() && filled().length >= 2;

  const setOption = (i: number, value: string) =>
    setOptions((list) => list.map((o, j) => (j === i ? value : o)));
  const removeOption = (i: number) =>
    setOptions((list) => list.filter((_, j) => j !== i));
  const addOption = () =>
    setOptions((list) => (list.length < MAX_OPTIONS ? [...list, ""] : list));

  async function send() {
    setSending(true);
    setError();
    try {
      const poll = await createPoll(state.auth.getSession()?.token, {
        channel: props.channel.id,
        question: question().trim(),
        options: filled(),
        multi: multi(),
        hours: hours(),
      });
      await props.channel.sendMessage({ content: `gangio:poll/${poll.id}` });
    } catch (e) {
      setError((e as Error).message);
      throw e;
    } finally {
      setSending(false);
    }
  }

  return (
    <Dialog
      show={props.show}
      onClose={props.onClose}
      title={t`Create a poll`}
      minWidth={460}
      actions={[
        { text: <Trans>Cancel</Trans> },
        {
          text: <Trans>Post poll</Trans>,
          onClick: send,
          isDisabled: !valid() || sending(),
        },
      ]}
    >
      <Wrap>
        <Field>
          <span class="label">
            <Trans>Question</Trans>
          </span>
          <input
            class="question"
            maxLength={300}
            value={question()}
            placeholder={t`What do you want to ask?`}
            onInput={(e) => setQuestion(e.currentTarget.value)}
          />
        </Field>

        <Field>
          <span class="label">
            <Trans>Answers</Trans>
          </span>
          <Answers>
            <Index each={options()}>
              {(option, i) => {
                const n = i + 1;
                return (
                <Answer>
                  <span class="mark" data-multi={multi() ? "" : undefined} />
                  <input
                    maxLength={80}
                    value={option()}
                    placeholder={t`Answer ${n}`}
                    onInput={(e) => setOption(i, e.currentTarget.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && i === options().length - 1) {
                        e.preventDefault();
                        addOption();
                      }
                    }}
                  />
                  <Show when={options().length > 2}>
                    <button class="remove" aria-label={t`Remove`} onClick={() => removeOption(i)}>
                      <Symbol size={18}>close</Symbol>
                    </button>
                  </Show>
                </Answer>
                );
              }}
            </Index>
            <Show when={options().length < MAX_OPTIONS}>
              <AddAnswer onClick={addOption}>
                <Symbol size={18}>add</Symbol>
                <Trans>Add an answer</Trans>
              </AddAnswer>
            </Show>
          </Answers>
        </Field>

        <Field>
          <span class="label">
            <Trans>Duration</Trans>
          </span>
          <Chips>
            <For each={durations()}>
              {(d) => (
                <Chip data-active={hours() === d.hours ? "" : undefined} onClick={() => setHours(d.hours)}>
                  {d.label}
                </Chip>
              )}
            </For>
          </Chips>
        </Field>

        <Toggle>
          <input type="checkbox" checked={multi()} onChange={(e) => setMulti(e.currentTarget.checked)} />
          <span class="track" />
          <span>
            <Trans>Allow multiple answers</Trans>
          </span>
        </Toggle>

        <Show when={error()}>
          <ErrorText>{error()}</ErrorText>
        </Show>
      </Wrap>
    </Dialog>
  );
}

const Wrap = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "16px", color: "var(--md-sys-color-on-surface)" },
});

const inputBase = {
  width: "100%",
  minWidth: 0,
  border: "none",
  outline: "none",
  color: "inherit",
  font: "inherit",
  borderRadius: "12px",
  background: "var(--md-sys-color-surface-container-high)",
  boxShadow: "inset 0 0 0 1.5px transparent",
  transition: "box-shadow 0.15s",
  _focus: { boxShadow: "inset 0 0 0 1.5px #7c5cff" },
} as const;

const Field = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    "& .label": {
      fontSize: "12px",
      fontWeight: 700,
      letterSpacing: "0.04em",
      textTransform: "uppercase",
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& .question": { ...inputBase, padding: "12px 14px", fontSize: "16px", fontWeight: 600 },
  },
});

const Answers = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "6px", maxHeight: "300px", overflowY: "auto" },
});

const Answer = styled("div", {
  base: {
    position: "relative",
    display: "flex",
    alignItems: "center",
    "& .mark": {
      position: "absolute",
      insetInlineStart: "13px",
      width: "14px",
      height: "14px",
      borderRadius: "50%",
      border: "2px solid var(--md-sys-color-outline)",
      pointerEvents: "none",
    },
    "& .mark[data-multi]": { borderRadius: "4px" },
    "& input": { ...inputBase, padding: "10px 38px 10px 36px", fontSize: "14px" },
    "& .remove": {
      position: "absolute",
      insetInlineEnd: "6px",
      display: "grid",
      placeItems: "center",
      width: "26px",
      height: "26px",
      borderRadius: "50%",
      border: "none",
      cursor: "pointer",
      color: "var(--md-sys-color-outline)",
      background: "transparent",
      _hover: { color: "var(--md-sys-color-on-surface)", background: "var(--md-sys-color-surface-container-highest)" },
    },
  },
});

const AddAnswer = styled("button", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    padding: "9px 12px",
    borderRadius: "12px",
    border: "1.5px dashed color-mix(in srgb, var(--md-sys-color-outline) 60%, transparent)",
    cursor: "pointer",
    font: "inherit",
    fontSize: "13px",
    fontWeight: 600,
    color: "var(--md-sys-color-on-surface-variant)",
    background: "transparent",
    _hover: { color: "var(--md-sys-color-on-surface)", borderColor: "#7c5cff" },
  },
});

const Chips = styled("div", {
  base: { display: "flex", gap: "8px", flexWrap: "wrap" },
});

const Chip = styled("button", {
  base: {
    padding: "6px 14px",
    borderRadius: "999px",
    border: "none",
    cursor: "pointer",
    fontWeight: 700,
    fontSize: "13px",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container-high)",
    _hover: { filter: "brightness(1.15)" },
    "&[data-active]": { color: "#fff", background: "#7c5cff" },
  },
});

const Toggle = styled("label", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    cursor: "pointer",
    fontSize: "14px",
    fontWeight: 600,
    userSelect: "none",
    "& input": { position: "absolute", opacity: 0, pointerEvents: "none" },
    "& .track": {
      position: "relative",
      flexShrink: 0,
      width: "36px",
      height: "20px",
      borderRadius: "999px",
      background: "var(--md-sys-color-surface-container-highest)",
      transition: "background 0.2s",
    },
    "& .track::after": {
      content: '""',
      position: "absolute",
      top: "3px",
      left: "3px",
      width: "14px",
      height: "14px",
      borderRadius: "50%",
      background: "#fff",
      transition: "transform 0.2s",
    },
    "& input:checked + .track": { background: "#7c5cff" },
    "& input:checked + .track::after": { transform: "translateX(16px)" },
    "& input:focus-visible + .track": { outline: "2px solid #7c5cff", outlineOffset: "2px" },
  },
});

const ErrorText = styled("div", {
  base: { fontSize: "13px", fontWeight: 600, color: "var(--md-sys-color-error)" },
});
