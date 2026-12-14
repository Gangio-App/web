import { JSX, Show, createResource, createSignal, onCleanup, onMount } from "solid-js";
import { Portal } from "solid-js/web";

import { useLingui } from "@lingui-solid/solid/macro";
import { useNavigate } from "@solidjs/router";
import { styled } from "styled-system/jsx";

import { useModals } from "@revolt/modal";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { VibeEmojis } from "./vibes/VibeEmojis";

/**
 * Gangio's "something new for you" callout: a card that pops up above the
 * user panel with art, a title, a line of text and up to two buttons.
 * Used by the server tag offer and by feature news; reuse it for anything
 * new that deserves a one-time nudge.
 */
export function FeatureCallout(props: {
  anchor: HTMLElement;
  art?: JSX.Element;
  badge?: JSX.Element;
  title: JSX.Element;
  text?: JSX.Element;
  primary?: { label: JSX.Element; onClick: () => void; disabled?: boolean };
  secondary?: { label: JSX.Element; onClick: () => void };
  onClose: () => void;
}) {
  const { t } = useLingui();
  const [pos, setPos] = createSignal(measure());

  function measure() {
    const r = props.anchor.getBoundingClientRect();
    return { left: `${r.left}px`, width: `${r.width}px`, bottom: `${window.innerHeight - r.top + 12}px` };
  }
  const onResize = () => setPos(measure());
  onMount(() => window.addEventListener("resize", onResize));
  onCleanup(() => window.removeEventListener("resize", onResize));

  return (
    <Portal>
      <Callout style={pos()} role="dialog">
        <button class="x" aria-label={t`Close`} onClick={() => props.onClose()}>
          <Symbol size={18}>close</Symbol>
        </button>
        <Show when={props.badge}>
          <span class="badge">{props.badge}</span>
        </Show>
        <Show when={props.art}>
          <div class="art">{props.art}</div>
        </Show>
        <div class="title">{props.title}</div>
        <Show when={props.text}>
          <div class="text">{props.text}</div>
        </Show>
        <Show when={props.primary || props.secondary}>
          <div class="actions">
            <Show when={props.primary}>
              {(p) => (
                <button class="primary" disabled={p().disabled} onClick={() => p().onClick()}>
                  {p().label}
                </button>
              )}
            </Show>
            <Show when={props.secondary}>
              {(s) => (
                <button class="secondary" onClick={() => s().onClick()}>
                  {s().label}
                </button>
              )}
            </Show>
          </div>
        </Show>
      </Callout>
    </Portal>
  );
}

// ==================== FEATURE NEWS ====================

type NewsItem = {
  id: string;
  title: string;
  body?: string;
  emojis?: string[];
  animation?: string;
  cta?: string;
  action?: string;
  cta2?: string;
  action2?: string;
};

const DISMISSED_NEWS = "gangio:news-dismissed";
const dismissedNews = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(DISMISSED_NEWS) || "[]");
  } catch {
    return [];
  }
};

/**
 * Announces new Gangio features (from /api/news/public, managed on the server)
 * once each, with the FeatureCallout. Actions:
 *  - "settings:<page>" opens user settings on that page
 *  - "shop" or "shop:<tab>" opens the Gang Shop
 *  - "url:<https://…>" opens a link
 */
