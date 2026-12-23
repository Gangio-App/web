import { Accessor, For, Setter, Show, createEffect, createSignal, on, onCleanup, onMount } from "solid-js";

import { useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { SettingsEntry, SettingsList } from "..";
import { useSettingsNavigation } from "../Settings";

import { scrollToSection } from "./Section";

const CLASSIC_KEY = "gangio:settings_classic";

/** Whether the person switched back to the old settings sidebar */
export const useClassicSettings = () => {
  try {
    return localStorage.getItem(CLASSIC_KEY) === "1";
  } catch {
    return false;
  }
};

export function setClassicSettings(on: boolean) {
  try {
    if (on) localStorage.setItem(CLASSIC_KEY, "1");
    else localStorage.removeItem(CLASSIC_KEY);
  } catch {
    // storage blocked, nothing to remember
  }
}

/**
 * Settings sidebar: search, grouped pages, and the open page's sections
 */
export function SettingsSidebar(props: {
  list: Accessor<SettingsList<unknown>>;
  setPage: Setter<string | undefined>;
  page: Accessor<string | undefined>;
  autoSelectFirst?: boolean;
}) {
  const { t } = useLingui();
  const { navigate } = useSettingsNavigation();
  const [query, setQuery] = createSignal("");
  const [section, setSection] = createSignal<string>();

  onMount(() => {
    if (props.autoSelectFirst !== false && !props.page()) {
      const first = props.list().entries.flatMap((c) => c.entries).find((e) => e.id && !e.hidden);
      if (first?.id) props.setPage(first.id);
    }
  });

  const isOpen = (entry: SettingsEntry) => props.page()?.split("/")[0] === entry.id?.split("/")[0];

  /* ---------- search: match on the rendered text plus keywords ---------- */
  const rows = new Map<HTMLElement, SettingsEntry>();
  let root: HTMLDivElement | undefined;

  createEffect(
    on(query, (raw) => {
      const q = raw.trim().toLocaleLowerCase();
      for (const [el, entry] of rows) {
        const hay = `${el.parentElement!.textContent ?? ""} ${entry.keywords ?? ""}`.toLocaleLowerCase();
        el.parentElement!.toggleAttribute("data-hidden", !!q && !hay.includes(q));
      }
      root?.querySelectorAll<HTMLElement>("[data-group]").forEach((group) => {
        const any = group.querySelector("[data-row]:not([data-hidden])");
        group.toggleAttribute("data-hidden", !any);
      });
    }),
  );

  /* ---------- which section is on screen ---------- */
  createEffect(
    on(props.page, () => {
      setSection(undefined);
      let observer: IntersectionObserver | undefined;
      const timer = setTimeout(() => {
        const els = document.querySelectorAll<HTMLElement>("[data-section]");
        if (!els.length) return;
        const visible = new Map<string, number>();
        observer = new IntersectionObserver(
          (items) => {
            for (const i of items) {
              const id = (i.target as HTMLElement).dataset.section!;
              if (i.isIntersecting) visible.set(id, i.boundingClientRect.top);
              else visible.delete(id);
            }
            const top = [...visible.entries()].sort((a, b) => a[1] - b[1])[0];
            if (top) setSection(top[0]);
          },
          { rootMargin: "-10% 0px -55% 0px" },
        );
        els.forEach((el) => observer!.observe(el));
      }, 350);
      onCleanup(() => {
        clearTimeout(timer);
        observer?.disconnect();
      });
    }),
  );

  function open(entry: SettingsEntry, sectionId?: string) {
    if (!isOpen(entry)) navigate(entry);
    if (sectionId) {
      setSection(sectionId);
      setTimeout(() => scrollToSection(sectionId), isOpen(entry) ? 0 : 300);
    }
  }

  return (
    <Base>
      <div use:invisibleScrollable>
        <Content ref={root}>
          {props.list().prepend}

          <Search>
            <Symbol size={18}>search</Symbol>
            <input
              value={query()}
              onInput={(e) => setQuery(e.currentTarget.value)}
              placeholder={t`Search settings`}
              aria-label={t`Search settings`}
            />
            <Show when={query()}>
              <button type="button" aria-label={t`Clear`} onClick={() => setQuery("")}>
                <Symbol size={16}>close</Symbol>
              </button>
            </Show>
          </Search>

          <For each={props.list().entries}>
            {(category) => (
              <Show when={!category.hidden}>
                <Group data-group="">
                  <Show when={category.title}>
                    <h4>{category.title}</h4>
                  </Show>
                  <For each={category.entries}>
                    {(entry) => (
                      <Show when={!entry.hidden}>
                        <div data-row="">
                          <Row
                            ref={(el) => {
                              rows.set(el, entry);
                              onCleanup(() => rows.delete(el));
                            }}
                            aria-selected={isOpen(entry) && !query()}
                            data-danger={entry.id === "logout" ? "" : undefined}
                            onClick={() => open(entry)}
                          >
                            <span class="icon">{entry.icon}</span>
                            <span class="title">{entry.title}</span>
                            <Show when={entry.badge}>
                              <span class="badge">{entry.badge}</span>
                            </Show>
                            <Show when={entry.href}>
                              <Symbol size={16}>open_in_new</Symbol>
                            </Show>
                          </Row>
                          <Show when={entry.sections?.length}>
                            <Sections data-collapsed={isOpen(entry) || query() ? undefined : ""}>
                              <For each={entry.sections}>
                                {(s) => (
                                  <button
                                    type="button"
                                    data-active={isOpen(entry) && section() === s.id ? "" : undefined}
                                    onClick={() => open(entry, s.id)}
                                  >
                                    {s.title}
                                  </button>
                                )}
                              </For>
                            </Sections>
                          </Show>
                        </div>
                      </Show>
                    )}
                  </For>
                </Group>
              </Show>
            )}
          </For>

          {props.list().append}
        </Content>
      </div>
    </Base>
  );
}

const Base = styled("div", {
  base: {
    display: "flex",
    flex: "0 0 auto",
    minHeight: 0,
    height: "100%",
    overflowY: "auto",
    paddingLeft: "12px",
    justifyContent: "flex-end",
    background: "var(--md-sys-color-surface-container-highest)",
    "@media (max-width: 768px)": {
      flex: "1 1 auto",
      paddingLeft: 0,
      justifyContent: "stretch",
      overflowY: "auto",
      // the bar above takes its share
      height: "auto",
      background: "none",
      "& > *": { flex: 1, minWidth: 0 },
    },
  },
});

const Content = styled("div", {
  base: {
    width: "260px",
    padding: "20px 12px 24px 0",
    display: "flex",
    flexDirection: "column",
    gap: "14px",
    "& [data-hidden]": { display: "none !important" },
    "@media (max-width: 768px)": {
      width: "100%",
      padding: "4px 12px calc(32px + env(safe-area-inset-bottom))",
      gap: "18px",
    },
  },
});

const Search = styled("label", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    height: "38px",
    padding: "0 10px",
    borderRadius: "12px",
    color: "var(--md-sys-color-on-surface-variant)",
    background: "var(--md-sys-color-surface-container-high)",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 6%, transparent)",
    transition: "box-shadow 0.15s",
    "&:focus-within": { boxShadow: "inset 0 0 0 2px var(--md-sys-color-primary)" },
    "& input": {
      flex: 1,
      minWidth: 0,
      border: "none",
      outline: "none",
      background: "transparent",
      font: "inherit",
      fontSize: "14px",
      // under 16px iPhones zoom the page in
      "@media (max-width: 768px)": { fontSize: "16px" },
      color: "var(--md-sys-color-on-surface)",
      "&::placeholder": { color: "var(--md-sys-color-on-surface-variant)", opacity: 0.7 },
    },
    "& button": {
      display: "grid",
      placeItems: "center",
      width: "22px",
      height: "22px",
      border: "none",
      borderRadius: "50%",
      cursor: "pointer",
      color: "inherit",
      background: "color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
    },
  },
});

