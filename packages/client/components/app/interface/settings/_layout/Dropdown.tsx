import { For, JSX, Show, createEffect, createSignal, onCleanup } from "solid-js";
import { Portal } from "solid-js/web";

import { useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { Symbol } from "@revolt/ui/components/utils/Symbol";

export type DropdownOption<T extends string> = {
  value: T;
  label: string;
  icon?: string;
  hint?: string;
  disabled?: boolean;
};

/**
 * Dropdown in the context menu style: a field that opens a floating list.
 * Long lists get a search box.
 */
export function Dropdown<T extends string>(props: {
  value: T;
  options: DropdownOption<T>[];
  onChange: (value: T) => void;
  disabled?: boolean;
  placeholder?: string;
  width?: string;
  label?: string;
  /** Show the digits of each label in the mono font */
  mono?: boolean;
}) {
  const text = (label: string) =>
    props.mono ? (
      <For each={label.split(/(\d+)/)}>{(part) => (/^\d/.test(part) ? <span class="num">{part}</span> : part)}</For>
    ) : (
      label
    );
  const { t } = useLingui();
  const [open, setOpen] = createSignal(false);
  const [query, setQuery] = createSignal("");
  const [active, setActive] = createSignal(0);
  const [pos, setPos] = createSignal<{ left: number; width: number; top?: number; bottom?: number; max: number }>();
  let button!: HTMLButtonElement;
  let panel: HTMLDivElement | undefined;
  let list: HTMLDivElement | undefined;

  const current = () => props.options.find((o) => o.value === props.value);
  const searchable = () => props.options.length > 8;
  const shown = () => {
    const q = query().trim().toLowerCase();
    return q ? props.options.filter((o) => o.label.toLowerCase().includes(q)) : props.options;
  };

  function place() {
    const r = button.getBoundingClientRect();
    const below = window.innerHeight - r.bottom - 12;
    const above = r.top - 12;
    const width = Math.max(r.width, 220);
    const left = Math.min(r.left, window.innerWidth - width - 8);
    // open downwards unless there's clearly more room above
    if (below >= 240 || below >= above) setPos({ left, width, top: r.bottom + 6, max: Math.min(320, below) });
    else setPos({ left, width, bottom: window.innerHeight - r.top + 6, max: Math.min(320, above) });
  }

  function show() {
    if (props.disabled) return;
    place();
    setQuery("");
    setActive(Math.max(0, props.options.findIndex((o) => o.value === props.value)));
    setOpen(true);
  }

  function pick(o: DropdownOption<T>) {
    if (o.disabled) return;
    props.onChange(o.value);
    setOpen(false);
    button.focus();
  }

  function onKey(e: KeyboardEvent) {
    if (!open()) {
      if (["Enter", " ", "ArrowDown", "ArrowUp"].includes(e.key)) {
        e.preventDefault();
        show();
      }
      return;
    }
    const items = shown();
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      button.focus();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => Math.min(items.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const o = items[active()];
      if (o) pick(o);
    }
  }

  createEffect(() => {
    if (!open()) return;
    const outside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (!panel?.contains(target) && !button.contains(target)) setOpen(false);
    };
    const reflow = (e: Event) => {
      // scrolling inside the list itself shouldn't close it
      if (e.type === "scroll" && panel?.contains(e.target as Node)) return;
      setOpen(false);
    };
    document.addEventListener("mousedown", outside, true);
    window.addEventListener("resize", reflow);
    window.addEventListener("scroll", reflow, true);
    onCleanup(() => {
      document.removeEventListener("mousedown", outside, true);
      window.removeEventListener("resize", reflow);
      window.removeEventListener("scroll", reflow, true);
    });
  });

  // keep the highlighted row in view
  createEffect(() => {
    if (!open()) return;
    const el = list?.querySelectorAll("[data-row]")[active()] as HTMLElement | undefined;
    el?.scrollIntoView({ block: "nearest" });
  });

  return (
    <>
      <Field
        ref={button}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open()}
        aria-label={props.label}
        disabled={props.disabled}
        data-open={open() ? "" : undefined}
        style={{ width: props.width, "min-width": props.width?.endsWith("px") ? props.width : undefined }}
        onClick={() => (open() ? setOpen(false) : show())}
        onKeyDown={onKey}
      >
        <Show when={current()?.icon}>
          <Symbol size={18}>{current()!.icon!}</Symbol>
        </Show>
        <span class="value" data-placeholder={current() ? undefined : ""}>
          {current() ? text(current()!.label) : (props.placeholder ?? t`Select…`)}
        </span>
        <span class="chev">
          <Symbol size={20}>expand_more</Symbol>
        </span>
      </Field>

      <Show when={open() && pos()}>
        <Portal mount={document.getElementById("floating") ?? document.body}>
          <Panel
            ref={panel}
            role="listbox"
            data-up={pos()!.bottom !== undefined ? "" : undefined}
            style={{
              left: `${pos()!.left}px`,
              width: `${pos()!.width}px`,
              top: pos()!.top !== undefined ? `${pos()!.top}px` : undefined,
              bottom: pos()!.bottom !== undefined ? `${pos()!.bottom}px` : undefined,
              "max-height": `${pos()!.max}px`,
            }}
            onKeyDown={onKey}
          >
            <Show when={searchable()}>
              <label class="search">
                <Symbol size={16}>search</Symbol>
                <input
                  ref={(el) => setTimeout(() => el.focus())}
                  placeholder={t`Search`}
                  value={query()}
                  onInput={(e) => {
                    setQuery(e.currentTarget.value);
                    setActive(0);
                  }}
                />
              </label>
            </Show>
            <div class="list" ref={list}>
              <For each={shown()} fallback={<div class="none">{t`Nothing found`}</div>}>
                {(o, i) => (
                  <div
                    data-row
                    role="option"
                    aria-selected={o.value === props.value}
                    data-active={active() === i() ? "" : undefined}
                    data-selected={o.value === props.value ? "" : undefined}
                    data-disabled={o.disabled ? "" : undefined}
                    onMouseEnter={() => setActive(i())}
                    onClick={() => pick(o)}
                  >
                    <Show when={o.icon}>
                      <Symbol size={18}>{o.icon!}</Symbol>
                    </Show>
                    <span class="label">
                      <span>{text(o.label)}</span>
                      <Show when={o.hint}>
                        <small>{o.hint}</small>
                      </Show>
                    </span>
                    <Show when={o.value === props.value}>
                      <span class="tick">
                        <Symbol size={18}>check</Symbol>
                      </span>
                    </Show>
                  </div>
                )}
              </For>
            </div>
          </Panel>
        </Portal>
      </Show>
    </>
  );
}

