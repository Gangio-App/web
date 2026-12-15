import { For, JSX, Show, createMemo, createSignal, onCleanup, onMount } from "solid-js";
import { Portal } from "solid-js/web";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

/** Gangio is 13+ */
export const MIN_AGE = 13;

/** Kept until the first login, when it is saved to the account */
export const PENDING_DOB_KEY = "gangio:pending_dob";

/**
 * Age in whole years on a given day
 * @param dob YYYY-MM-DD
 */
export function ageOf(dob: string, now = new Date()) {
  const [y, m, d] = dob.split("-").map(Number);
  let age = now.getFullYear() - y;
  if (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d)) age--;
  return age;
}

/**
 * Read the three date-of-birth selects from a form
 * @returns YYYY-MM-DD, or undefined when not complete
 */
export function dobFrom(data: FormData) {
  const y = Number(data.get("dob_year"));
  const m = Number(data.get("dob_month"));
  const d = Number(data.get("dob_day"));
  if (!y || !m || !d) return undefined;
  const date = new Date(y, m - 1, d);
  if (date.getMonth() !== m - 1) return undefined; // e.g. 31 February
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/**
 * Month / Day / Year pickers, like Discord's sign-up
 */
export function DateOfBirth() {
  const { t, i18n } = useLingui();
  const months = createMemo(() => {
    const fmt = new Intl.DateTimeFormat(i18n().locale, { month: "long" });
    return Array.from({ length: 12 }, (_, i) => ({ value: String(i + 1), label: fmt.format(new Date(2000, i, 1)) }));
  });
  const days = Array.from({ length: 31 }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }));
  const thisYear = new Date().getFullYear();
  const years = Array.from({ length: 110 }, (_, i) => {
    const y = String(thisYear - 3 - i);
    return { value: y, label: y };
  });

  return (
    <DobBox>
      <span class="label">
        <Trans>Date of birth</Trans>
      </span>
      <div class="row">
        <Pick name="dob_month" placeholder={t`Month`} options={months()} />
        <Pick name="dob_day" placeholder={t`Day`} options={days} />
        <Pick name="dob_year" placeholder={t`Year`} options={years} />
      </div>
      <span class="hint">
        <Trans>You need to be at least 13. This isn't shown on your profile.</Trans>
      </span>
    </DobBox>
  );
}

/**
 * Our own dropdown: a button and a floating list (native selects use the OS look)
 */
function Pick(props: {
  name?: string;
  placeholder: string;
  options: { value: string; label: string }[];
  /** controlled use: current value and change handler */
  value?: string;
  onChange?: (value: string) => void;
}) {
  const [inner, setInner] = createSignal("");
  const value = () => props.value ?? inner();
  const setValue = (v: string) => (props.onChange ? props.onChange(v) : setInner(v));
  const [open, setOpen] = createSignal(false);
  const [active, setActive] = createSignal(0);
  const [pos, setPos] = createSignal({ left: 0, top: 0, width: 0, up: false });
  let button!: HTMLButtonElement;
  let list: HTMLDivElement | undefined;
  let typed = "";
  let typedAt = 0;

  const label = () => props.options.find((o) => o.value === value())?.label;

  function show() {
    const r = button.getBoundingClientRect();
    const up = window.innerHeight - r.bottom < 260 && r.top > window.innerHeight - r.bottom;
    setPos({ left: r.left, top: up ? r.top - 6 : r.bottom + 6, width: Math.max(r.width, 120), up });
    const i = props.options.findIndex((o) => o.value === value());
    setActive(i < 0 ? 0 : i);
    setOpen(true);
    queueMicrotask(() => list?.querySelector("[data-active]")?.scrollIntoView({ block: "center" }));
  }
  function choose(i: number) {
    const o = props.options[i];
    if (o) setValue(o.value);
    setOpen(false);
    button.focus();
  }
  function move(i: number) {
    const n = Math.max(0, Math.min(props.options.length - 1, i));
    setActive(n);
    list?.children[n]?.scrollIntoView({ block: "nearest" });
  }
  function onKey(e: KeyboardEvent) {
    if (!open()) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
        e.preventDefault();
        show();
      }
      return;
    }
    if (e.key === "ArrowDown") (e.preventDefault(), move(active() + 1));
    else if (e.key === "ArrowUp") (e.preventDefault(), move(active() - 1));
    else if (e.key === "Enter" || e.key === " ") (e.preventDefault(), choose(active()));
    else if (e.key === "Escape" || e.key === "Tab") setOpen(false);
    else if (e.key.length === 1) {
      // type to jump: "ma" finds March / May, "19" finds 1990s
      typed = Date.now() - typedAt > 800 ? e.key : typed + e.key;
      typedAt = Date.now();
      const i = props.options.findIndex((o) => o.label.toLowerCase().startsWith(typed.toLowerCase()));
      if (i >= 0) move(i);
    }
  }

  const close = (e: Event) => {
    if (!open()) return;
    const target = e.target as Node;
    if (button.contains(target) || list?.contains(target)) return;
    setOpen(false);
  };
  onMount(() => {
    document.addEventListener("mousedown", close);
    window.addEventListener("resize", () => setOpen(false));
  });
  onCleanup(() => document.removeEventListener("mousedown", close));

  return (
    <>
      <Show when={props.name}>
        <input type="hidden" name={props.name} value={value()} />
      </Show>
      <button
        ref={button}
        type="button"
        class="pick"
        data-empty={value() ? undefined : ""}
        data-open={open() ? "" : undefined}
        aria-haspopup="listbox"
        aria-expanded={open()}
        aria-label={props.placeholder}
        onClick={() => (open() ? setOpen(false) : show())}
        onKeyDown={onKey}
      >
        <span>{label() ?? props.placeholder}</span>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
          <path d="M7 10l5 5 5-5z" />
        </svg>
      </button>
      <Show when={open()}>
        <Portal>
          <PickList
            ref={list}
            role="listbox"
            style={{
              left: `${pos().left}px`,
              width: `${pos().width}px`,
              ...(pos().up
                ? { bottom: `${window.innerHeight - pos().top}px` }
                : { top: `${pos().top}px` }),
            }}
            onScroll={(e) => e.stopPropagation()}
          >
            <For each={props.options}>
              {(o, i) => (
                <div
                  role="option"
                  aria-selected={o.value === value()}
                  data-active={i() === active() ? "" : undefined}
                  data-selected={o.value === value() ? "" : undefined}
                  onMouseEnter={() => setActive(i())}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => choose(i())}
                >
                  {o.label}
                </div>
              )}
            </For>
          </PickList>
        </Portal>
      </Show>
    </>
  );
}

