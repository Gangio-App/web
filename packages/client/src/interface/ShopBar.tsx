import { For, JSX, Show, createEffect, createSignal, on, onCleanup, onMount } from "solid-js";
import { Portal } from "solid-js/web";

import { useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { GangCoin as Coin } from "@revolt/app/interface/GangCoin";
import { SHOP_HERO } from "@revolt/app/interface/ShopArt";
import { useClient } from "@revolt/client";
import { useNavigate } from "@revolt/routing";
import { Header, Tooltip } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import type { Tab } from "./Shop";
import { HeaderIcon } from "./common/CommonHeader";

/**
 * Smoothly count to a number
 */
function CountUp(props: { value: number }) {
  const [shown, setShown] = createSignal(props.value);
  let raf = 0;
  createEffect(
    on(
      () => props.value,
      (to) => {
        cancelAnimationFrame(raf);
        const from = shown();
        const start = performance.now();
        const step = (now: number) => {
          const k = Math.min(1, (now - start) / 650);
          const eased = 1 - Math.pow(1 - k, 3);
          setShown(Math.round(from + (to - from) * eased));
          if (k < 1) raf = requestAnimationFrame(step);
        };
        raf = requestAnimationFrame(step);
      },
      { defer: true },
    ),
  );
  onCleanup(() => cancelAnimationFrame(raf));
  return <>{shown().toLocaleString()}</>;
}

/** Quests, challenges and earning share the last tab */
const shown = (tab?: Tab) => (tab === "challenges" || tab === "earn" ? "quests" : tab);

const BROWSE_TABS: Tab[] = ["bundles", "frames", "plates", "names", "vibes", "room"];
const isBrowseTab = (tab?: Tab) => !!tab && BROWSE_TABS.includes(tab);

function Buttons(props: { active?: Tab; claimable?: boolean; newTabs?: Partial<Record<Tab, boolean>>; onTab: (tab: Tab) => void; refs?: Partial<Record<Tab, HTMLButtonElement>> }) {
  const { t } = useLingui();
  const tabs = (): [Tab, string][] => [
    ["all", t`Featured`],
    ["bundles", t`Bundles`],
    ["frames", t`Frames`],
    ["plates", t`Nameplates`],
    ["names", t`Name styles`],
    ["vibes", t`Typing Vibes`],
    ["room", t`Voice room`],
    ["quests", t`Earn coins`],
  ];
  return (
    <For each={tabs()}>
      {([id, label]) => (
        <button
          type="button"
          ref={(el) => props.refs && (props.refs[id] = el)}
          data-active={shown(props.active) === id ? "" : undefined}
          onClick={() => props.onTab(id)}
        >
          <span>{label}</span>
          <Show when={(id === "quests" && props.claimable) || props.newTabs?.[id]}>
            <i class="dot" />
          </Show>
        </button>
      )}
    </For>
  );
}

/** The shop's tabs as a row of buttons, where the header has no room for them */
export function ShopTabs(props: { active?: Tab; claimable?: boolean; newTabs?: Partial<Record<Tab, boolean>>; onTab: (tab: Tab) => void }) {
  return (
    <MobileTabs>
      <Buttons active={props.active} claimable={props.claimable} newTabs={props.newTabs} onTab={props.onTab} />
    </MobileTabs>
  );
}

/** The top bar of every shop page: tabs, search, your coins, cart and codes */
export function ShopBar(props: {
  active?: Tab;
  query: string;
  /** put the cursor in the search box (the search began on another page) */
  focusSearch?: boolean;
  onTab: (tab: Tab) => void;
  onSearch: (text: string) => void;
  /** the button in the search box that opens the filters */
  onFilters: () => void;
  filtersOn?: boolean;
  balance?: number;
  /** on the page that sells coins */
  buying?: boolean;
  onCoins: () => void;
  cart: number;
  onCart: () => void;
  claimable?: boolean;
  newTabs?: Partial<Record<Tab, boolean>>;
}) {
  const { t } = useLingui();
  const navigate = useNavigate();
  const refs: Partial<Record<"all" | "browse" | "quests", HTMLButtonElement>> = {};
  const [line, setLine] = createSignal({ left: 0, width: 0 });
  const [megaOpen, setMegaOpen] = createSignal(false);
  const [megaPos, setMegaPos] = createSignal({ top: 58, left: 24 });
  let menuEl: HTMLDivElement | undefined;
  let input!: HTMLInputElement;

  const browseHasNew = () => BROWSE_TABS.some((id) => props.newTabs?.[id]);

  const browseItems = (): { id: Tab; label: string; kind: string }[] => [
    { id: "bundles", label: t`Bundles`, kind: "bundles" },
    { id: "frames", label: t`Frames`, kind: "frames" },
    { id: "plates", label: t`Nameplates`, kind: "plates" },
    { id: "names", label: t`Name styles`, kind: "names" },
    { id: "vibes", label: t`Typing Vibes`, kind: "vibes" },
    { id: "room", label: t`Voice room`, kind: "room" },
  ];

  const activeTopKey = (): "all" | "browse" | "quests" | undefined => {
    const s = shown(props.active);
    if (!s) return undefined;
    if (s === "all") return "all";
    if (s === "quests") return "quests";
    return "browse";
  };

  function toggleMega() {
    if (megaOpen()) {
      setMegaOpen(false);
      return;
    }
    const btn = refs.browse;
    if (btn) {
      const r = btn.getBoundingClientRect();
      setMegaPos({
        top: Math.round(r.bottom + 10),
        left: Math.max(16, Math.min(Math.round(r.left - 24), window.innerWidth - 576)),
      });
    }
    setMegaOpen(true);
  }

  createEffect(() => {
    if (!megaOpen()) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (menuEl?.contains(target) || refs.browse?.contains(target)) return;
      setMegaOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMegaOpen(false);
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    onCleanup(() => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    });
  });

  createEffect(() => {
    const key = activeTopKey();
    const el = key && refs[key];
    setLine((old) => (el ? { left: el.offsetLeft, width: el.offsetWidth } : { left: old.left, width: 0 }));
  });
  onMount(() => {
    if (!props.focusSearch) return;
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  });

  return (
    <Header placement="primary">
      <HeaderIcon>
        <Symbol>storefront</Symbol>
      </HeaderIcon>
      <HeaderBar data-query={props.query ? "" : undefined}>
        <nav class="tabs">
          <span class="ind" style={{ left: `${line().left}px`, width: `${line().width}px` }} />
          <button
            type="button"
            ref={(el) => (refs.all = el)}
            data-active={shown(props.active) === "all" ? "" : undefined}
            onClick={() => {
              setMegaOpen(false);
              props.onTab("all");
            }}
          >
            <span>{t`Featured`}</span>
            <Show when={props.newTabs?.all}>
              <i class="dot" />
            </Show>
          </button>
          <button
            type="button"
            class="browse-btn"
            ref={(el) => (refs.browse = el)}
            data-active={isBrowseTab(props.active) ? "" : undefined}
            data-open={megaOpen() ? "" : undefined}
            aria-expanded={megaOpen()}
            onClick={toggleMega}
          >
            <span>{t`Browse`}</span>
            <Symbol size={17} class="chev">expand_more</Symbol>
            <Show when={browseHasNew()}>
              <i class="dot" />
            </Show>
          </button>
          <button
            type="button"
            ref={(el) => (refs.quests = el)}
            data-active={shown(props.active) === "quests" ? "" : undefined}
            onClick={() => {
              setMegaOpen(false);
              props.onTab("quests");
            }}
          >
            <span>{t`Earn coins`}</span>
            <Show when={props.claimable || props.newTabs?.quests}>
              <i class="dot" />
            </Show>
          </button>
        </nav>
        <Show when={megaOpen()}>
          <Portal>
            <MegaMenu
              ref={menuEl}
              style={{ top: `${megaPos().top}px`, left: `${megaPos().left}px` }}
              role="menu"
            >
              <div class="hero" style={{ "background-image": `url('${SHOP_HERO}')` }}>
                <div class="hero-left">
                  <span class="eyebrow">
                    <Symbol size={13} fill>auto_awesome</Symbol>
                    {t`Gang Shop`}
                  </span>
                  <strong>{t`Browse`}</strong>
                </div>
                <button
                  type="button"
                  class="all-btn"
                  onClick={() => {
                    setMegaOpen(false);
                    props.onTab("all");
                  }}
                >
                  <span>{t`Featured`}</span>
                  <Symbol size={15}>arrow_forward</Symbol>
                </button>
              </div>
              <div class="grid">
                <For each={browseItems()}>
                  {(item) => (
                    <button
                      type="button"
                      class="cat-card"
                      data-kind={item.kind}
                      data-active={shown(props.active) === item.id ? "" : undefined}
                      onClick={() => {
                        setMegaOpen(false);
                        props.onTab(item.id);
                      }}
                    >
                      <span class="art" aria-hidden="true">
                        <Show when={item.kind === "bundles"}>
                          <span class="g-bundles">
                            <i class="card back" />
                            <i class="card front">
                              <Symbol size={18} fill>redeem</Symbol>
                            </i>
                          </span>
                        </Show>
                        <Show when={item.kind === "frames"}>
                          <span class="g-frames">
                            <i class="ring" />
                            <i class="core" />
                          </span>
                        </Show>
                        <Show when={item.kind === "plates"}>
                          <span class="g-plates">
                            <i class="av" />
                            <i class="bar" />
                          </span>
                        </Show>
                        <Show when={item.kind === "names"}>
                          <span class="g-names">Aa</span>
                        </Show>
                        <Show when={item.kind === "vibes"}>
                          <span class="g-vibes">
                            <Symbol size={18} fill>auto_awesome</Symbol>
                            <i class="spark" />
                          </span>
                        </Show>
                        <Show when={item.kind === "room"}>
                          <span class="g-room">
                            <Symbol size={19} fill>weekend</Symbol>
                          </span>
                        </Show>
                      </span>
                      <span class="label">{item.label}</span>
                      <Show when={props.newTabs?.[item.id]}>
                        <i class="cat-dot" />
                      </Show>
                    </button>
                  )}
                </For>
              </div>
            </MegaMenu>
          </Portal>
        </Show>
        <label class="search">
          <Symbol size={18}>search</Symbol>
          <input
            ref={input}
            type="text"
            value={props.query}
            placeholder={t`Search`}
            aria-label={t`Search`}
            onInput={(e) => props.onSearch(e.currentTarget.value)}
            onKeyDown={(e) => e.key === "Escape" && props.onSearch("")}
          />
          <Show when={props.query}>
            <button type="button" aria-label={t`Clear search`} onClick={() => props.onSearch("")}>
              <Symbol size={16}>close</Symbol>
            </button>
          </Show>
          <button type="button" title={t`Filters`} aria-label={t`Filters`} aria-pressed={!!props.filtersOn} data-on={props.filtersOn ? "" : undefined} onClick={() => props.onFilters()}>
            <Symbol size={18}>tune</Symbol>
          </button>
        </label>
        <div class="right">
          <Show when={props.balance !== undefined}>
            <Tip text={t`Buy Gang Coins`}>
              <button type="button" class="wallet" data-on={props.buying ? "" : undefined} onClick={() => props.onCoins()} aria-label={t`Buy Gang Coins`}>
                <Coin size={16} />
                <CountUp value={props.balance!} />
                <Symbol size={16}>add</Symbol>
              </button>
            </Tip>
          </Show>
          <Tip text={t`Cart`}>
            <button class="ghost" type="button" aria-label={t`Cart`} onClick={() => props.onCart()}>
              <Symbol size={18}>shopping_cart</Symbol>
              <Show when={props.cart > 0}>
                <i class="badge">{props.cart}</i>
              </Show>
            </button>
          </Tip>
          <Tip text={t`Redeem a code`}>
            <button class="ghost" type="button" aria-label={t`Redeem a code`} onClick={() => navigate("/genesis")}>
              <Symbol size={18}>confirmation_number</Symbol>
            </button>
          </Tip>
        </div>
      </HeaderBar>
    </Header>
  );
}

