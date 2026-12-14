import { For, Show, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { createCapsule } from "@revolt/common/lib/capsules";
import { useState } from "@revolt/state";
import { Dialog, DialogProps } from "@revolt/ui";

import { Modals } from "../types";

/** yyyy-MM-ddTHH:mm in local time, for <input type="datetime-local"> */
const localInput = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

/**
 * Write a message that opens later: people see a locked card with a countdown
 */
export function CreateCapsuleModal(props: DialogProps & Modals & { type: "create_capsule" }) {
  const { t } = useLingui();
  const state = useState();

  const [text, setText] = createSignal("");
  const [when, setWhen] = createSignal(localInput(new Date(Date.now() + 86400e3)));
  const [error, setError] = createSignal<string>();
  const [sending, setSending] = createSignal(false);

  const presets = () => [
    { label: t`1 hour`, ms: 3600e3 },
    { label: t`Tomorrow`, ms: 86400e3 },
    { label: t`1 week`, ms: 7 * 86400e3 },
    { label: t`1 month`, ms: 30 * 86400e3 },
    { label: t`1 year`, ms: 365 * 86400e3 },
  ];

  const unlockAt = () => new Date(when());
  const valid = () =>
    !!text().trim() && !isNaN(unlockAt().getTime()) && unlockAt().getTime() > Date.now() + 60e3;

  async function send() {
    setSending(true);
    setError();
    try {
      const capsule = await createCapsule(state.auth.getSession()?.token, props.channel.id, text().trim(), unlockAt());
      await props.channel.sendMessage({ content: `gangio:capsule/${capsule.id}` });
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
      title={t`Time capsule`}
      minWidth={440}
      actions={[
        { text: <Trans>Cancel</Trans> },
        { text: <Trans>Seal capsule</Trans>, onClick: send, isDisabled: !valid() || sending() },
      ]}
    >
      <Wrap>
        <p class="lead">
          <Trans>Everyone sees a locked card with a countdown. The message opens at the time you pick.</Trans>
        </p>
        <textarea
          maxLength={2000}
          rows={4}
          value={text()}
          placeholder={t`A prediction, a promise, a surprise…`}
          onInput={(e) => setText(e.currentTarget.value)}
        />
        <span class="label">
          <Trans>Opens</Trans>
        </span>
        <div class="chips">
          <For each={presets()}>
            {(p) => (
              <button type="button" onClick={() => setWhen(localInput(new Date(Date.now() + p.ms)))}>
                {p.label}
              </button>
            )}
          </For>
        </div>
        <input
          type="datetime-local"
          value={when()}
          min={localInput(new Date(Date.now() + 120e3))}
          onInput={(e) => setWhen(e.currentTarget.value)}
        />
        <Show when={error()}>
          <span class="error">{error()}</span>
        </Show>
      </Wrap>
    </Dialog>
  );
}

const field = {
  width: "100%",
  boxSizing: "border-box",
  border: "none",
  outline: "none",
  color: "inherit",
  font: "inherit",
  padding: "12px 14px",
  borderRadius: "12px",
  background: "var(--md-sys-color-surface-container-high)",
  boxShadow: "inset 0 0 0 1.5px transparent",
  _focus: { boxShadow: "inset 0 0 0 1.5px var(--md-sys-color-primary)" },
} as const;

const Wrap = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    color: "var(--md-sys-color-on-surface)",
    "& .lead": { margin: 0, fontSize: "13.5px", color: "var(--md-sys-color-on-surface-variant)" },
    "& textarea": { ...field, resize: "vertical", minHeight: "90px" },
    "& input": { ...field, colorScheme: "dark" },
    "& .label": {
      marginTop: "6px",
      fontSize: "12px",
      fontWeight: 700,
      letterSpacing: "0.04em",
      textTransform: "uppercase",
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& .chips": { display: "flex", flexWrap: "wrap", gap: "6px" },
    "& .chips button": {
      all: "unset",
      cursor: "pointer",
      padding: "6px 12px",
      borderRadius: "999px",
      fontSize: "13px",
      fontWeight: 600,
      background: "var(--md-sys-color-surface-container-high)",
      _hover: { background: "var(--md-sys-color-surface-container-highest)" },
    },
    "& .error": { fontSize: "13px", color: "var(--md-sys-color-error)" },
  },
});