const PICK_STYLES = {
    "& .pick": {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: "4px",
      minWidth: 0,
      height: "48px",
      padding: "0 8px 0 14px",
      border: "none",
      borderRadius: "13px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "14px",
      textAlign: "left",
      color: "var(--md-sys-color-on-surface)",
      background: "color-mix(in srgb, var(--md-sys-color-surface-container-highest) 70%, transparent)",
      boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 9%, transparent)",
      outline: "none",
      transition: "box-shadow 0.18s cubic-bezier(.23,1,.32,1), background 0.18s",
      _hover: { boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 20%, transparent)" },
      _focusVisible: {
        boxShadow:
          "inset 0 0 0 1.5px var(--md-sys-color-primary), 0 0 0 4px color-mix(in srgb, var(--md-sys-color-primary) 20%, transparent)",
      },
    },
    "& .pick[data-open]": {
      background: "var(--md-sys-color-surface-container-highest)",
      boxShadow:
        "inset 0 0 0 1.5px var(--md-sys-color-primary), 0 0 0 4px color-mix(in srgb, var(--md-sys-color-primary) 20%, transparent)",
    },
    "& .pick > span": { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
    "& .pick[data-empty]": { color: "var(--md-sys-color-outline)" },
    "& .pick svg": { flexShrink: 0, color: "var(--md-sys-color-outline)", transition: "transform 0.2s" },
    "& .pick[data-open] svg": { transform: "rotate(180deg)" },
} as const;

const DobBox = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "6px",
    "& .label": { fontSize: "12px", fontWeight: 800, letterSpacing: "0.04em", textTransform: "uppercase", color: "var(--md-sys-color-on-surface-variant)" },
    "& .row": { display: "grid", gridTemplateColumns: "1.4fr 1fr 1.1fr", gap: "8px" },
    ...PICK_STYLES,
    "& .hint": { fontSize: "12px", color: "var(--md-sys-color-outline)" },
  },
});

/**
 * Our dropdown for anywhere in the app (same look as the date of birth pickers)
 */
export function Dropdown(props: {
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  placeholder?: string;
  width?: string;
}) {
  return (
    <DropBox style={{ width: props.width ?? "200px" }}>
      <Pick
        placeholder={props.placeholder ?? ""}
        options={props.options}
        value={props.value}
        onChange={props.onChange}
      />
    </DropBox>
  );
}

const DropBox = styled("div", {
  base: {
    display: "grid",
    ...PICK_STYLES,
    "& .pick": { ...PICK_STYLES["& .pick"], height: "38px", borderRadius: "10px", fontWeight: 700 },
  },
});

