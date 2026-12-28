import { For, JSX, Show, createSignal, onCleanup } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { GangCoin } from "@revolt/app/interface/GangCoin";
import type { ShopItem } from "@revolt/common/lib/gangio";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

/** The colors an item can be tagged with; the admin panel offers the same list */
export const SHOP_COLORS = {
  red: "#e5394a",
  orange: "#f58a2c",
  yellow: "#f4c93a",
  green: "#3fbf62",
  blue: "#3d8bfd",
  purple: "#8b5cf6",
  pink: "#f472b6",
  brown: "#96613a",
  black: "#17181c",
  white: "#f4f4f6",
} as const;
export type ShopColor = keyof typeof SHOP_COLORS;

/** Smallest and biggest price of each step, in coins */
const PRICES: Record<string, [number, number]> = {
  low: [0, 499],
  mid: [500, 999],
  high: [1000, 1499],
  top: [1500, Infinity],
};

export type Sort = "featured" | "low" | "high" | "rarity";
export type Filters = {
  kind?: string;
  /** What a voice room item is for: a hat, glasses, … */
  part?: string;
  colors: ShopColor[];
  rarity?: ShopItem["rarity"];
  price?: string;
  owned?: boolean;
  sort: Sort;
};
export const NO_FILTERS: Filters = { colors: [], sort: "featured" };
export const filtering = (f: Filters) => !!(f.kind || f.part || f.colors.length || f.rarity || f.price || f.owned !== undefined);

/** Name fonts, effects and colors are one category to people */
export const kindOf = (item: ShopItem) => (item.type.startsWith("name_") ? "names" : item.type);

/** Lower case without accents, so "turkiye" finds Türkiye */
export const fold = (text: string) =>
  text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/ı/g, "i");

export function passes(item: ShopItem, f: Filters, price: number, owned: boolean, balance: number) {
  if (f.kind && kindOf(item) !== f.kind) return false;
  if (f.part && (item.type !== "room_item" || item.id.split("-")[1] !== f.part)) return false;
  if (f.rarity && item.rarity !== f.rarity) return false;
  if (f.owned !== undefined && owned !== f.owned) return false;
  if (f.colors.length && !f.colors.some((c) => item.colors?.includes(c))) return false;
  if (f.price === "budget") return price <= balance;
  const range = f.price && PRICES[f.price];
  return !range || (price >= range[0] && price <= range[1]);
}

const RANK = { common: 0, rare: 1, epic: 2, legendary: 3, mythic: 4 } as const;
export function sorted(items: ShopItem[], sort: Sort) {
  if (sort === "low") return items.sort((a, b) => a.price - b.price);
  if (sort === "high") return items.sort((a, b) => b.price - a.price);
  if (sort === "rarity") return items.sort((a, b) => RANK[b.rarity] - RANK[a.rarity] || b.price - a.price);
  return items;
}

/** What each filter value is called */
export function useShopWords() {
  const { t } = useLingui();
  return {
    color(c: ShopColor) {
      switch (c) {
        case "red":
          return t`Red`;
        case "orange":
          return t`Orange`;
        case "yellow":
          return t`Yellow`;
        case "green":
          return t`Green`;
        case "blue":
          return t`Blue`;
        case "purple":
          return t`Purple`;
        case "pink":
          return t`Pink`;
        case "brown":
          return t`Brown`;
        case "black":
          return t`Black`;
        default:
          return t`White`;
      }
    },
    kind(k: string) {
      switch (k) {
        case "bundle":
          return t`Bundles`;
        case "frame":
          return t`Avatar frames`;
        case "profile_frame":
          return t`Profile frames`;
        case "nameplate":
          return t`Nameplates`;
        case "profile_effect":
          return t`Profile effects`;
        case "names":
          return t`Name styles`;
        case "sticker_pack": return t`Stickers`;
        case "room_item":
          return t`Voice room`;
        default:
          return t`Typing Vibes`;
      }
    },
    part(p: string) {
      switch (p) {
        case "top":
          return t`Costumes`;
        case "hat":
          return t`Hats`;
        case "eyewear":
          return t`Glasses`;
        case "beard":
          return t`Beards`;
        case "neck":
          return t`Around the neck`;
        default:
          return t`In your hand`;
      }
    },
    rarity(r: ShopItem["rarity"]) {
      switch (r) {
        case "common":
          return t`Common`;
        case "rare":
          return t`Rare`;
        case "epic":
          return t`Epic`;
        case "mythic":
          return t`Mythic`;
        default:
          return t`Legendary`;
      }
    },
    price(p: string) {
      if (p === "budget") return t`I can afford it`;
      const [min, max] = PRICES[p];
      if (!min) return `< ${(max + 1).toLocaleString()}`;
      return max === Infinity ? `${min.toLocaleString()} +` : `${min.toLocaleString()} – ${(max + 1).toLocaleString()}`;
    },
    sort(s: Sort) {
      switch (s) {
        case "low":
          return t`Price: low to high`;
        case "high":
          return t`Price: high to low`;
        case "rarity":
          return t`Rarest first`;
        default:
          return t`Featured`;
      }
    },
  };
}

