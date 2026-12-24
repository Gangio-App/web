import { createSignal } from "solid-js";

/**
 * Rebindable keyboard shortcuts. A combo is written like "Mod+Shift+M":
 * modifiers first (Mod is Ctrl, or ⌘ on a Mac), then the key as the browser
 * names it, single letters in upper case, or a mouse button ("Mouse4").
 * An empty string means unbound.
 */
export type KeybindGroup = "app" | "voice" | "room";

export const KEYBINDS = {
  // app
  quick_switcher: { group: "app", combo: "Mod+K" },
  shortcuts_sheet: { group: "app", combo: "Mod+/" },
  open_settings: { group: "app", combo: "Mod+," },
  open_inbox: { group: "app", combo: "Mod+I" },
  upload_file: { group: "app", combo: "Mod+Shift+U" },
  channel_prev: { group: "app", combo: "Alt+ArrowUp" },
  channel_next: { group: "app", combo: "Alt+ArrowDown" },
  unread_prev: { group: "app", combo: "Alt+Shift+ArrowUp" },
  unread_next: { group: "app", combo: "Alt+Shift+ArrowDown" },
  // voice
  toggle_mute: { group: "voice", combo: "Mod+Shift+M" },
  toggle_deafen: { group: "voice", combo: "Mod+Shift+D" },
  push_to_talk: { group: "voice", combo: "" },
  // 3D room (single keys, used while the room has focus)
  room_forward: { group: "room", combo: "W" },
  room_back: { group: "room", combo: "S" },
  room_left: { group: "room", combo: "A" },
  room_right: { group: "room", combo: "D" },
  room_run: { group: "room", combo: "Shift" },
  room_sit: { group: "room", combo: "E" },
  room_view: { group: "room", combo: "V" },
  room_outfit: { group: "room", combo: "O" },
  room_turn_left: { group: "room", combo: "Q" },
  room_turn_right: { group: "room", combo: "R" },
  room_wave: { group: "room", combo: "1" },
  room_clap: { group: "room", combo: "2" },
  room_cheer: { group: "room", combo: "3" },
  room_dance: { group: "room", combo: "4" },
} as const satisfies Record<string, { group: KeybindGroup; combo: string }>;

export type KeybindId = keyof typeof KEYBINDS;

const STORE = "gangio:keybinds";
const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
const MODS = ["Mod", "Ctrl", "Alt", "Shift"] as const;

function load(): Partial<Record<KeybindId, string>> {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE) ?? "{}");
    const out: Partial<Record<KeybindId, string>> = {};
    for (const id of Object.keys(KEYBINDS) as KeybindId[])
      if (typeof raw[id] === "string" && raw[id].length <= 40) out[id] = raw[id];
    return out;
  } catch {
    return {};
  }
}

const [overrides, setOverrides] = createSignal(load());

/** Actions the desktop app has bound system-wide (they work in games too) */
const [globalBound, setGlobalBound] = createSignal<string[]>([]);
export { globalBound, setGlobalBound };

/** The combo bound to an action right now */
export function keybind(id: KeybindId): string {
  return overrides()[id] ?? KEYBINDS[id].combo;
}

export function isDefaultKeybind(id: KeybindId) {
  return keybind(id) === KEYBINDS[id].combo;
}

/** Bind an action (empty string unbinds it); undefined goes back to the default */
export function setKeybind(id: KeybindId, combo: string | undefined) {
  const next = { ...overrides() };
  if (combo === undefined || combo === KEYBINDS[id].combo) delete next[id];
  else next[id] = combo;
  setOverrides(next);
  localStorage.setItem(STORE, JSON.stringify(next));
}

export function resetKeybinds() {
  setOverrides({});
  localStorage.removeItem(STORE);
}

/** Other actions in the same group using this combo */
export function keybindConflicts(id: KeybindId, combo: string): KeybindId[] {
  if (!combo) return [];
  const group = KEYBINDS[id].group;
  // room keys only clash with room keys; app and voice share the whole app
  const shares = (g: KeybindGroup) => (group === "room" ? g === "room" : g !== "room");
  return (Object.keys(KEYBINDS) as KeybindId[]).filter(
    (other) => other !== id && shares(KEYBINDS[other].group) && keybind(other) === combo,
  );
}

const keyName = (key: string) => (key.length === 1 ? key.toUpperCase() : key === " " ? "Space" : key);

/** The combo a key press makes, or "" for a lone modifier other than Shift */
export function comboFromEvent(e: KeyboardEvent): string {
  const parts: string[] = [];
  const mod = isMac ? e.metaKey : e.ctrlKey;
  if (mod) parts.push("Mod");
  if (isMac && e.ctrlKey) parts.push("Ctrl");
  if (e.altKey) parts.push("Alt");
  const key = e.key;
  if (["Control", "Meta", "Alt", "AltGraph", "OS"].includes(key)) return "";
  if (key === "Shift") return parts.length ? "" : "Shift";
  // plain left and right clicks have to stay clicks
  if (isClick(key) && !parts.length) return "";
  if (e.shiftKey) parts.push("Shift");
  // Shift changes "1" into "!" and so on; use the physical key for digits
  const named = /^Digit\d$/.test(e.code) ? e.code.slice(5) : keyName(key);
  parts.push(named);
  return parts.join("+");
}

