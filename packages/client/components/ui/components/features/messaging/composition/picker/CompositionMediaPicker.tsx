import { useFloating } from "solid-floating-ui";
import {
  Accessor,
  JSX,
  Match,
  Ref,
  Setter,
  Show,
  Suspense,
  Switch,
  createContext,
  createSignal,
  onCleanup,
  onMount,
} from "solid-js";
import { Portal } from "solid-js/web";
import { Motion, Presence } from "solid-motionone";

import { flip, offset, shift } from "@floating-ui/dom";
import { useLingui } from "@lingui-solid/solid/macro";
import { cva } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { EmojiPicker } from "./EmojiPicker";
import { GifPicker } from "./GifPicker";
import { SavedMediaPicker } from "./SavedMediaPicker";

type Tab = "stickers" | "gif" | "media" | "emoji";

interface Props {
  stickers?: (close: () => void) => JSX.Element;
  /**
   * User card trigger area
   * @param triggerProps Props that need to be applied to the trigger area
   */
  children: (triggerProps: {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ref: Ref<any>;
    onClickStickers: () => void;
    onClickGif: () => void;
    onClickMedia: () => void;
    onClickEmoji: () => void;
  }) => JSX.Element;

  /**
   * Send a message
   */
  onMessage: (content: string) => void;

  /**
   * Text replacement
   */
  onTextReplacement: (node: string) => void;
}

export const CompositionMediaPickerContext = createContext(
  null as unknown as Pick<Props, "onMessage" | "onTextReplacement"> & {
    /** Close the picker */
    close: () => void;
  },
);

export function CompositionMediaPicker(props: Props) {
  const [anchor, setAnchor] = createSignal<HTMLElement>();
  const [show, setShow] = createSignal<Tab>();

  const context = {
    onMessage: (content: string) => props.onMessage(content),
    onTextReplacement: (node: string) => props.onTextReplacement(node),
    close: () => setShow(),
  };

  return (
    <CompositionMediaPickerContext.Provider value={context}>
      {props.children({
        ref: setAnchor,
        onClickStickers: () => setShow(current => current === "stickers" ? undefined : "stickers"),
        onClickGif: () =>
          setShow((current) => (current === "gif" ? undefined : "gif")),
        onClickMedia: () =>
          setShow((current) => (current === "media" ? undefined : "media")),
        onClickEmoji: () =>
          setShow((current) => (current === "emoji" ? undefined : "emoji")),
      })}
      <Portal mount={document.getElementById("floating")!}>
        <Presence>
          <Show when={show()}>
            <Motion
              initial={{ opacity: 0, y: 10, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.98 }}
              transition={{ duration: 0.22, easing: [0.2, 0.9, 0.3, 1.1] }}
              style={{ "transform-origin": "bottom right" }}
            >
              <Picker
                stickers={props.stickers}
                anchor={anchor}
                show={show}
                setShow={setShow}
                onMessage={props.onMessage}
                onTextReplacement={props.onTextReplacement}
              />
            </Motion>
          </Show>
        </Presence>
      </Portal>
    </CompositionMediaPickerContext.Provider>
  );
}