const PickList = styled("div", {
  base: {
    position: "fixed",
    zIndex: 2000,
    maxHeight: "240px",
    overflowY: "auto",
    overscrollBehavior: "contain",
    padding: "6px",
    borderRadius: "14px",
    fontSize: "14px",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container-high)",
    boxShadow: "0 18px 40px -12px rgba(0, 0, 0, 0.55), inset 0 0 0 1px rgba(255, 255, 255, 0.06)",
    scrollbarWidth: "thin",
    scrollbarColor: "color-mix(in srgb, var(--md-sys-color-primary) 60%, transparent) transparent",
    animation: "gangioFadeUp 0.16s ease-out both",
    "& [role=option]": {
      padding: "8px 10px",
      borderRadius: "9px",
      cursor: "pointer",
      whiteSpace: "nowrap",
      userSelect: "none",
    },
    "& [data-active]": { background: "color-mix(in srgb, var(--md-sys-color-primary) 16%, transparent)" },
    "& [data-selected]": { fontWeight: 800, color: "var(--md-sys-color-primary)" },
  },
});

/**
 * Required agreement to the terms
 */
export function TermsCheck() {
  const { t } = useLingui();
  // links are placed into the translated sentence by marker, so any word order works
  const TERMS = String.fromCharCode(1);
  const PRIVACY = String.fromCharCode(2);
  const parts = () =>
    t`I have read and agree to Gangio's ${TERMS} and ${PRIVACY}.`.split(new RegExp(`(${TERMS}|${PRIVACY})`));
  return (
    <Terms>
      <input type="checkbox" name="terms" required />
      <span>
        <For each={parts()}>
          {(part) =>
            part === TERMS ? (
              <a href="/terms" target="_blank">{t`Terms of Service`}</a>
            ) : part === PRIVACY ? (
              <a href="/privacy" target="_blank">{t`Privacy Policy`}</a>
            ) : (
              part
            )
          }
        </For>
      </span>
    </Terms>
  );
}

const Terms = styled("label", {
  base: {
    display: "flex",
    alignItems: "flex-start",
    gap: "10px",
    fontSize: "13px",
    lineHeight: 1.45,
    cursor: "pointer",
    color: "var(--md-sys-color-on-surface-variant)",
    "& input": { flexShrink: 0, width: "18px", height: "18px", marginTop: "1px", accentColor: "var(--md-sys-color-primary)", cursor: "pointer" },
    "& a": { color: "var(--md-sys-color-primary)", fontWeight: 700 },
  },
});

/** Full-width main action */
export const Primary = styled("button", {
  base: {
    width: "100%",
    height: "48px",
    border: "none",
    borderRadius: "13px",
    cursor: "pointer",
    font: "inherit",
    fontSize: "15px",
    fontWeight: 800,
    color: "var(--md-sys-color-on-primary)",
    background: "var(--md-sys-color-primary)",
    boxShadow: "0 10px 24px -12px var(--md-sys-color-primary)",
    transition: "filter 0.15s, transform 0.12s",
    _hover: { filter: "brightness(1.08)" },
    _active: { transform: "scale(0.98)" },
  },
});

/** Small line under the form: "Need an account? Register" */
export function AltLink(props: { children: JSX.Element }) {
  return <Alt>{props.children}</Alt>;
}

const Alt = styled("div", {
  base: {
    fontSize: "14px",
    color: "var(--md-sys-color-on-surface-variant)",
    "& a": { color: "var(--md-sys-color-primary)", fontWeight: 700, _hover: { textDecoration: "underline" } },
  },
});

/** "or" divider with the Steam button */
export function SteamLogin(props: { onClick: () => void }) {
  return (
    <>
      <Or>
        <i />
        <span>
          <Trans>or</Trans>
        </span>
        <i />
      </Or>
      <Steam type="button" onClick={props.onClick}>
        <img src="/assets/socials/steam.svg" alt="" />
        <Trans>Continue with Steam</Trans>
      </Steam>
    </>
  );
}

const Or = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    fontSize: "12px",
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: "0.08em",
    color: "var(--md-sys-color-outline)",
    "& i": { flex: 1, height: "1px", background: "var(--md-sys-color-outline-variant)", opacity: 0.6 },
  },
});

const Steam = styled("button", {
  base: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "10px",
    width: "100%",
    height: "44px",
    border: "none",
    borderRadius: "14px",
    cursor: "pointer",
    font: "inherit",
    fontSize: "14px",
    fontWeight: 700,
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container-highest)",
    transition: "background 0.15s, transform 0.12s",
    "& img": { width: "20px", height: "20px" },
    _hover: { background: "var(--md-sys-color-surface-bright, var(--md-sys-color-surface-container-highest))", transform: "translateY(-1px)" },
  },
});

/**
 * Open the Steam login popup
 */
export function openSteamLogin() {
  const width = 600;
  const height = 800;
  const left = window.screen.width / 2 - width / 2;
  const top = window.screen.height / 2 - height / 2;
  window.open(
    `${window.location.origin}/api/steam/login`,
    "Steam Login",
    `width=${width},height=${height},top=${top},left=${left},scrollbars=yes`,
  );
}
