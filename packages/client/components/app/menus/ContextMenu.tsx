import { useFloating } from "solid-floating-ui";
import {
  Component,
  ComponentProps,
  JSX,
  Show,
  createSignal,
  splitProps,
} from "solid-js";
import { Portal } from "solid-js/web";
import { Motion, Presence } from "solid-motionone";

import { autoUpdate, flip, offset, shift } from "@floating-ui/dom";
import { styled } from "styled-system/jsx";

import { iconSize, symbolSize } from "@revolt/ui";

import MdChevronRight from "@material-design-icons/svg/outlined/chevron_right.svg?component-solid";

const Base = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "1px",
    minWidth: "220px",
    padding: "6px",
    maxHeight: "calc(100dvh - 24px)",
    overflowY: "auto",
    // the volume slider's handle reaches a little past the edge
    overflowX: "hidden",
    overscrollBehavior: "contain",
    scrollbarWidth: "thin",
    "& > *": { flexShrink: 0 },
    borderRadius: "11px",
    background: "var(--md-sys-color-surface-container-high)",
    color: "var(--md-sys-color-on-surface)",
    fill: "var(--md-sys-color-on-surface)",
    border: "1px solid var(--gangio-divider)",
    boxShadow: "0 16px 42px -10px rgba(0, 0, 0, 0.5), inset 0 1px 0 #ffffff0a",
    fontSize: "14px",
    fontWeight: 500,

    userSelect: "none",
  },
});

export function ContextMenu(props: ComponentProps<typeof Base>) {
  return (
    <Base
      // prevent context menu closing itself before click event
      onMouseDown={(e) => e.stopImmediatePropagation()}
      {...props}
    />
  );
}

export const ContextMenuDivider = styled("div", {
  base: {
    height: "1px",
    margin: "4px 5px",
    background: "var(--gangio-divider)",
    // no line at the very top/bottom, or twice in a row when a group is empty
    "&:first-child, &:last-child, & + &": { display: "none" },
  },
});

export const ContextMenuItem = styled("a", {
  base: {
    display: "flex",
    gap: "10px",
    alignItems: "center",
    minHeight: "32px",
    padding: "6px 9px",
    borderRadius: "6px",
    fontSize: "14px",
    fontWeight: 500,
    lineHeight: "18px",
    color: "var(--md-sys-color-on-surface)",
    fill: "var(--md-sys-color-on-surface-variant)",
    transition: "background var(--transitions-fast), color var(--transitions-fast)",

    "&:is(:hover, :focus-visible)": {
      color: "var(--md-sys-color-on-surface)",
      fill: "var(--md-sys-color-on-surface)",
      background:
        "var(--gangio-row-selected)",
    },

    // label first, icon on the right
    "& svg": { flexShrink: 0, opacity: 0.8, order: 2 },

    "& span": {
      flexGrow: 1,
      order: 1,
    },
    // icons drawn as spans (Symbol) go on the right like the svg ones
    "&:has(> .label) > span:not(.label)": { flexGrow: 0, flexShrink: 0, order: 2, opacity: 0.8 },
  },
  variants: {
    selected: {
      true: {
        background:
          "var(--gangio-row-selected)",
      },
      false: {},
    },
    action: {
      true: {
        cursor: "pointer",
      },
    },
    button: {
      true: {
        cursor: "pointer",
        display: "flex",
        alignItems: "center",
        gap: "10px",
      },
    },
    _titleCase: {
      true: {},
      false: {},
    },
    destructive: {
      true: {
        fill: "var(--md-sys-color-error)",
        color: "var(--md-sys-color-error)",
        "&:is(:hover, :focus-visible)": {
          fill: "var(--md-sys-color-error)",
          color: "var(--md-sys-color-error)",
          background: "color-mix(in srgb, var(--md-sys-color-error) 12%, transparent)",
        },
      },
    },
  },
  defaultVariants: {
    _titleCase: true,
    selected: false,
  },
  compoundVariants: [
    {
      _titleCase: true,
      button: true,
      css: {},
    },
  ],
});

type ButtonProps = ComponentProps<typeof ContextMenuItem> & {
  icon?: JSX.Element | Component<JSX.SvgSVGAttributes<SVGSVGElement>>;
  symbol?: Component<JSX.SvgSVGAttributes<SVGSVGElement>>;
  destructive?: boolean;
  actionIcon?: JSX.Element | Component<JSX.SvgSVGAttributes<SVGSVGElement>>;
  actionSymbol?: Component<JSX.SvgSVGAttributes<SVGSVGElement>>;
};