function Tip(props: { text: string; children: JSX.Element }) {
  return (
    <Tooltip content={() => props.text} placement="bottom" aria={props.text}>
      {props.children}
    </Tooltip>
  );
}

/** The same bar on pages next to the shop: everything leads back into it */
export function ShopBarLinks(props: { balance?: number; buying?: boolean }) {
  const navigate = useNavigate();
  const client = useClient();
  const inCart = () => {
    try {
      return (JSON.parse(sessionStorage.getItem("gangio:shop-cart:" + client().user?.id) || "[]") as string[]).length;
    } catch {
      return 0;
    }
  };
  return (
    <ShopBar
      query=""
      onTab={(tab) => navigate(`/shop?tab=${tab}`)}
      onSearch={(text) => text && navigate(`/shop?q=${encodeURIComponent(text)}`)}
      onFilters={() => navigate("/shop?filters=1")}
      balance={props.balance}
      buying={props.buying}
      onCoins={() => !props.buying && navigate("/gang-coins/buy")}
      cart={inCart()}
      onCart={() => navigate("/shop?cart=1")}
    />
  );
}

const HeaderBar = styled("div", {
  base: {
    flex: 1,
    minWidth: 0,
    display: "flex",
    alignItems: "center",
    gap: "14px",
    marginLeft: "14px",
    "& .tabs": {
      position: "relative",
      flex: "1 1 auto",
      minWidth: 0,
      display: "flex",
      alignItems: "center",
      gap: "2px",
      overflowX: "auto",
      "&::-webkit-scrollbar": { display: "none" },
    },
    "& .tabs button": {
      position: "relative",
      display: "inline-flex",
      alignItems: "center",
      gap: "5px",
      flexShrink: 0,
      whiteSpace: "nowrap",
      padding: "10px 10px",
      border: "none",
      cursor: "pointer",
      fontSize: "14.5px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface-variant)",
      background: "transparent",
      transition: "color 0.15s",
      _hover: { color: "var(--md-sys-color-on-surface)" },
      "&[data-active], &[data-open]": { color: "var(--md-sys-color-on-surface)" },
      "& .chev": {
        transition: "transform 0.2s cubic-bezier(.22,1,.36,1)",
        marginRight: "-2px",
      },
      "&[data-open] .chev": {
        transform: "rotate(180deg)",
      },
    },
    "& .ind": {
      position: "absolute",
      bottom: 0,
      height: "2.5px",
      borderRadius: "2.5px 2.5px 0 0",
      background: "var(--md-sys-color-primary)",
      transition: "left 0.28s cubic-bezier(.22,1,.36,1), width 0.28s cubic-bezier(.22,1,.36,1)",
    },
    "& .sep": { flexShrink: 0, width: "1px", height: "16px", margin: "0 6px", background: "var(--gangio-divider)" },
    "& .dot": {
      position: "absolute",
      top: "8px",
      right: "5px",
      width: "6px",
      height: "6px",
      borderRadius: "50%",
      background: "#10b981",
    },
    "& .search": {
      flex: "0 100 210px",
      minWidth: "120px",
      display: "flex",
      alignItems: "center",
      gap: "8px",
      height: "34px",
      padding: "0 10px",
      borderRadius: "10px",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "rgba(0, 0, 0, 0.22)",
      boxShadow: "inset 0 0 0 1px rgba(255, 255, 255, 0.08)",
      transition: "box-shadow 0.15s",
      "&:focus-within": { boxShadow: "inset 0 0 0 1.5px #7C5CFF" },
      "& input": { flex: 1, minWidth: 0, border: "none", outline: "none", background: "none", font: "inherit", fontSize: "14px", fontWeight: 500, color: "var(--md-sys-color-on-surface)" },
      "& input::placeholder": { color: "var(--md-sys-color-on-surface-variant)" },
      "& button": { display: "grid", padding: "2px", border: "none", background: "none", color: "inherit", cursor: "pointer", borderRadius: "6px" },
      "& button:hover": { color: "var(--md-sys-color-on-surface)" },
      "& button[data-on]": { color: "#fff", background: "#7C5CFF" },
    },
    "& .right": {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      flexShrink: 0,
    },
    "& .wallet": {
      display: "inline-flex",
      alignItems: "center",
      gap: "7px",
      height: "34px",
      padding: "0 9px",
      border: "none",
      borderRadius: "10px",
      font: "inherit",
      fontSize: "14px",
      fontWeight: 800,
      fontVariantNumeric: "tabular-nums",
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface)",
      background: "rgba(255,255,255,0.08)",
      transition: "background 0.14s",
      _hover: { background: "rgba(255,255,255,0.14)" },
      "&[data-on]": { background: "#5b3fd1" },
    },
    "& .ghost": {
      position: "relative",
      display: "grid",
      placeItems: "center",
      width: "34px",
      height: "34px",
      padding: 0,
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface)",
      background: "rgba(255,255,255,0.08)",
      transition: "background 0.14s",
      _hover: { background: "rgba(255,255,255,0.14)" },
    },
    "& .ghost .badge": {
      position: "absolute",
      top: "-5px",
      right: "-5px",
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      minWidth: "18px",
      height: "18px",
      padding: "0 5px",
      borderRadius: "999px",
      fontStyle: "normal",
      fontSize: "11px",
      fontWeight: 800,
      lineHeight: 1,
      color: "#fff",
      background: "#7C5CFF",
    },
    "@media (max-width: 1360px)": {
      "& .tabs": { display: "none" },
      "& .search": { flex: "1 1 0" },
    },
    "@media (max-width: 480px)": {
      gap: "8px",
      marginLeft: "4px",
      "& .right": { gap: "6px" },
      "& .search": { minWidth: "60px" },
      // the words being typed need the room more
      "&[data-query] .right": { display: "none" },
      "& .wallet span:last-child": { display: "none" },
    },
  },
});

