import { For, Show, createEffect, createSignal, onCleanup } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import {
  KEYBINDS,
  type KeybindGroup,
  type KeybindId,
  comboFromEvent,
  isClick,
  isDefaultKeybind,
  keybind,
  keybindConflicts,
  keybindParts,
  resetKeybinds,
  setKeybind,
  setRecordingMouse,
} from "@revolt/common/lib/keybinds";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { RowButton, SettingsCard } from "../_layout/Rows";
import { SettingsSection } from "../_layout/Section";

const IDS = Object.keys(KEYBINDS) as KeybindId[];

/**
 * Settings > Keybinds: every shortcut, rebindable by pressing the new keys or mouse button
 */
export default function KeybindSettings() {
  const { t } = useLingui();
  const [recording, setRecording] = createSignal<KeybindId>();

  // while recording, the next key press becomes the binding
  const onKey = (e: KeyboardEvent) => {
    const id = recording();
    if (!id) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.key === "Escape") return setRecording(undefined);
    if (e.key === "Backspace" || e.key === "Delete") {
      setKeybind(id, "");
      return setRecording(undefined);
    }
    let combo = comboFromEvent(e);
    if (!combo) return; // just a modifier so far
    // room keys are single keys; modifiers would never match while walking
    if (KEYBINDS[id].group === "room") combo = combo.split("+").pop()!;
    if (isClick(combo)) return;
    setKeybind(id, combo);
    setRecording(undefined);
  };
  window.addEventListener("keydown", onKey, true);
  createEffect(() => setRecordingMouse(!!recording()));
  onCleanup(() => {
    window.removeEventListener("keydown", onKey, true);
    setRecordingMouse(false);
  });

  function label(id: KeybindId) {
    switch (id) {
      case "quick_switcher":
        return t`Find a channel, person or server`;
      case "shortcuts_sheet":
        return t`Show keyboard shortcuts`;
      case "open_settings":
        return t`Open settings`;
      case "open_inbox":
        return t`Open inbox`;
      case "upload_file":
        return t`Upload a file`;
      case "channel_prev":
        return t`Previous channel`;
      case "channel_next":
        return t`Next channel`;
      case "unread_prev":
        return t`Previous unread channel`;
      case "unread_next":
        return t`Next unread channel`;
      case "toggle_mute":
        return t`Mute or unmute`;
      case "toggle_deafen":
        return t`Deafen or undeafen`;
      case "push_to_talk":
        return t`Push to talk (hold)`;
      case "room_forward":
        return t`Walk forward`;
      case "room_back":
        return t`Walk back`;
      case "room_left":
        return t`Walk left`;
      case "room_right":
        return t`Walk right`;
      case "room_run":
        return t`Run (hold)`;
      case "room_sit":
        return t`Sit or stand up`;
      case "room_view":
        return t`First-person or third-person view`;
      case "room_outfit":
        return t`Outfit`;
      case "room_turn_left":
        return t`Turn the camera left`;
      case "room_turn_right":
        return t`Turn the camera right`;
      case "room_wave":
        return t`Wave`;
      case "room_clap":
        return t`Clap`;
      case "room_cheer":
        return t`Cheer`;
      case "room_dance":
        return t`Dance`;
    }
  }

  function section(group: KeybindGroup) {
    switch (group) {
      case "app":
        return { title: t`App`, text: t`Work anywhere in Gangio, except while typing where they'd clash.` };
      case "voice":
        return { title: t`Voice`, text: t`Work while you're in a call. Push to talk unmutes you only while the key is held.` + (window.gangioHotkeys ? " " + t`If a game runs as administrator, use an F key or a combination with Ctrl or Alt.` : "") };
      case "room":
        return { title: t`3D room`, text: t`Single keys, used while the 3D room has focus. The arrow keys always walk too.` };
    }
  }

  const Row = (p: { id: KeybindId }) => {
    const conflicts = () => keybindConflicts(p.id, keybind(p.id));
    return (
      <Bind data-recording={recording() === p.id ? "" : undefined}>
        <div class="text">
          <strong>{label(p.id)}</strong>
          <Show when={conflicts().length}>
            <span class="clash">
              <Symbol size={14}>warning</Symbol>
              {t`Also used for ${conflicts().map(label).join(", ")}`}
            </span>
          </Show>
        </div>
        <button
          type="button"
          class="combo"
          title={t`Click, then press the new keys or a mouse button`}
          onClick={() => setRecording(recording() === p.id ? undefined : p.id)}
        >
          <Show
            when={recording() !== p.id}
            fallback={<span class="hint">{t`Press keys or a mouse button… (Esc cancels, Backspace clears)`}</span>}
          >
            <Show when={keybind(p.id)} fallback={<span class="hint">{t`Not set`}</span>}>
              <For each={keybindParts(keybind(p.id))}>{(k) => <kbd>{k}</kbd>}</For>
            </Show>
          </Show>
        </button>
        <button
          type="button"
          class="reset"
          title={t`Back to default`}
          disabled={isDefaultKeybind(p.id)}
          onClick={() => setKeybind(p.id, undefined)}
        >
          <Symbol size={18}>undo</Symbol>
        </button>
      </Bind>
    );
  };

  return (
    <>
      <For each={["app", "voice", "room"] as KeybindGroup[]}>
        {(group) => (
          <SettingsSection id={`keybinds_${group}`} title={section(group).title} description={section(group).text}>
            <SettingsCard>
              <For each={IDS.filter((id) => KEYBINDS[id].group === group)}>{(id) => <Row id={id} />}</For>
            </SettingsCard>
          </SettingsSection>
        )}
      </For>
      <Footer>
        <RowButton type="button" disabled={IDS.every(isDefaultKeybind)} onClick={resetKeybinds}>
          <Symbol size={18}>restart_alt</Symbol>
          <Trans>Reset all to defaults</Trans>
        </RowButton>
      </Footer>
    </>
  );
}

const Bind = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    padding: "10px 12px 10px 16px",
    "& .text": { flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "2px" },
    "& .text strong": { fontSize: "14px", fontWeight: 700, color: "var(--md-sys-color-on-surface)" },
    "& .clash": { display: "inline-flex", alignItems: "center", gap: "4px", fontSize: "12px", color: "#e5a13d" },
    "& .combo": {
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "flex-end",
      gap: "4px",
      minWidth: "120px",
      minHeight: "34px",
      padding: "4px 10px",
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      font: "inherit",
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-high)",
      transition: "box-shadow 0.15s, background 0.15s",
      _hover: { background: "var(--md-sys-color-surface-container-highest)" },
    },
    "&[data-recording] .combo": { boxShadow: "inset 0 0 0 2px var(--md-sys-color-primary)" },
    "& .hint": { fontSize: "12.5px", fontWeight: 600, color: "var(--md-sys-color-on-surface-variant)" },
    "& kbd": {
      minWidth: "24px",
      padding: "3px 7px",
      borderRadius: "6px",
      fontFamily: "inherit",
      fontSize: "12px",
      fontWeight: 800,
      textAlign: "center",
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-highest)",
      boxShadow: "inset 0 -2px 0 color-mix(in srgb, var(--md-sys-color-on-surface) 12%, transparent)",
    },
    "& .reset": {
      display: "grid",
      placeItems: "center",
      width: "32px",
      height: "32px",
      border: "none",
      borderRadius: "50%",
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "transparent",
      _hover: { background: "var(--md-sys-color-surface-container-high)" },
      _disabled: { opacity: 0, cursor: "default" },
    },
  },
});

const Footer = styled("div", {
  base: { display: "flex", justifyContent: "flex-end", marginTop: "16px" },
});