function Picker(
  props: Pick<Props, "stickers" | "onMessage" | "onTextReplacement"> & {
    anchor: Accessor<HTMLElement | undefined>;
    show: Accessor<Tab | undefined>;
    setShow: Setter<Tab | undefined>;
  },
) {
  const [floating, setFloating] = createSignal<HTMLDivElement>();

  const position = useFloating(() => props.anchor(), floating, {
    placement: "top-end",
    // it is taller than the space beside most messages: slide it along both ways to stay on screen
    middleware: [offset(5), flip(), shift({ crossAxis: true, padding: 8 })],
  });

  const { t } = useLingui();

  function onMouseDown() {
    props.setShow();
  }

  onMount(() => document.addEventListener("mousedown", onMouseDown));
  onCleanup(() => document.removeEventListener("mousedown", onMouseDown));

  return (
    <Base
      ref={setFloating}
      style={{
        position: position.strategy,
        top: `${position.y ?? 0}px`,
        left: `${position.x ?? 0}px`,
      }}
      // clicks inside the picker don't close it (pickers close themselves when you choose)
      on:mousedown={(e) => e.stopPropagation()}
    >
      <Container>
        <Tabs style={{ "grid-template-columns": props.stickers ? "repeat(4,minmax(0,1fr))" : "repeat(3,minmax(0,1fr))" }} role="tablist" data-at={props.show()}>
          <i class="pill" style={{ width: props.stickers ? "calc((100% - 8px) / 4)" : "calc((100% - 8px) / 3)" }} />
          <button
            role="tab"
            aria-selected={props.show() === "gif"}
            data-on={props.show() === "gif" ? "" : undefined}
            onClick={() => props.setShow("gif")}
          >
            <Symbol size={18}>gif_box</Symbol>
            {t`GIFs`}
          </button>
          <button
            role="tab"
            aria-selected={props.show() === "media"}
            data-on={props.show() === "media" ? "" : undefined}
            onClick={() => props.setShow("media")}
          >
            <Symbol size={18}>bookmarks</Symbol>
            {t`Media`}
          </button>
          <button
            role="tab"
            aria-selected={props.show() === "emoji"}
            data-on={props.show() === "emoji" ? "" : undefined}
            onClick={() => props.setShow("emoji")}
          >
            <Symbol size={18}>mood</Symbol>
            {t`Emoji`}
          </button>
          <Show when={props.stickers}><button role="tab" aria-selected={props.show() === "stickers"}
            data-on={props.show() === "stickers" ? "" : undefined}
            onClick={() => props.setShow("stickers")}>
            <Symbol size={18}>note_stack</Symbol>
            {t`Stickers`}
          </button></Show>
        </Tabs>

        {/* what loads in here must not reach the chat's own loading state */}
        <Suspense>
        <Switch>
          <Match when={props.show() === "stickers"}>
            {props.stickers?.(() => props.setShow())}
          </Match>
          <Match when={props.show() === "gif"}>
            <GifPicker />
          </Match>
          <Match when={props.show() === "media"}>
            <SavedMediaPicker />
          </Match>
          <Match when={props.show() === "emoji"}>
            <EmojiPicker />
          </Match>
        </Switch>
        </Suspense>
      </Container>
    </Base>
  );
}

/**
 * Search box shared by the emoji and GIF pickers
 */
export function PickerSearch(props: {
  value: string;
  placeholder: string;
  onInput: (value: string) => void;
  /** Shown instead of the magnifier, e.g. a back button */
  lead?: JSX.Element;
}) {
  const { t } = useLingui();
  let input!: HTMLInputElement;
  onMount(() => setTimeout(() => input?.focus(), 30));

  return (
    <Search data-filled={props.value ? "" : undefined}>
      <Show when={props.lead} fallback={<Symbol size={20}>search</Symbol>}>
        {props.lead}
      </Show>
      <input
        ref={input}
        value={props.value}
        placeholder={props.placeholder}
        spellcheck={false}
        onInput={(e) => props.onInput(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape" && props.value) {
            e.stopPropagation();
            props.onInput("");
          }
        }}
      />
      <Show when={props.value}>
        <button
          class="clear"
          aria-label={t`Clear search`}
          onClick={() => {
            props.onInput("");
            input.focus();
          }}
        >
          <Symbol size={16}>close</Symbol>
        </button>
      </Show>
    </Search>
  );
}