/** Does this key press trigger the action? */
export function matchesKeybind(e: KeyboardEvent, id: KeybindId) {
  const combo = keybind(id);
  return !!combo && comboFromEvent(e) === combo;
}

/**
 * For single-key room bindings: is this key (ignoring modifiers) the one bound?
 * Lets you keep walking while holding Shift to run.
 */
export function isKeybindKey(e: KeyboardEvent, id: KeybindId) {
  const combo = keybind(id);
  if (!combo) return false;
  if (combo === "Shift") return e.key === "Shift";
  const key = /^Digit\d$/.test(e.code) ? e.code.slice(5) : keyName(e.key);
  return combo.split("+").pop() === key;
}

/** Combo split for showing as key caps, with the platform's names */
export function keybindParts(combo: string): string[] {
  if (!combo) return [];
  return combo.split("+").map((p) => {
    switch (p) {
      case "Mod":
        return isMac ? "⌘" : "Ctrl";
      case "Ctrl":
        return "Ctrl";
      case "Alt":
        return isMac ? "⌥" : "Alt";
      case "Shift":
        return isMac ? "⇧" : "Shift";
      case "ArrowUp":
        return "↑";
      case "ArrowDown":
        return "↓";
      case "ArrowLeft":
        return "←";
      case "ArrowRight":
        return "→";
      case "Escape":
        return "Esc";
      default:
        return p.replace(/^Mouse(?=\d)/, "Mouse ");
    }
  });
}

/** Left and right: only usable together with Ctrl or Alt */
export const isClick = (key: string) => key === "Mouse1" || key === "Mouse2";

/** Numbered the way games do it: left, right, middle, then the side buttons */
const mouseKey = (button: number) => `Mouse${[1, 3, 2][button] ?? button + 1}`;

let recordingMouse = false;
/** While a shortcut is being recorded, every mouse button counts */
export const setRecordingMouse = (on: boolean) => void (recordingMouse = on);

function mouseBound(e: KeyboardEvent) {
  if (recordingMouse) return !!comboFromEvent(e);
  const combo = comboFromEvent(e);
  return (Object.keys(KEYBINDS) as KeybindId[]).some((id) => {
    const bound = keybind(id);
    if (KEYBINDS[id].group === "room" && document.activeElement?.tagName !== "CANVAS") return false;
    if (bound && bound === combo) return true;
    // held keys work whatever modifiers are down, like on the keyboard
    const held = id === "push_to_talk" || KEYBINDS[id].group === "room";
    return held && !isClick(e.key) && isKeybindKey(e, id);
  });
}

/**
 * Lets mouse buttons work as shortcuts: a bound one becomes the key press it
 * stands for, so whatever listens for keys needs to know nothing about mice.
 * Returns a function that stops it.
 */
export function listenToMouse() {
  /** Buttons that are down as a shortcut, by the browser's number */
  const held = new Map<number, string>();
  /** Still to come after letting go: the click and the menu */
  const ending = new Set<number>();
  const send = (type: "keydown" | "keyup", key: string, e?: MouseEvent) => {
    const event = new KeyboardEvent(type, {
      key,
      ctrlKey: e?.ctrlKey,
      altKey: e?.altKey,
      shiftKey: e?.shiftKey,
      metaKey: e?.metaKey,
      bubbles: true,
      cancelable: true,
    });
    if (type === "keydown" && !mouseBound(event)) return false;
    // not on what is under the pointer: a press over the message box isn't typing
    document.body.dispatchEvent(event);
    return true;
  };
  const swallow = (e: MouseEvent) => {
    e.preventDefault();
    e.stopImmediatePropagation();
  };

  const down = (e: MouseEvent) => {
    ending.delete(e.button);
    const key = mouseKey(e.button);
    if (!send("keydown", key, e)) return;
    held.set(e.button, key);
    swallow(e);
  };
  const up = (e: MouseEvent) => {
    const key = held.get(e.button);
    if (!key) return;
    held.delete(e.button);
    ending.add(e.button);
    setTimeout(() => ending.delete(e.button), 50);
    send("keyup", key, e);
    // also what keeps the side buttons from going back and forward
    swallow(e);
  };
  const after = (e: MouseEvent) => {
    const button = e.type === "contextmenu" ? 2 : e.button;
    if (held.has(button) || ending.has(button)) swallow(e);
  };
  // letting go outside the window isn't always reported: never leave the mic open
  const release = () => {
    for (const key of held.values()) send("keyup", key);
    held.clear();
  };

  const listeners: [string, (e: never) => void][] = [
    ["mousedown", down],
    ["mouseup", up],
    ["click", after],
    ["auxclick", after],
    ["contextmenu", after],
    ["blur", release],
  ];
  for (const [type, fn] of listeners) window.addEventListener(type, fn as EventListener, type !== "blur");
  return () => {
    release();
    for (const [type, fn] of listeners) window.removeEventListener(type, fn as EventListener, type !== "blur");
  };
}

export const KEYBIND_MODIFIERS = MODS;
