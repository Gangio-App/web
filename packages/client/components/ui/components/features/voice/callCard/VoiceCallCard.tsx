import {
  JSX,
  Match,
  Show,
  Switch,
  batch,
  createContext,
  createEffect,
  createSignal,
  on,
  onCleanup,
  onMount,
  untrack,
  useContext,
} from "solid-js";
import { Portal } from "solid-js/web";

import { Channel } from "stoat.js";
import { css } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { InRoom, useVoice } from "@revolt/rtc";

import { VoiceCallCardActiveRoom } from "./VoiceCallCardActiveRoom";
import { VoiceCallCardPiP } from "./VoiceCallCardPiP";
import { VoiceCallCardPreview } from "./VoiceCallCardPreview";

/**
 * Chat toggle handed from the channel view to the call stage
 */
export type StageChat = {
  open: () => boolean;
  toggle: () => void;
  unread?: () => boolean;
};

type Fixed = {
  type: "fixed";
  x: number;
  y: number;
  width: number;
  height: number;
  channel: Channel;
  chat?: StageChat;
};

type State =
  | {
      type: "floating";
      corner: "top-left" | "top-right" | "bottom-left" | "bottom-right";
    }
  | Fixed;

type NewState = Omit<Fixed, "type">;

const callCardContext = createContext<(state?: NewState) => void>(null!);

/**
 * Voice call card context
 */
export function VoiceCallCardContext(props: { children: JSX.Element }) {
  const voice = useVoice();

  const [state, setState] = createSignal<State>({
    type: "floating",
    corner: "bottom-right",
  });

  const [moving, setMoving] = createSignal<boolean>();
  const [offset, setOffset] = createSignal({ x: 0, y: 0 });

  // how far the mouse travelled since it went down; a drag is never a click
  let dragDistance = 0;

  function position() {
    const position = state();

    switch (position.type) {
      case "fixed":
        return {
          transform: `translate(${position.x}px, ${position.y}px)`,
          width: position.width + "px",
          height: position.height + "px",
        };
      case "floating":
        return {
          "--width": "300px",
          "--height": "224px",
          "--padding-x": "32px",
          "--padding-y": "96px",
          transform: `translate(${
            position.corner === "top-left" || position.corner === "bottom-left"
              ? "calc(var(--padding-x) + var(--offset-x))"
              : "calc(100vw - var(--padding-x) - var(--width) + var(--offset-x))"
          }, ${
            position.corner === "top-left" || position.corner === "top-right"
              ? "calc(var(--padding-y) + var(--offset-y))"
              : "calc(100vh - var(--padding-y) - var(--height) + var(--offset-y))"
          })`,
          width: "var(--width)",
          height: "var(--height)",
        };
    }
  }

  createEffect(
    on(moving, (moving) => {
      if (moving) {
        const controller = new AbortController();

        document.addEventListener(
          "mousemove",
          (event) => {
            const position = state();
            if (position.type !== "floating") return controller.abort();

            dragDistance += Math.abs(event.movementX) + Math.abs(event.movementY);
            setOffset((pos) => ({
              x: pos.x + event.movementX,
              y: pos.y + event.movementY,
            }));
          },
          { signal: controller.signal },
        );

        document.addEventListener(
          "mouseup",
          (event) => {
            batch(() => {
              setMoving(false);

              const left = event.clientX < window.outerWidth / 2;
              const top = event.clientY < window.outerHeight / 2;

              setState({
                type: "floating",
                corner: left
                  ? top
                    ? "top-left"
                    : "bottom-left"
                  : top
                    ? "top-right"
                    : "bottom-right",
              });
            });
          },
          { signal: controller.signal },
        );

        onCleanup(() => controller.abort());
      }
    }),
  );

  function updateState(next?: NewState) {
    if (next) {
      setState({ type: "fixed", ...next });
    } else {
      setState({
        type: "floating",
        corner: "bottom-right",
      });
    }
  }

  /**
   * Animate only when switching between the stage and the floating card;
   * plain size updates (window resize, sidebar toggles) apply at once.
   */
  function update(next?: NewState) {
    // untracked: callers run inside effects and must not re-run on our own state
    const switching = untrack(() => state().type === "fixed") !== !!next;
    // outside a call there is no card to move, and a transition freezes the page
    // while it takes pictures of the whole window
    if (!switching || !untrack(() => voice.room()) || !document.startViewTransition) {
      updateState(next);
      return;
    }

    document.startViewTransition(() => updateState(next));
  }

  return (
    <callCardContext.Provider value={update}>
      {props.children}

      <Portal ref={document.getElementById("floating")! as HTMLDivElement}>
        <div
          style={{
            position: "fixed",
            "z-index": 10,
            "transition-duration": moving()
              ? ".2s"
              : state().type === "floating" && voice.room()
                ? ".3s"
                : "0s",
            "transition-property": "transform",
            "transition-timing-function": moving()
              ? "cubic-bezier(0, 1.67, 0.85, 0.8)"
              : "cubic-bezier(1, 0, 0, 1)",
            ...position(),
            "pointer-events": "none",
            cursor: state().type === "floating" ? (moving() ? "grabbing" : "grab") : undefined,
            "--offset-x": `${moving() ? offset().x : 0}px`,
            "--offset-y": `${moving() ? offset().y : 0}px`,
          }}
          // dragging logic for mice
          ref={(el: HTMLDivElement) =>
            el.addEventListener(
              "click",
              (event) => {
                if (state().type === "floating" && dragDistance > 4) {
                  event.stopPropagation();
                  event.preventDefault();
                }
              },
              true,
            )
          }
          onMouseDown={() => {
            dragDistance = 0;
            if (state().type === "floating") {
              batch(() => {
                setMoving(true);
                setOffset({ x: 0, y: 0 });
              });
            }
          }}
        >
          <Switch>
            <Match when={state().type === "fixed"}>
              <VoiceCallCard
                channel={(state() as Fixed).channel}
                chat={(state() as Fixed).chat}
              />
            </Match>
            <Match when={state().type === "floating"}>
              <InRoom>
                <VoiceCallCardPiP />
              </InRoom>
            </Match>
          </Switch>
        </div>
      </Portal>
    </callCardContext.Provider>
  );
}

