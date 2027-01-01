/* eslint-disable solid/reactivity */
import { useFloating } from "solid-floating-ui";
import {
  For,
  Match,
  Show,
  Switch,
  createSignal,
  onCleanup,
  onMount,
} from "solid-js";
import { Portal } from "solid-js/web";
import { Motion, Presence } from "solid-motionone";

import { autoUpdate, flip, offset, shift, size } from "@floating-ui/dom";

import { css } from "styled-system/css";

import { Keybind, KeybindAction } from "@revolt/keybinds";

import { FloatingElement, floatingElements } from "../../directives";

import { dismissFloatingElements } from ".";
import { AutoComplete } from "./AutoComplete";
import { TooltipBase, TooltipKeys } from "./Tooltip";
import { UserCard } from "./UserCard";

/**
 * Render the actual floating elements
 */
export function FloatingManager() {
  let mouseX = 0,
    mouseY = 0;

  /**
   * Keep track of last mouse position at all times
   */
  function onMouseMove({ clientX, clientY }: MouseEvent) {
    mouseX = clientX;
    mouseY = clientY;
  }

  onMount(() => document.addEventListener("mousemove", onMouseMove));
  onCleanup(() => document.removeEventListener("mousemove", onMouseMove));
  // a long press on a touch screen opens a menu without the mouse ever moving there
  onMount(() => document.addEventListener("contextmenu", onMouseMove, true));
  onCleanup(() => document.removeEventListener("contextmenu", onMouseMove, true));

  /**
   * Whether a floating element is visible
   */
  function anyVisible() {
    return floatingElements().find((el) => el.show());
  }

  return (
    <Portal mount={document.getElementById("floating")!}>
      <For each={floatingElements()}>
        {(element) => (
          <Presence>
            <Show when={element.show()}>
              <Floating {...element} mouseX={mouseX} mouseY={mouseY} />
            </Show>
          </Presence>
        )}
      </For>

      <Show when={anyVisible()}>
        <Keybind
          keybind={KeybindAction.CLOSE_FLOATING}
          onPressed={dismissFloatingElements}
        />
      </Show>
    </Portal>
  );
}

/**
 * Render a floating element
 */