const MobileTabs = styled("nav", {
  base: {
    display: "none",
    "@media (max-width: 1360px)": {
      position: "relative",
      display: "flex",
      gap: "8px",
      overflowX: "auto",
      margin: "12px -24px 0",
      padding: "0 24px 16px",
      scrollbarWidth: "none",
      "&::-webkit-scrollbar": { display: "none" },
    },
    "& button": {
      position: "relative",
      flexShrink: 0,
      height: "38px",
      padding: "0 14px",
      border: "none",
      borderRadius: "11px",
      font: "inherit",
      fontSize: "14px",
      fontWeight: 700,
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "var(--md-sys-color-surface-container-high)",
      "&[data-active]": { color: "#fff", background: "#7C5CFF" },
    },
    "& .dot": { position: "absolute", top: "6px", right: "6px", width: "7px", height: "7px", borderRadius: "50%", background: "#10b981" },
  },
});

/** The tab row under the bar on those pages, for narrower windows */
export function ShopTabsLinks() {
  const navigate = useNavigate();
  return (
    <Beside>
      <ShopTabs onTab={(tab) => navigate(`/shop?tab=${tab}`)} />
    </Beside>
  );
}

const Beside = styled("div", { base: { position: "relative", padding: "0 24px", "@media (max-width: 1360px)": { marginBottom: "14px" } } });