/**
 * Marks where the call stage goes: it fills its parent and the stage is
 * drawn over it (kept in a portal so calls survive navigation).
 */
export function VoiceChannelCallCardMount(props: {
  channel: Channel;
  chat?: StageChat;
}) {
  const voice = useVoice();
  const updateSize = useContext(callCardContext)!;
  let ref: HTMLDivElement | undefined;

  const ongoingCallElsewhere = () =>
    voice.channel() && voice.channel()?.id !== props.channel.id;

  const [rect, setRect] = createSignal<DOMRect>();

  onMount(() => {
    const measure = () => ref && setRect(ref.getBoundingClientRect());
    const observer = new ResizeObserver(measure);
    observer.observe(ref!);
    window.addEventListener("resize", measure);
    measure();
    onCleanup(() => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    });
  });

  createEffect(() => {
    const r = rect();
    if (!r || !r.width || !r.height) return;

    const elsewhere = ongoingCallElsewhere();
    const channel = props.channel;
    const chat = props.chat;

    untrack(() => {
      if (elsewhere) {
        updateSize();
      } else {
        updateSize({
          x: r.left,
          y: r.top,
          width: r.width,
          height: r.height,
          channel,
          chat,
        });
      }
    });
  });

  onCleanup(() => untrack(() => updateSize()));

  return (
    <div ref={ref} class={css({ position: "absolute", inset: 0 })}>
      <Show when={ongoingCallElsewhere()}>
        <VoiceCallCard channel={props.channel} chat={props.chat} />
      </Show>
    </div>
  );
}

/**
 * The stage: the live call when we're in it, otherwise the join screen
 */
function VoiceCallCard(props: { channel: Channel; chat?: StageChat }) {
  const voice = useVoice();
  const inCall = () => voice.channel()?.id === props.channel.id;

  return (
    <Stage>
      <Show
        when={inCall()}
        fallback={<VoiceCallCardPreview channel={props.channel} chat={props.chat} />}
      >
        <VoiceCallCardActiveRoom channel={props.channel} chat={props.chat} />
      </Show>
    </Stage>
  );
}

const Stage = styled("div", {
  base: {
    pointerEvents: "all",
    userSelect: "none",
    position: "absolute",
    inset: 0,
    overflow: "hidden",
    borderRadius: "var(--borderRadius-xl)",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container-lowest)",
  },
});