const Tabs = styled("div", {
  base: {
    position: "relative",
    display: "grid",
    gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
    "@media (max-width: 470px)": { "& button > :first-child": { display: "none" } },
    flexShrink: 0,
    margin: "0 10px",
    padding: "4px",
    borderRadius: "12px",
    background: "var(--md-sys-color-surface-container-high)",
    "&[data-at=stickers] .pill": { transform: "translateX(300%)" },
    "& .pill": {
      position: "absolute",
      top: "4px",
      bottom: "4px",
      left: "4px",
      width: "calc((100% - 8px) / 4)",
      borderRadius: "9px",
      background: "var(--md-sys-color-surface-container-highest)",
      boxShadow: "0 2px 8px -2px rgba(0,0,0,0.35), inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
      transition: "transform 0.32s cubic-bezier(.3,1.3,.5,1)",
    },
    "&[data-at=media] .pill": { transform: "translateX(100%)" },
    "&[data-at=emoji] .pill": { transform: "translateX(200%)" },
    "& button": {
      position: "relative",
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      minWidth: 0, padding: 0, gap: "3px",
      height: "32px",
      border: "none",
      cursor: "pointer",
      font: "inherit",
      fontSize: "12px",
      fontWeight: 800,
      color: "var(--md-sys-color-on-surface-variant)",
      background: "none",
      transition: "color 0.15s",
      _hover: { color: "var(--md-sys-color-on-surface)" },
      "&:active": { transform: "scale(0.97)" },
    },
    "& button[data-on]": { color: "var(--md-sys-color-on-surface)" },
    "& button[data-on] > :first-child": { color: "var(--md-sys-color-primary)" },
  },
});

const Search = styled("label", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    flexShrink: 0,
    height: "40px",
    margin: "0 10px",
    padding: "0 8px 0 12px",
    borderRadius: "12px",
    cursor: "text",
    color: "var(--md-sys-color-on-surface-variant)",
    background: "var(--md-sys-color-surface-container-high)",
    boxShadow: "inset 0 0 0 1px transparent",
    transition: "box-shadow 0.15s, background 0.15s",
    _hover: { boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 14%, transparent)" },
    "&:focus-within": {
      background: "var(--md-sys-color-surface-container-highest)",
      boxShadow: "inset 0 0 0 1.5px var(--md-sys-color-primary), 0 0 0 3px color-mix(in srgb, var(--md-sys-color-primary) 18%, transparent)",
    },
    "& input": {
      flex: 1,
      minWidth: 0,
      height: "100%",
      border: "none",
      outline: "none",
      font: "inherit",
      fontSize: "14px",
      fontWeight: 600,
      color: "var(--md-sys-color-on-surface)",
      background: "none",
      "&::placeholder": { color: "var(--md-sys-color-outline)", fontWeight: 500 },
    },
    "& .clear": {
      display: "grid",
      placeItems: "center",
      width: "24px",
      height: "24px",
      border: "none",
      borderRadius: "50%",
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface)",
      background: "color-mix(in srgb, var(--md-sys-color-on-surface) 12%, transparent)",
      animation: "gangioPopIn 0.2s ease-out",
      transition: "transform 0.2s cubic-bezier(.34,1.56,.64,1)",
      _hover: { transform: "rotate(90deg)" },
    },
  },
});

/**
 * Base element
 */
const Base = styled("div", {
  base: {
    width: "428px",
    height: "460px",
    maxWidth: "calc(100vw - 16px)",
    maxHeight: "calc(100vh - 80px)",
  },
});

/**
 * Container element for the picker
 */
const Container = styled("div", {
  base: {
    width: "100%",
    height: "100%",

    userSelect: "none",

    display: "flex",
    flexDirection: "column",
    gap: "10px",

    alignItems: "stretch",

    overflow: "hidden",
    padding: "10px 0 0",

    borderRadius: "18px",
    color: "var(--md-sys-color-on-surface)",
    fill: "var(--md-sys-color-on-surface)",
    boxShadow: "0 24px 60px -16px rgba(0,0,0,0.55), inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 9%, transparent)",
    background: "var(--md-sys-color-surface-container)",
  },
});

/**
 * Styles for the content container
 */
export const compositionContent = cva({
  base: {
    flexGrow: 1,
    minHeight: 0,
  },
});