export function FeatureNews(props: { anchor: HTMLElement; hidden: boolean }) {
  const navigate = useNavigate();
  const { openModal, closeAll } = useModals();
  const [closed, setClosed] = createSignal(dismissedNews());
  // let the app settle before popping anything up
  const [ready, setReady] = createSignal(false);
  const timer = setTimeout(() => setReady(true), 2500);
  onCleanup(() => clearTimeout(timer));

  const [news] = createResource(() =>
    fetch("/api/news/public")
      .then((r) => r.json())
      .then((d: { news?: NewsItem[] }) => d.news ?? [])
      .catch(() => [] as NewsItem[]),
  );

  const item = () => (ready() && !props.hidden ? news()?.find((n) => !closed().includes(n.id)) : undefined);

  const dismiss = (id: string) => {
    const next = [...new Set([...closed(), id])];
    setClosed(next);
    localStorage.setItem(DISMISSED_NEWS, JSON.stringify(next));
  };

  function run(id: string, action?: string) {
    dismiss(id);
    if (!action) return;
    const [kind, arg] = [action.split(":")[0], action.slice(action.indexOf(":") + 1)];
    if (kind === "settings") {
      // "settings:typing_vibe" opens the Typing Vibe window straight away
      if (arg === "typing_vibe") openModal({ type: "profile_customize", section: "vibe" });
      else openModal({ type: "settings", config: "user", context: { page: arg } as never });
    } else if (kind === "shop") {
      closeAll();
      navigate(action.includes(":") ? `/shop?tab=${arg}` : "/shop");
    } else if (kind === "url" && /^https:\/\//.test(arg)) {
      window.open(arg, "_blank", "noopener");
    }
  }

  return (
    <Show when={item()} keyed>
      {(n) => (
        <FeatureCallout
          anchor={props.anchor}
          badge={<NewBadge />}
          art={
            n.emojis?.length ? (
              <VibeEmojis
                vibe={{ emojis: n.emojis.map((u) => ({ u })), animation: n.animation ?? "bounce", text: "" }}
                size={20}
                style={{ gap: "4px" }}
              />
            ) : undefined
          }
          title={n.title}
          text={n.body}
          primary={n.cta ? { label: n.cta, onClick: () => run(n.id, n.action) } : undefined}
          secondary={n.cta2 ? { label: n.cta2, onClick: () => run(n.id, n.action2) } : undefined}
          onClose={() => dismiss(n.id)}
        />
      )}
    </Show>
  );
}

function NewBadge() {
  const { t } = useLingui();
  return <>{t`NEW`}</>;
}

/**
 * Compact card: art on the left, words beside it, buttons in one row, so it
 * covers as little of the sidebar as possible
 */
const Callout = styled("div", {
  base: {
    position: "fixed",
    zIndex: 50,
    boxSizing: "border-box",
    display: "grid",
    gridTemplateColumns: "auto 1fr auto",
    gridTemplateAreas: '"art title x" "art text text" "actions actions actions"',
    alignItems: "center",
    columnGap: "10px",
    rowGap: "2px",
    padding: "12px 10px 10px 12px",
    borderRadius: "12px",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container-high)",
    border: "1px solid var(--gangio-divider)",
    boxShadow: "0 8px 24px -8px rgba(0, 0, 0, 0.5)",
    animation: "tagOfferIn 0.2s var(--ease-settle, ease-out)",
    transformOrigin: "bottom center",

    "& .x": {
      gridArea: "x",
      alignSelf: "start",
      display: "grid",
      placeItems: "center",
      width: "24px",
      height: "24px",
      border: "none",
      borderRadius: "50%",
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "transparent",
      transition: "background var(--transitions-fast)",
      "&:hover": { background: "var(--md-sys-color-surface-container-highest)" },
    },

    "& .badge": {
      position: "absolute",
      top: "-8px",
      left: "12px",
      padding: "1px 7px",
      borderRadius: "999px",
      fontSize: "10px",
      fontWeight: 800,
      letterSpacing: "0.05em",
      color: "var(--md-sys-color-on-primary)",
      background: "var(--md-sys-color-primary)",
    },

    "& .art": {
      gridArea: "art",
      alignSelf: "start",
      display: "grid",
      placeItems: "center",
      maxWidth: "96px",
      padding: "6px 8px",
      borderRadius: "10px",
      background: "var(--md-sys-color-surface-container-highest)",
      // big art (a tag chip, a row of emojis) is drawn smaller to fit
      "& > *": { zoom: 0.8 },
    },

    "& .title": { gridArea: "title", fontSize: "14px", fontWeight: 700, lineHeight: 1.3 },
    "& .text": {
      gridArea: "text",
      alignSelf: "start",
      fontSize: "12.5px",
      lineHeight: 1.4,
      color: "var(--md-sys-color-on-surface-variant)",
    },

    "& .actions": {
      gridArea: "actions",
      display: "flex",
      gap: "6px",
      marginTop: "8px",
    },
    "& button.primary, & button.secondary": {
      flex: 1,
      padding: "7px 10px",
      border: "none",
      borderRadius: "8px",
      fontSize: "13px",
      fontWeight: 600,
      cursor: "pointer",
      transition: "filter var(--transitions-fast)",
      "&:hover": { filter: "brightness(1.1)" },
      "&:disabled": { opacity: 0.6, cursor: "default" },
    },
    "& button.primary": {
      color: "var(--md-sys-color-on-primary)",
      background: "var(--md-sys-color-primary)",
    },
    "& button.secondary": {
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-highest)",
    },
  },
});
