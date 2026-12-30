import { For, JSX, Show, createEffect, createSignal, on, onCleanup, onMount } from "solid-js";
import { Portal } from "solid-js/web";

import { useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { GangCoin as Coin } from "@revolt/app/interface/GangCoin";
import { useClient } from "@revolt/client";
import { useModals } from "@revolt/modal";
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

const BROWSE_TABS: Tab[] = ["bundles", "frames", "plates", "names", "vibes", "stickers", "room"];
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
    ["stickers", t`Stickers`],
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
          <Show when={id === "quests"}><Symbol size={17}>trophy</Symbol></Show>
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
  wishlist?: number;
  onWishlist?: () => void;
  claimable?: boolean;
  newTabs?: Partial<Record<Tab, boolean>>;
  onRedeemed?: () => void;
}) {
  const { t } = useLingui();
  const navigate = useNavigate();
  const { openModal } = useModals();
  const refs: Partial<Record<"all" | "browse" | "quests", HTMLButtonElement>> = {};
  const [line, setLine] = createSignal({ left: 0, width: 0 });
  const [menuOpen, setMenuOpen] = createSignal(false);
  const [menuPos, setMenuPos] = createSignal({ top: 58, left: 24 });
  let menuEl: HTMLDivElement | undefined;
  let input!: HTMLInputElement;

  const browseHasNew = () => BROWSE_TABS.some((id) => props.newTabs?.[id]);

  const browseItems = (): { id: Tab; label: string; icon: string }[] => [
    { id: "bundles", label: t`Bundles`, icon: "inventory_2" },
    { id: "frames", label: t`Frames`, icon: "account_circle" },
    { id: "plates", label: t`Nameplates`, icon: "badge" },
    { id: "names", label: t`Name styles`, icon: "palette" },
    { id: "vibes", label: t`Typing Vibes`, icon: "mood" },
    { id: "stickers", label: t`Stickers`, icon: "sticky_note_2" },
    { id: "room", label: t`Voice room`, icon: "weekend" },
  ];

  const activeTopKey = (): "all" | "browse" | "quests" | undefined => {
    const s = shown(props.active);
    if (!s) return undefined;
    if (s === "all") return "all";
    if (s === "quests") return "quests";
    return "browse";
  };

  let hoverOnly = false;
  let hoverTimer: ReturnType<typeof setTimeout>;
  const cancelHover = () => clearTimeout(hoverTimer);
  onCleanup(cancelHover);
  function enterBrowse(event: PointerEvent) {
    cancelHover();
    if (event.pointerType !== "mouse" || menuOpen()) return;
    hoverTimer = setTimeout(() => {
      hoverOnly = true;
      setMenuOpen(true);
    }, 110);
  }
  function leaveBrowse() {
    cancelHover();
    if (hoverOnly) hoverTimer = setTimeout(() => setMenuOpen(false), 220);
  }
  function toggleBrowse() {
    cancelHover();
    if (menuOpen() && hoverOnly) {
      hoverOnly = false;
      (menuEl?.querySelector<HTMLButtonElement>('[aria-checked=true]') ?? menuEl?.querySelector('button'))?.focus();
    } else {
      hoverOnly = false;
      setMenuOpen(!menuOpen());
    }
  }

  function positionMenu() {
    const rect = refs.browse?.getBoundingClientRect();
    if (!rect) return;
    setMenuPos({
      top: Math.round(rect.bottom + 8),
      left: Math.max(12, Math.min(Math.round(rect.left), window.innerWidth - 260)),
    });
  }

  function closeMenu() {
    setMenuOpen(false);
    refs.browse?.focus({ preventScroll: true });
  }

  function navigateMenu(event: KeyboardEvent) {
    if (event.key === "Escape") {
      event.stopPropagation();
      closeMenu();
      return;
    }
    const items = Array.from(menuEl?.querySelectorAll("button") ?? []);
    const current = items.findIndex((item) => item === document.activeElement);
    let next: number;
    switch (event.key) {
      case "Home": next = 0; break;
      case "End": next = items.length - 1; break;
      case "ArrowDown": next = current + 1; break;
      case "ArrowUp": next = current - 1; break;
      default: return;
    }
    event.preventDefault();
    items[(next + items.length) % items.length]?.focus();
  }

  createEffect(() => {
    if (!menuOpen()) return;
    positionMenu();
    queueMicrotask(() => {
      if (!menuOpen() || hoverOnly) return;
      const active = menuEl?.querySelector<HTMLButtonElement>('[aria-checked="true"]');
      (active ?? menuEl?.querySelector("button"))?.focus({ preventScroll: true });
    });
    const onOutside = (event: Event) => {
      const target = event.target as Node | null;
      if (!menuEl?.contains(target) && !refs.browse?.contains(target)) setMenuOpen(false);
    };
    const escapeHover = (event: KeyboardEvent) => {
      if (hoverOnly && event.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", escapeHover);
    onCleanup(() => window.removeEventListener("keydown", escapeHover));
    window.addEventListener("pointerdown", onOutside);
    window.addEventListener("focusin", onOutside);
    window.addEventListener("resize", positionMenu);
    onCleanup(() => {
      window.removeEventListener("pointerdown", onOutside);
      window.removeEventListener("focusin", onOutside);
      window.removeEventListener("resize", positionMenu);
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
              setMenuOpen(false);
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
            data-open={menuOpen() ? "" : undefined}
            aria-expanded={menuOpen()}
            aria-haspopup="menu"
            onPointerEnter={enterBrowse}
            onPointerLeave={leaveBrowse}
            onClick={toggleBrowse}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                event.preventDefault();
                cancelHover();
                hoverOnly = false;
                if (menuOpen()) menuEl?.querySelector("button")?.focus();
                else setMenuOpen(true);
              }
            }}
          >
            <span>{t`Discover`}</span>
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
              setMenuOpen(false);
              props.onTab("quests");
            }}
          >
            <Symbol size={18}>trophy</Symbol>
            <span>{t`Earn coins`}</span>
            <Show when={props.claimable || props.newTabs?.quests}>
              <i class="dot" />
            </Show>
          </button>
        </nav>
        <Show when={menuOpen()}>
          <Portal>
            <BrowseMenu
              ref={menuEl}
              onPointerEnter={cancelHover}
              onPointerLeave={leaveBrowse}
              style={{ top: "var(--menu-top)", "--menu-top": menuPos().top + "px", left: `${menuPos().left}px` }}
              role="menu"
              aria-label={t`Discover`}
              onKeyDown={navigateMenu}
            >
              <For each={browseItems()}>
                {(item) => (
                  <button
                    type="button"
                    role="menuitemradio"
                    tabIndex={-1}
                    aria-checked={shown(props.active) === item.id}
                    onClick={() => {
                      closeMenu();
                      props.onTab(item.id);
                    }}
                  >
                    <Symbol size={19}>{item.icon}</Symbol>
                    <span class="label">{item.label}</span>
                    <Show when={props.newTabs?.[item.id]}>
                      <i class="cat-dot" />
                    </Show>
                    <Show when={shown(props.active) === item.id}>
                      <Symbol size={17}>check</Symbol>
                    </Show>
                  </button>
                )}
              </For>
            </BrowseMenu>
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
          <Tip text="Wishlist">
            <button
              class="ghost"
              type="button"
              data-on={props.active === "wishlist" ? "" : undefined}
              aria-label="Wishlist"
              onClick={() => (props.onWishlist ? props.onWishlist() : navigate("/shop?tab=wishlist"))}
            >
              <Symbol size={18} fill={props.active === "wishlist" || (props.wishlist ?? 0) > 0}>favorite</Symbol>
              <Show when={(props.wishlist ?? 0) > 0}>
                <i class="badge">{props.wishlist}</i>
              </Show>
            </button>
          </Tip>
          <Tip text={t`Redeem a code`}>
            <button
              class="ghost"
              type="button"
              aria-label={t`Redeem a code`}
              onClick={() => openModal({ type: "redeem_code", onRedeemed: props.onRedeemed })}
            >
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
      onTab={(tab) => navigate(tab === "stickers" ? "/shop/stickers" : `/shop?tab=${tab}`)}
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

const BrowseMenu = styled("div", {
  base: {
    position: "fixed",
    zIndex: 9990,
    boxSizing: "border-box",
    width: "min(248px, calc(100vw - 24px))",
    maxHeight: "calc(100dvh - var(--menu-top) - 12px)",
    overflowY: "auto",
    padding: "6px",
    borderRadius: "14px",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container-high)",
    border: "1px solid color-mix(in srgb, currentColor 10%, transparent)",
    boxShadow: "0 10px 28px rgba(0,0,0,.24), 0 2px 6px rgba(0,0,0,.12)",
    "& button": {
      display: "flex",
      alignItems: "center",
      gap: "12px",
      width: "100%",
      minHeight: "40px",
      padding: "8px 12px",
      border: "none",
      borderRadius: "9px",
      background: "transparent",
      cursor: "pointer",
      textAlign: "start",
      color: "var(--md-sys-color-on-surface-variant)",
      transition: "background-color 120ms, color 120ms",
    },
    "& .label": {
      flex: 1,
      fontSize: "14px",
      fontWeight: 600,
      lineHeight: "20px",
      color: "var(--md-sys-color-on-surface)",
    },
    "& button:hover, & button:focus-visible": {
      background: "color-mix(in srgb, currentColor 8%, transparent)",
      color: "var(--md-sys-color-on-surface)",
    },
    "& button[aria-checked=true]": {
      background: "color-mix(in srgb, var(--md-sys-color-primary) 13%, transparent)",
      color: "var(--md-sys-color-primary)",
    },
    "& button[aria-checked=true] .label": { color: "inherit" },
    "& button:focus-visible": {
      outline: "2px solid var(--md-sys-color-primary)",
      outlineOffset: "-2px",
    },
    "& .cat-dot": {
      width: "6px",
      height: "6px",
      borderRadius: "50%",
      background: "var(--md-sys-color-primary)",
    },
  },
});
