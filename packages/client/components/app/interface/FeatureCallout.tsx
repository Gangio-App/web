import { JSX, Show, createEffect, createResource, createSignal, onCleanup, onMount } from "solid-js";
import { Portal } from "solid-js/web";

import { useLingui } from "@lingui-solid/solid/macro";
import { useNavigate } from "@solidjs/router";
import { styled } from "styled-system/jsx";

import { useModals } from "@revolt/modal";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { useActiveGenesis } from "./GenesisIcon";
import { VibeEmojis } from "./vibes/VibeEmojis";

/**
 * Gangio's "something new for you" callout: a card that pops up above the
 * user panel with art, a title, a line of text and up to two buttons.
 * Used by the server tag offer and by feature news; reuse it for anything
 * new that deserves a one-time nudge.
 */
export function FeatureCallout(props: {
  anchor: HTMLElement;
  genesisTab?: boolean;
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
  const [leaving, setLeaving] = createSignal(false);

  // play the exit, then let the owner remove the card
  function leave(then: () => void) {
    if (leaving()) return;
    setLeaving(true);
    setTimeout(then, 170);
  }

  function measure() {
    const tab = props.genesisTab && document.querySelector('a[href="/genesis"]')?.getBoundingClientRect();
    if (tab && tab.width >= 210 && tab.top >= 0 && tab.bottom + 350 < window.innerHeight) {
      return { left: `${tab.left}px`, width: `${tab.width}px`, top: `${tab.bottom + 10}px` };
    }
    const r = props.anchor.getBoundingClientRect();
    return { left: `${r.left}px`, width: `${r.width}px`, bottom: `${window.innerHeight - r.top + 12}px` };
  }
  const onResize = () => setPos(measure());
  onMount(() => {
    window.addEventListener("resize", onResize);
    if (props.genesisTab) window.addEventListener("scroll", onResize, true);
  });
  onCleanup(() => window.removeEventListener("scroll", onResize, true));
  onCleanup(() => window.removeEventListener("resize", onResize));

  return (
    <Portal>
      <Callout data-below={pos().top ? "" : undefined} style={pos()} role="dialog" data-leaving={leaving() ? "" : undefined}>
        <button class="x" aria-label={t`Close`} onClick={() => leave(() => props.onClose())}>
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
        <Show when={props.primary}>
          {(p) => (
            <button class="primary" disabled={p().disabled} onClick={() => leave(() => p().onClick())}>
              {p().label}
            </button>
          )}
        </Show>
        <Show when={props.secondary}>
          {(s) => (
            <button class="secondary" onClick={() => leave(() => s().onClick())}>
              {s().label}
            </button>
          )}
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
export function FeatureNews(props: { anchor: HTMLElement; hidden: boolean; onShow?: (shown: boolean) => void }) {
  const navigate = useNavigate();
  const { openModal, closeAll } = useModals();
  const { t } = useLingui();
  const member = useActiveGenesis();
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

  const item = (): NewsItem | undefined => {
    if (!ready() || props.hidden) return;
    const id = "genesis-orbit-v1:" + member();
    if (member() && !closed().includes(id)) {
      return {
        id, title: "Genesis Orbit",
        body: t`Your new animated profile set is ready. Wear it with Genesis.`,
        cta: t`View set`, action: "genesis",
        cta2: t`Open Decorations`, action2: "settings:decorations",
      };
    }
    return news()?.find(n => !closed().includes(n.id));
  };

  createEffect(() => props.onShow?.(!!item()));

  const dismiss = (id: string) => {
    const next = [...new Set([...closed(), id])];
    setClosed(next);
    localStorage.setItem(DISMISSED_NEWS, JSON.stringify(next));
  };

  function run(id: string, action?: string) {
    dismiss(id);
    if (!action) return;
    const [kind, arg] = [action.split(":")[0], action.slice(action.indexOf(":") + 1)];
    if (kind === "genesis") {
      closeAll();
      navigate("/genesis#orbit");
      requestAnimationFrame(() => document.getElementById("orbit")?.scrollIntoView({ block: "center" }));
    } else if (kind === "settings") {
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
          genesisTab={n.action === "genesis"}
          badge={<NewBadge />}
          art={
            n.action === "genesis" ? (
              <img src="/shop-assets/genesis-orbit/crest.webp" width={140} height={63} alt="" />
            ) : n.emojis?.length ? (
              <VibeEmojis
                vibe={{ emojis: n.emojis.map((u) => ({ u })), animation: n.animation ?? "bounce", text: "" }}
                size={30}
                style={{ gap: "10px" }}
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

const Callout = styled("div", {
  base: {
    position: "fixed",
    zIndex: 50,
    boxSizing: "border-box",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "8px",
    padding: "28px 18px 18px",
    borderRadius: "16px",
    textAlign: "center",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container-high)",
    boxShadow: "0 12px 32px -8px rgba(0, 0, 0, 0.5), inset 0 0 0 1px rgba(255, 255, 255, 0.05)",
    animation: "tagOfferIn 0.32s cubic-bezier(.34,1.56,.64,1)",
    transformOrigin: "bottom center",
    "&[data-leaving]": {
      animation: "tagOfferOut 0.17s cubic-bezier(.4, 0, 1, 1) forwards",
      pointerEvents: "none",
    },

    // the content arrives one piece after another
    "& > .art, & > .title, & > .text, & > button.primary, & > button.secondary": {
      // backwards only, so hover transforms still work once it has played
      animation: "gangioNoteIn 0.34s cubic-bezier(.23, 1, .32, 1) backwards",
    },
    "& > .art": { animationName: "tagArtIn", animationDuration: "0.5s", animationDelay: "0.06s", animationTimingFunction: "cubic-bezier(.34, 1.56, .64, 1)" },
    "& > .title": { animationDelay: "0.12s" },
    "& > .text": { animationDelay: "0.16s" },
    "& > button.primary": { animationDelay: "0.2s" },
    "& > button.secondary": { animationDelay: "0.24s" },

    "&[data-below]::after": { top: "-6px", bottom: "auto" },
    "&::after": {
      content: '""',
      position: "absolute",
      bottom: "-6px",
      left: "28px",
      width: "12px",
      height: "12px",
      transform: "rotate(45deg)",
      background: "var(--md-sys-color-surface-container-high)",
    },

    "& .x": {
      position: "absolute",
      top: "8px",
      right: "8px",
      display: "grid",
      placeItems: "center",
      width: "28px",
      height: "28px",
      border: "none",
      borderRadius: "50%",
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "transparent",
      transition: "background-color var(--transitions-fast), transform 0.25s cubic-bezier(.23, 1, .32, 1), color var(--transitions-fast)",
      "&:hover": {
        color: "var(--md-sys-color-on-surface)",
        background: "var(--md-sys-color-surface-container-highest)",
        transform: "rotate(90deg)",
      },
    },

    "& .badge": {
      position: "absolute",
      top: "12px",
      left: "14px",
      padding: "2px 8px",
      borderRadius: "999px",
      fontSize: "10px",
      fontWeight: 900,
      letterSpacing: "0.05em",
      color: "var(--md-sys-color-on-primary)",
      background: "var(--md-sys-color-primary)",
    },

    "& .art": {
      padding: "10px 16px",
      borderRadius: "12px",
      background: "var(--md-sys-color-surface-container-highest)",
      margin: "4px 0 10px",
      transition: "transform 0.3s cubic-bezier(.34, 1.56, .64, 1)",
      "&:hover": { transform: "scale(1.06) rotate(-2deg)" },
    },

    "& .title": { fontSize: "15px", fontWeight: 700, lineHeight: 1.3 },
    "& .text": {
      fontSize: "13px",
      lineHeight: 1.4,
      color: "var(--md-sys-color-on-surface-variant)",
      marginBottom: "6px",
    },

    "& button.primary, & button.secondary": {
      width: "100%",
      padding: "10px",
      border: "none",
      borderRadius: "10px",
      fontSize: "14px",
      fontWeight: 600,
      cursor: "pointer",
      transition:
        "filter var(--transitions-fast), transform 0.15s cubic-bezier(.23, 1, .32, 1), background-color var(--transitions-fast)",
      "&:hover": { filter: "brightness(1.1)", transform: "translateY(-1px)" },
      "&:active": { transform: "scale(0.97)" },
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