const Field = styled("button", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    minWidth: "200px",
    height: "40px",
    padding: "0 8px 0 12px",
    border: "none",
    borderRadius: "10px",
    cursor: "pointer",
    font: "inherit",
    fontSize: "14px",
    fontWeight: 500,
    textAlign: "left",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container-high)",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
    transition: "box-shadow 0.12s, background 0.12s",
    _hover: { background: "var(--md-sys-color-surface-container-highest)" },
    _focusVisible: { outline: "none", boxShadow: "inset 0 0 0 2px var(--md-sys-color-primary)" },
    "&[data-open]": { boxShadow: "inset 0 0 0 2px var(--md-sys-color-primary)" },
    _disabled: { opacity: 0.55, cursor: "default" },
    "& .value": { flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
    "& .num": { fontFamily: "var(--fonts-monospace, monospace)" },
    "& .value[data-placeholder]": { color: "var(--md-sys-color-outline)" },
    "& .chev": { display: "grid", color: "var(--md-sys-color-on-surface-variant)", transition: "transform 0.15s" },
    "&[data-open] .chev": { transform: "rotate(180deg)" },
  },
});

const Panel = styled("div", {
  base: {
    position: "fixed",
    zIndex: 10001,
    display: "flex",
    flexDirection: "column",
    padding: "6px",
    borderRadius: "8px",
    fontSize: "14px",
    fontWeight: 500,
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container-lowest, var(--md-sys-color-surface-container))",
    boxShadow: "0 8px 24px rgba(0, 0, 0, 0.35), 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
    userSelect: "none",
    animation: "gangioPopIn 0.14s cubic-bezier(.22,1,.36,1) both",
    transformOrigin: "top center",
    "&[data-up]": { transformOrigin: "bottom center" },
    "& .search": {
      display: "flex",
      alignItems: "center",
      gap: "6px",
      flexShrink: 0,
      height: "32px",
      margin: "0 0 6px",
      padding: "0 8px",
      borderRadius: "6px",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "var(--md-sys-color-surface-container-high)",
    },
    "& .search input": {
      flex: 1,
      minWidth: 0,
      border: "none",
      outline: "none",
      font: "inherit",
      fontSize: "13.5px",
      color: "var(--md-sys-color-on-surface)",
      background: "transparent",
    },
    "& .list": {
      display: "flex",
      flexDirection: "column",
      gap: "1px",
      minHeight: 0,
      overflowY: "auto",
      scrollbarColor: "color-mix(in srgb, var(--md-sys-color-on-surface) 20%, transparent) transparent",
    },
    "& [data-row]": {
      display: "flex",
      alignItems: "center",
      gap: "10px",
      flexShrink: 0,
      minHeight: "32px",
      padding: "6px 8px",
      borderRadius: "4px",
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& [data-row][data-active]": {
      color: "var(--md-sys-color-on-surface)",
      background: "color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
    },
    "& [data-row][data-selected]": { color: "var(--md-sys-color-on-surface)" },
    "& [data-row][data-disabled]": { opacity: 0.4, cursor: "default" },
    "& .label": { flex: 1, minWidth: 0, display: "flex", flexDirection: "column", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
    "& .num": { fontFamily: "var(--fonts-monospace, monospace)" },
    "& .label small": { fontSize: "12px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .tick": { display: "grid", color: "var(--md-sys-color-primary)" },
    "& .none": { padding: "10px 8px", fontSize: "13px", color: "var(--md-sys-color-on-surface-variant)" },
  },
});
