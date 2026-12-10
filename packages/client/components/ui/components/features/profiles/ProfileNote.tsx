import { createSignal, onMount } from "solid-js";

import { useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { fetchNote, saveNote } from "@revolt/common/lib/gangio";
import { useState } from "@revolt/state";

/** Notes already loaded this session, so reopening a profile is instant */
const cache = new Map<string, string>();

/**
 * Private note about a user, only visible to you. Saves when you click away.
 */
export function ProfileNote(props: { userId: string }) {
  const { t } = useLingui();
  const state = useState();
  const token = () => state.auth.getSession()?.token;

  const [text, setText] = createSignal(cache.get(props.userId) ?? "");
  let saved = text();
  let area: HTMLTextAreaElement | undefined;

  function fit() {
    if (!area) return;
    area.style.height = "auto";
    area.style.height = `${area.scrollHeight}px`;
  }

  onMount(() => {
    fit();
    fetchNote(token(), props.userId)
      .then((r) => {
        saved = r.text;
        cache.set(props.userId, r.text);
        setText(r.text);
        queueMicrotask(fit);
      })
      .catch(() => void 0);
  });

  function save() {
    const next = text().trim();
    if (next === saved.trim()) return;
    saved = next;
    cache.set(props.userId, next);
    saveNote(token(), props.userId, next).catch(() => void 0);
  }

  return (
    <Base>
      <label for={`note-${props.userId}`}>{t`Note (only visible to you)`}</label>
      <textarea
        ref={area}
        id={`note-${props.userId}`}
        rows={1}
        maxLength={256}
        placeholder={t`Click to add a note`}
        value={text()}
        onInput={(e) => {
          setText(e.currentTarget.value);
          fit();
        }}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            e.currentTarget.blur();
          }
        }}
        onMouseDown={(e) => e.stopPropagation()}
      />
    </Base>
  );
}

const Base = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4px",
    "& label": {
      fontSize: "12px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& textarea": {
      width: "100%",
      minHeight: "30px",
      margin: "0 -6px",
      padding: "5px 6px",
      border: "none",
      borderRadius: "6px",
      outline: "none",
      resize: "none",
      overflow: "hidden",
      font: "inherit",
      fontSize: "13.5px",
      lineHeight: 1.4,
      color: "var(--md-sys-color-on-surface)",
      background: "transparent",
      boxSizing: "content-box",
      transition: "background 0.12s",
      _placeholder: { fontStyle: "italic", color: "var(--md-sys-color-outline)" },
      _focus: { background: "var(--md-sys-color-surface-container-highest)" },
    },
  },
});