export function ContextMenuButton(props: ButtonProps) {
  const [local, remote] = splitProps(props, [
    "icon",
    "symbol",
    "actionIcon",
    "actionSymbol",
    "children",
  ]);

  return (
    <ContextMenuItem button {...remote}>
      {typeof local.icon === "function"
        ? local.icon?.(iconSize(18))
        : local.icon}
      {local.symbol?.(symbolSize(18))}
      <span class="label">{local.children}</span>
      {typeof local.actionIcon === "function"
        ? local.actionIcon?.(iconSize(20))
        : local.actionIcon}
      {local.actionSymbol?.(symbolSize(20))}
    </ContextMenuItem>
  );
}

export function ContextMenuSubMenu(
  props: Omit<
    ButtonProps,
    "ref" | "onClick" | "onMouseEnter" | "onMouseLeave"
  > & {
    buttonContent: JSX.Element;
    onClick?: () => void;
  },
) {
  const [anchor, setAnchor] = createSignal<HTMLDivElement>();
  const [ref, setRef] = createSignal<HTMLDivElement>();

  const [show, setShow] = createSignal<"hide" | "show" | boolean>(false);
  const [local, buttonProps] = splitProps(props, [
    "children",
    "buttonContent",
    "onClick",
  ]);

  function isShowing() {
    return show() === true || show() === "show";
  }

  const position = useFloating(anchor, ref, {
    placement: "right-start",
    whileElementsMounted: autoUpdate,
    // Open on whichever side has room, and stay inside the window, otherwise
    // a menu near the right edge pushes the whole page sideways.
    middleware: [
      offset(5),
      flip({ fallbackPlacements: ["left-start", "right-end", "left-end"], padding: 8 }),
      shift({ padding: 8, crossAxis: true }),
    ],
  });

  return (
    <>
      <ContextMenuButton
        ref={setAnchor}
        selected={isShowing()}
        actionIcon={MdChevronRight}
        onMouseDown={(e) => {
          e.stopImmediatePropagation();
        }}
        onClick={(e) => {
          if (local.onClick) {
            local.onClick();
          } else {
            e.stopImmediatePropagation();
            setShow(isShowing() ? false : "show");
          }
        }}
        onMouseEnter={() => setShow((show) => (show === "hide" ? show : true))}
        {...buttonProps}
      >
        {local.buttonContent}
      </ContextMenuButton>
      <Portal mount={document.getElementById("floating")!}>
        <Presence>
          <Show when={isShowing()}>
            <Motion
              ref={setRef}
              style={{
                position: position.strategy,
                top: `${position.y ?? 0}px`,
                left: `${position.x ?? 0}px`,
                "z-index": 1000,
              }}
              initial={{ opacity: 0, x: position.placement.startsWith("left") ? 8 : -8 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2, easing: [0.87, 0, 0.13, 1] }}
              onMouseLeave={() =>
                setShow((show) => (show === true ? false : show))
              }
              // stop submenu from closing context menu
              onMouseDown={(e) => e.stopImmediatePropagation()}
            >
              <div
                onClick={(e) => {
                  if (local.onClick) {
                    local.onClick();
                  } else {
                    // prevent submenu trigger from closing context menu
                    e.stopImmediatePropagation();
                    setShow((show) => (show ? "hide" : true));
                  }
                }}
                // float a virtual element to ensure the mouseLeave event covers
                // both the anchor/button we attached to and the newly created context menu
                style={{
                  position: "fixed",
                  top: 0,
                  ...(position.placement.startsWith("left")
                    ? { right: `-${(anchor()?.clientWidth ?? 0) + 5}px` }
                    : { left: `-${(anchor()?.clientWidth ?? 0) + 5}px` }),
                  width: `${(anchor()?.clientWidth ?? 0) + 5}px`,
                  height: `${anchor()?.clientHeight ?? 0}px`,
                  cursor: "pointer",
                }}
              />
              <ContextMenu>{local.children}</ContextMenu>
            </Motion>
          </Show>
        </Presence>
      </Portal>
    </>
  );
}