function Floating(props: FloatingElement & { mouseX: number; mouseY: number }) {
  const [floating, setFloating] = createSignal<HTMLDivElement>();

  /**
   * Figure out placement of the floating element
   */
  const fromButton = () => props.config().contextMenuHandler === "click";

  const placement = () => {
    const current = props.show();
    if (!current) return;

    if (current.tooltip) {
      return current.tooltip.placement;
    } else if (current.userCard) {
      return "right-start";
    } else if (current.contextMenu) {
      // a button's menu drops down from the button, a right-click menu sits at the cursor
      return fromButton() ? "bottom-start" : "right-start";
    } else if (current.autoComplete) {
      return "top-start";
    }
  };

  /** Last place the anchor button was seen */
  let last: DOMRect | undefined;

  /**
   * Determine element to provide
   */
  const element = () => {
    const current = props.show();

    if (current?.contextMenu && !fromButton()) {
      return {
        /**
         * Determine client rectangle for virtual element
         */
        getBoundingClientRect() {
          return {
            width: 0,
            height: 0,
            x: props.mouseX,
            y: props.mouseY,
            left: props.mouseX,
            right: props.mouseX,
            top: props.mouseY,
            bottom: props.mouseY,
          };
        },
      };
    } else if (current?.contextMenu) {
      // the button can disappear while its menu is open (e.g. the message
      // toolbar hides when the mouse leaves the message): keep the last spot
      // instead of jumping to the top-left corner
      const anchor = props.element;
      return {
        contextElement: anchor,
        getBoundingClientRect() {
          if (anchor.isConnected) {
            const r = anchor.getBoundingClientRect();
            if (r.width || r.height) last = r;
          }
          return last ?? anchor.getBoundingClientRect();
        },
      };
    } else {
      return props.element;
    }
  };

  const isMenu = () => !!props.show()?.contextMenu;

  const position = useFloating(element, floating, {
    placement: placement(),
    middleware: [
      offset(5),
      flip({ padding: 8 }),
      shift({ padding: 8 }),
      // context menus never run off screen: cap them to the space left and scroll
      ...(isMenu()
        ? [
            size({
              padding: 8,
              apply({ availableHeight, elements }) {
                elements.floating.style.maxHeight = `${Math.max(160, availableHeight)}px`;
                elements.floating.style.overflowY = "auto";
                // still scrolls when needed, but the open animation never flashes a scrollbar
                // (css() gives several class names, so add them one by one)
                elements.floating.classList.add(...noScrollbar.split(" ").filter(Boolean));
              },
            }),
          ]
        : []),
    ],
    // keep following size changes (menus whose items load in after opening)
    whileElementsMounted:
      props.show()?.tooltip || props.show()?.autoComplete || isMenu()
        ? (reference, floatingEl, update) =>
            autoUpdate(reference, floatingEl, update, {
              ancestorScroll: !isMenu(),
              ancestorResize: true,
              elementResize: true,
            })
        : undefined,
  });

  /**
   * Dismiss floating element when clicking elsewhere
   */
  function onMouseDown(event: MouseEvent) {
    const currentlyShown = props.show();
    if (currentlyShown?.userCard && floating()?.contains(event.target as Node)) return;
    if (!currentlyShown?.contextMenu && !currentlyShown?.userCard) return;

    props.hide();
  }

  if (props.config().contextMenu || props.config().userCard) {
    onMount(() => document.addEventListener("mousedown", onMouseDown));
    onCleanup(() => document.removeEventListener("mousedown", onMouseDown));
  }

  /**
   * Always dismiss context menu on click
   */
  function onClick() {
    const currentlyShown = props.show();
    if (!currentlyShown?.contextMenu) return;

    props.hide();
  }

  if (props.config().contextMenu) {
    onMount(() => document.addEventListener("click", onClick));
    onCleanup(() => document.removeEventListener("click", onClick));
  }

  /** Grow out of the side that faces the trigger */
  const origin = () => {
    if (isMenu()) return "top left";
    const side = (position.placement ?? "top").split("-")[0];
    return side === "top"
      ? "bottom center"
      : side === "bottom"
        ? "top center"
        : side === "left"
          ? "center right"
          : "center left";
  };

  return (
    <Motion
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.06, easing: "ease-out" }}
    >
      <div
        ref={setFloating}
        style={{
          position: position.strategy,
          top: `${position.y ?? 0}px`,
          left: `${position.x ?? 0}px`,
          // tooltips go above everything, popovers (Genesis card at 1000) included
          "z-index": props.show()?.tooltip
            ? (props.element.dataset.tooltipLayer ?? "2000")
            : (999 - (props.show()?.userCard ? 1 : 0)).toString(),
        }}
      >
        <div class={props.show()?.tooltip ? tipPop : pop} style={{ "transform-origin": origin() }}>
        <Switch>
          <Match when={props.show()?.tooltip}>
            <TooltipBase>
              {typeof props.show()!.tooltip!.content === "function"
                ? (props.show()!.tooltip!.content as (arg1: object) => void)({})
                : props.show()!.tooltip!.content}
              <Show when={props.show()!.tooltip!.keys?.length}>
                <TooltipKeys>
                  <For each={props.show()!.tooltip!.keys}>{(k) => <kbd>{k}</kbd>}</For>
                </TooltipKeys>
              </Show>
            </TooltipBase>
          </Match>
          <Match when={props.show()?.userCard}>
            <UserCard
              user={props.show()!.userCard!.user}
              member={props.show()!.userCard!.member}
              onClose={props.hide}
            />
          </Match>
          <Match when={props.show()?.contextMenu}>
            {props.show()!.contextMenu!({})}
          </Match>
          <Match when={props.show()?.autoComplete}>
            <AutoComplete {...props.show()!.autoComplete!} />
          </Match>
        </Switch>
        </div>
      </div>
    </Motion>
  );
}

const noScrollbar = css({
  scrollbarWidth: "none",
  "&::-webkit-scrollbar": { display: "none" },
});

// tooltips: a quick springy pop out of the side the arrow points from
const tipPop = css({
  animation: "gangioTipPop 0.2s cubic-bezier(.2, .9, .3, 1) both",
  "@media (prefers-reduced-motion: reduce)": { animation: "none" },
});

// grow from 96% and settle, out of the side that faces the trigger
const pop = css({
  animation: "gangioSettleIn 0.16s cubic-bezier(.23, 1, .32, 1) both",
  "@media (prefers-reduced-motion: reduce)": { animation: "none" },
});