const KINDS = ["bundle", "frame", "profile_frame", "nameplate", "profile_effect", "names", "vibe", "sticker_pack", "room_item"];
export const PARTS = ["top", "hat", "eyewear", "beard", "neck", "hand"] as const;
const RARITIES: ShopItem["rarity"][] = ["common", "rare", "epic", "legendary", "mythic"];
const SORTS: Sort[] = ["featured", "low", "high", "rarity"];

/** Filters above the shop's items; `kinds` adds the category, which the shop's own tabs already pick, and `parts` what a voice room item is for */
export function FilterBar(props: { value: Filters; kinds?: boolean; parts?: boolean; onChange: (next: Filters) => void }) {
  const { t } = useLingui();
  const words = useShopWords();
  const [open, setOpen] = createSignal<string>();
  const set = (part: Partial<Filters>) => props.onChange({ ...props.value, ...part });
  const toggleColor = (c: ShopColor) =>
    set({ colors: props.value.colors.includes(c) ? props.value.colors.filter((x) => x !== c) : [...props.value.colors, c] });

  let bar!: HTMLDivElement;
  const outside = (e: PointerEvent) => !bar.contains(e.target as Node) && setOpen(undefined);
  const escape = (e: KeyboardEvent) => e.key === "Escape" && setOpen(undefined);
  document.addEventListener("pointerdown", outside);
  document.addEventListener("keydown", escape);
  onCleanup(() => {
    document.removeEventListener("pointerdown", outside);
    document.removeEventListener("keydown", escape);
  });

  /** A pill that opens a list; choosing the chosen one again clears it */
  function Pick<T extends string>(own: {
    id: string;
    label: string;
    value?: T;
    options: T[];
    name: (v: T) => string;
    onPick: (v?: T) => void;
    icon?: string;
    keep?: boolean;
    row?: (v: T) => JSX.Element;
  }) {
    return (
      <div class="pick" data-end={own.keep ? "" : undefined}>
        <button
          type="button"
          class="pill"
          aria-haspopup="listbox"
          aria-expanded={open() === own.id}
          data-on={own.value && !own.keep ? "" : undefined}
          onClick={() => setOpen(open() === own.id ? undefined : own.id)}
        >
          <Show when={own.icon}>
            <Symbol size={17}>{own.icon!}</Symbol>
          </Show>
          {own.value ? own.name(own.value) : own.label}
          <Symbol size={17}>expand_more</Symbol>
        </button>
        <Show when={open() === own.id}>
          <div class="menu" role="listbox" aria-label={own.label}>
            <For each={own.options}>
              {(v) => (
                <button
                  type="button"
                  role="option"
                  aria-selected={own.value === v}
                  data-on={own.value === v ? "" : undefined}
                  onClick={() => {
                    own.onPick(own.value === v && !own.keep ? undefined : v);
                    setOpen(undefined);
                  }}
                >
                  <span>
                    {own.row?.(v)}
                    {own.name(v)}
                  </span>
                  <Show when={own.value === v}>
                    <Symbol size={16}>check</Symbol>
                  </Show>
                </button>
              )}
            </For>
          </div>
        </Show>
      </div>
    );
  }

  return (
    <Bar ref={bar}>
      <div class="colors" role="group" aria-label={t`Colour`}>
        <For each={Object.keys(SHOP_COLORS) as ShopColor[]}>
          {(c) => (
            <button
              type="button"
              title={words.color(c)}
              aria-label={words.color(c)}
              aria-pressed={props.value.colors.includes(c)}
              style={{ "--c": SHOP_COLORS[c] }}
              onClick={() => toggleColor(c)}
            >
              <Show when={props.value.colors.includes(c)}>
                <Symbol size={16}>check</Symbol>
              </Show>
            </button>
          )}
        </For>
      </div>
      <Show when={props.kinds}>
        <Pick id="kind" label={t`Category`} value={props.value.kind} options={KINDS} name={words.kind} onPick={(kind) => set({ kind, part: undefined })} />
      </Show>
      <Show when={props.parts || props.value.kind === "room_item" || props.value.part}>
        <Pick id="part" label={t`Type`} value={props.value.part} options={[...PARTS]} name={words.part} onPick={(part) => set({ part })} />
      </Show>
      <Pick
        id="price"
        label={t`Price`}
        value={props.value.price}
        options={["budget", ...Object.keys(PRICES)]}
        name={words.price}
        onPick={(price) => set({ price })}
        row={() => <GangCoin size={15} />}
      />
      <Pick id="rarity" label={t`Rarity`} value={props.value.rarity} options={RARITIES} name={words.rarity} onPick={(rarity) => set({ rarity })} />
      <button
        type="button"
        class="pill"
        data-on={props.value.owned === false ? "" : undefined}
        aria-pressed={props.value.owned === false}
        onClick={() => set({ owned: props.value.owned === false ? undefined : false })}
      >
        <Trans>Not owned</Trans>
      </button>
      <button
        type="button"
        class="pill"
        data-on={props.value.owned ? "" : undefined}
        aria-pressed={!!props.value.owned}
        onClick={() => set({ owned: props.value.owned ? undefined : true })}
      >
        <Trans>Owned</Trans>
      </button>
      <Show when={filtering(props.value)}>
        <button type="button" class="pill clear" title={t`Clear filters`} aria-label={t`Clear filters`} onClick={() => props.onChange({ ...NO_FILTERS, sort: props.value.sort })}>
          <Symbol size={17}>filter_alt_off</Symbol>
        </button>
      </Show>
      <Pick id="sort" label={t`Featured`} icon="swap_vert" keep value={props.value.sort} options={SORTS} name={words.sort} onPick={(sort) => set({ sort: sort ?? "featured" })} />
    </Bar>
  );
}