const MegaMenu = styled("div", {
  base: {
    position: "fixed",
    zIndex: 9990,
    width: "min(560px, calc(100vw - 32px))",
    borderRadius: "20px",
    overflow: "hidden",
    background: "rgba(20, 21, 32, 0.96)",
    backdropFilter: "blur(18px)",
    boxShadow: "0 24px 60px rgba(0, 0, 0, 0.65), inset 0 0 0 1px rgba(255, 255, 255, 0.1)",
    color: "var(--md-sys-color-on-surface)",
    "& .hero": {
      position: "relative",
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      padding: "16px 18px",
      backgroundSize: "cover",
      backgroundPosition: "center",
      "&::before": {
        content: '""',
        position: "absolute",
        inset: 0,
        background: "linear-gradient(90deg, rgba(16, 17, 28, 0.92) 0%, rgba(16, 17, 28, 0.62) 100%)",
      },
      "& > *": { position: "relative", zIndex: 1 },
    },
    "& .hero-left": {
      display: "flex",
      flexDirection: "column",
      gap: "2px",
      "& .eyebrow": {
        display: "inline-flex",
        alignItems: "center",
        gap: "5px",
        fontSize: "11px",
        fontWeight: 800,
        letterSpacing: "0.06em",
        textTransform: "uppercase",
        color: "#c4b5fd",
      },
      "& strong": {
        fontSize: "18px",
        fontWeight: 900,
        letterSpacing: "-0.02em",
        color: "#fff",
      },
    },
    "& .all-btn": {
      display: "inline-flex",
      alignItems: "center",
      gap: "5px",
      height: "32px",
      padding: "0 12px",
      borderRadius: "999px",
      border: "none",
      cursor: "pointer",
      fontSize: "12.5px",
      fontWeight: 800,
      color: "#fff",
      background: "rgba(255, 255, 255, 0.14)",
      backdropFilter: "blur(6px)",
      transition: "background 0.15s",
      _hover: { background: "rgba(124, 92, 255, 0.85)" },
    },
    "& .grid": {
      display: "grid",
      gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
      gap: "8px",
      padding: "12px",
    },
    "& .cat-card": {
      position: "relative",
      display: "flex",
      alignItems: "center",
      gap: "12px",
      padding: "10px 12px",
      borderRadius: "14px",
      border: "none",
      cursor: "pointer",
      textAlign: "left",
      color: "var(--md-sys-color-on-surface)",
      background: "rgba(255, 255, 255, 0.04)",
      boxShadow: "inset 0 0 0 1px rgba(255, 255, 255, 0.06)",
      transition: "background 0.15s, box-shadow 0.15s, transform 0.15s",
      _hover: {
        background: "rgba(124, 92, 255, 0.12)",
        boxShadow: "inset 0 0 0 1px rgba(124, 92, 255, 0.4)",
        transform: "translateY(-1px)",
      },
      "&[data-active]": {
        background: "rgba(124, 92, 255, 0.18)",
        boxShadow: "inset 0 0 0 1.5px #7c5cff",
      },
    },
    "& .label": {
      fontSize: "14px",
      fontWeight: 800,
      letterSpacing: "-0.01em",
      minWidth: 0,
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
    "& .cat-dot": {
      marginLeft: "auto",
      flexShrink: 0,
      width: "7px",
      height: "7px",
      borderRadius: "50%",
      background: "#10b981",
      boxShadow: "0 0 8px rgba(16, 185, 129, 0.7)",
    },
    "& .art": {
      flexShrink: 0,
      width: "44px",
      height: "44px",
      borderRadius: "12px",
      display: "grid",
      placeItems: "center",
      background: "rgba(0, 0, 0, 0.34)",
      boxShadow: "inset 0 0 0 1px rgba(255, 255, 255, 0.08)",
      overflow: "hidden",
    },
    "& .g-bundles": {
      position: "relative",
      width: "30px",
      height: "30px",
      "& .card": {
        position: "absolute",
        inset: 0,
        borderRadius: "8px",
      },
      "& .back": {
        transform: "rotate(-10deg) translate(-2px, 1px)",
        background: "linear-gradient(135deg, #f59e0b, #ec4899)",
        opacity: 0.7,
      },
      "& .front": {
        display: "grid",
        placeItems: "center",
        color: "#fff",
        background: "linear-gradient(135deg, #7c5cff, #a855f7)",
        boxShadow: "0 3px 10px rgba(124, 92, 255, 0.45)",
      },
    },
    "& .g-frames": {
      position: "relative",
      width: "30px",
      height: "30px",
      display: "grid",
      placeItems: "center",
      "& .ring": {
        position: "absolute",
        inset: 0,
        borderRadius: "50%",
        background: "conic-gradient(from 0deg, #7c5cff, #ff68d2, #38bdf8, #7c5cff)",
      },
      "& .core": {
        position: "relative",
        width: "22px",
        height: "22px",
        borderRadius: "50%",
        background: "#191b28",
      },
    },
    "& .g-plates": {
      width: "34px",
      height: "20px",
      borderRadius: "6px",
      padding: "0 4px",
      display: "flex",
      alignItems: "center",
      gap: "4px",
      background: "linear-gradient(135deg, #3b82f6, #8b5cf6)",
      "& .av": {
        width: "11px",
        height: "11px",
        borderRadius: "50%",
        background: "#fff",
        flexShrink: 0,
      },
      "& .bar": {
        flex: 1,
        height: "4px",
        borderRadius: "999px",
        background: "rgba(255, 255, 255, 0.85)",
      },
    },
    "& .g-names": {
      fontSize: "19px",
      fontWeight: 900,
      letterSpacing: "-0.02em",
      background: "linear-gradient(135deg, #c084fc 0%, #f472b6 55%, #fbbf24 100%)",
      backgroundClip: "text",
      color: "transparent",
    },
    "& .g-vibes": {
      position: "relative",
      width: "30px",
      height: "30px",
      borderRadius: "10px",
      display: "grid",
      placeItems: "center",
      color: "#fff",
      background: "linear-gradient(135deg, #ec4899, #f97316)",
      "& .spark": {
        position: "absolute",
        top: "3px",
        right: "3px",
        width: "5px",
        height: "5px",
        borderRadius: "50%",
        background: "#fef08a",
      },
    },
    "& .g-room": {
      width: "30px",
      height: "30px",
      borderRadius: "10px",
      display: "grid",
      placeItems: "center",
      color: "#fff",
      background: "linear-gradient(135deg, #10b981, #06b6d4)",
    },
  },
});