const Group = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "2px",
    "& h4": {
      margin: "0 10px 4px",
      fontSize: "11px",
      fontWeight: 800,
      letterSpacing: "0.06em",
      textTransform: "uppercase",
      color: "var(--md-sys-color-outline)",
    },
  },
});

const Row = styled("a", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    minWidth: 0,
    padding: "7px 10px",
    borderRadius: "12px",
    cursor: "pointer",
    userSelect: "none",
    fontSize: "14px",
    fontWeight: 600,
    color: "var(--md-sys-color-on-surface-variant)",
    fill: "currentColor",
    transition: "background 0.12s, color 0.12s",
    "& .icon": { display: "grid", placeItems: "center", width: "22px", flexShrink: 0 },
    "& .icon svg": { flexShrink: 0 },
    "& .title": { flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
    "& .badge": {
      flexShrink: 0,
      padding: "1px 7px",
      borderRadius: "999px",
      fontSize: "10px",
      fontWeight: 900,
      letterSpacing: "0.04em",
      textTransform: "uppercase",
      color: "var(--md-sys-color-on-primary)",
      background: "var(--md-sys-color-primary)",
    },
    _hover: {
      color: "var(--md-sys-color-on-surface)",
      background: "color-mix(in srgb, var(--md-sys-color-on-surface) 7%, transparent)",
    },
    "&[aria-selected=true]": {
      color: "var(--md-sys-color-on-primary-container)",
      background: "var(--md-sys-color-primary-container)",
    },
    "&[data-danger]": { color: "var(--md-sys-color-error)" },
    "@media (max-width: 768px)": { padding: "12px 12px", fontSize: "15px" },
  },
});

const Sections = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    margin: "4px 0 6px 21px",
    paddingLeft: "10px",
    borderLeft: "2px solid var(--md-sys-color-outline-variant)",
    animation: "gangioFadeUp 0.2s ease-out both",
    "&[data-collapsed]": { display: "none" },
    "& button": {
      position: "relative",
      padding: "6px 10px",
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "13px",
      fontWeight: 600,
      textAlign: "left",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "transparent",
      _hover: { color: "var(--md-sys-color-on-surface)", background: "color-mix(in srgb, var(--md-sys-color-on-surface) 6%, transparent)" },
    },
    "& button[data-active]": {
      color: "var(--md-sys-color-on-surface)",
      _before: {
        content: '""',
        position: "absolute",
        left: "-12px",
        top: "6px",
        bottom: "6px",
        width: "2px",
        borderRadius: "2px",
        background: "var(--md-sys-color-primary)",
      },
    },
  },
});