const Bar = styled("div", {
  base: {
    position: "relative",
    zIndex: 20,
    display: "flex",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "8px",
    paddingTop: "20px",
    "& button": { font: "inherit", border: "none", cursor: "pointer" },
    "& .colors": { display: "flex", flexWrap: "wrap", gap: "7px", marginRight: "8px" },
    "& .colors button": {
      display: "grid",
      placeItems: "center",
      width: "28px",
      height: "28px",
      padding: 0,
      borderRadius: "50%",
      color: "#fff",
      background: "var(--c)",
      boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.22)",
      transition: "transform 0.14s cubic-bezier(.23, 1, .32, 1), box-shadow 0.14s",
      _hover: { transform: "scale(1.12)" },
      _active: { transform: "scale(0.94)" },
      "&[aria-pressed=true]": { boxShadow: "0 0 0 2px var(--md-sys-color-surface), 0 0 0 4px #7C5CFF" },
      "&:last-child, &:nth-child(3)": { color: "#17181c" },
    },
    "& .pick": { position: "relative" },
    "& .pick[data-end]": { marginLeft: "auto" },
    "& .pill": {
      display: "inline-flex",
      alignItems: "center",
      gap: "5px",
      height: "36px",
      padding: "0 14px",
      borderRadius: "11px",
      fontSize: "13.5px",
      fontWeight: 700,
      whiteSpace: "nowrap",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "var(--md-sys-color-surface-container-high)",
      transition: "background 0.15s, color 0.15s",
      _hover: { color: "var(--md-sys-color-on-surface)", background: "var(--md-sys-color-surface-container-highest)" },
      "&[data-on]": { color: "#fff", background: "#7C5CFF" },
    },
    "& .pick .pill": { paddingRight: "9px" },
    "& .clear": { width: "36px", padding: 0, justifyContent: "center" },
    "& .menu": {
      position: "absolute",
      top: "calc(100% + 6px)",
      left: 0,
      zIndex: 30,
      display: "flex",
      flexDirection: "column",
      gap: "2px",
      minWidth: "190px",
      padding: "6px",
      borderRadius: "14px",
      background: "var(--md-sys-color-surface-container-high)",
      boxShadow: "0 18px 44px -12px rgba(0,0,0,0.65), inset 0 0 0 1px var(--gangio-divider)",
      transformOrigin: "top left",
      animation: "gangioRise 0.16s cubic-bezier(.23, 1, .32, 1)",
      "& button": {
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "14px",
        width: "100%",
        padding: "9px 10px",
        borderRadius: "9px",
        textAlign: "left",
        fontSize: "14px",
        fontWeight: 600,
        whiteSpace: "nowrap",
        color: "var(--md-sys-color-on-surface)",
        background: "transparent",
        _hover: { background: "var(--md-sys-color-surface-container-highest)" },
        "& > span": { display: "inline-flex", alignItems: "center", gap: "8px" },
      },
    },
    "& .pick[data-end] .menu": { left: "auto", right: 0 },
    "@media (max-width: 560px)": {
      "& .colors": { width: "100%", flexWrap: "nowrap", justifyContent: "space-between", gap: "4px", margin: "0 0 4px" },
      "& .colors button": { flexShrink: 0, width: "26px", height: "26px" },
      "& .pick[data-end]": { marginLeft: 0 },
      "& .pick[data-end] .menu": { left: 0, right: "auto" },
    },
    "@media (prefers-reduced-motion: reduce)": { "& .menu": { animation: "none" } },
  },
});
