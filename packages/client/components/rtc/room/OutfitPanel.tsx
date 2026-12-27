import { For, Show, Suspense, createEffect, createResource, createSignal, lazy, onCleanup, onMount } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { GangCoin } from "@revolt/app/interface/GangCoin";
import { useClient } from "@revolt/client";
import { CONFIGURATION } from "@revolt/common";
import { emailConfirmed } from "@revolt/common/lib/emailConfirm";
import { fetchShop } from "@revolt/common/lib/gangio";
import { useModals } from "@revolt/modal";
import { useNavigate } from "@revolt/routing";
import { useState } from "@revolt/state";

import { RoomIcon, type RoomIconName } from "./icons";
import { Symbol } from "@revolt/ui/components/utils/Symbol";
import { FULL, NECK } from "./chibi";
import { Mirror } from "./mirror";
import {
  BEARDS,
  BOTTOMS,
  CLOTH_COLORS,
  COSTUMES,
  EXTRAS,
  EYEWEAR,
  EYE_COLORS,
  FACES,
  HAIRS,
  HAIR_COLORS,
  HANDS,
  HATS,
  NECKS,
  SHOES,
  SKINS,
  SLOTS,
  TOPS,
  shopItemFor,
  wearTop,
} from "./outfit";
import { Thumbs } from "./thumbs";
import type { Outfit } from "./types";
import { Card, Puff } from "./ui";

/** It opens this panel too, so it comes in when it is asked for */
const CharacterPicture = lazy(() =>
  import("@revolt/app/interface/settings/user/profile/CharacterPicture").then((m) => ({ default: m.CharacterPicture })),
);

type Tab = "face" | "hair" | "clothes" | "hat" | "eyewear" | "hand" | "extra";
const TABS: [Tab, RoomIconName][] = [
  ["face", "face"],
  ["hair", "hair"],
  ["clothes", "outfit"],
  ["hat", "hat"],
  ["eyewear", "glasses"],
  ["hand", "hand"],
  ["extra", "extra"],
];

/**
 * Dress your character: a turning preview and a picture of every piece on you.
 * Pieces from the Gang Shop can be tried on; saving needs them bought. Nothing
 * is saved until you press Save.
 */
export function OutfitPanel(props: {
  outfit: Outfit;
  onClose: () => void;
  onSave: (o: Outfit) => Promise<void>;
  /** Offer to make a profile picture of the character */
  picture?: boolean;
}) {
  const { t } = useLingui();
  const state = useState();
  const navigate = useNavigate();
  const { openModal } = useModals();
  const client = useClient();
  const [picture, setPicture] = createSignal<Outfit>();
  const token = () => state.auth.getSession()?.token;
  const [draft, setDraft] = createSignal<Outfit>({ ...props.outfit });
  const [tab, setTab] = createSignal<Tab>("face");
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal("");
  const [ownedOnly, setOwnedOnly] = createSignal(false);
  const [shop, { mutate }] = createResource(() => fetchShop(token()).catch(() => undefined));
  const thumbs = new Thumbs();
  onCleanup(() => thumbs.dispose());
  let preview!: HTMLDivElement;
  let mirror: Mirror | undefined;

  /** The shop item behind a piece, and whether it still has to be bought */
  const locked = (k: string, v: string) => {
    if (k === "extra" && v === "genesis_wings" && !shop()?.owned.includes("genesis-orbit-frame"))
      return { id: "genesis_wings", item: undefined };
    const id = shopItemFor(k, v);
    if (!id || shop()?.owned.includes(id)) return undefined;
    return { id, item: shop()?.items.find((i) => i.id === id) };
  };
  const price = (n: number) => Math.round(n * (1 - (shop()?.genesis_discount ?? 0)));
  const missing = () =>
    ([...SLOTS, "extra"] as const).map((k) => ({ k, v: draft()[k], lock: locked(k, draft()[k]) })).filter((x) => x.lock);

  function buy() {
    const m = missing()[0];
    const item = m?.lock?.item;
    const s = shop();
    if (!item || !s) return;
    if (price(item.price) > s.balance) return navigate("/gang-coins/buy");
    openModal({ type: "shop_checkout", item: { ...item, price: price(item.price) }, balance: s.balance, onDone: (next) => mutate(next) });
  }

  /** What they have on, with what isn't theirs yet swapped for what they had */
  const mine = () => missing().reduce((o, m) => ({ ...o, [m.k]: props.outfit[m.k] }), { ...draft() });
  async function usePicture(file: File) {
    const avatar = await client().uploadFile("avatars", file, CONFIGURATION.DEFAULT_MEDIA_URL);
    await client().user!.edit({ avatar });
  }

  onMount(() => {
    try {
      mirror = new Mirror(preview, draft());
    } catch {
      return; // no WebGL: everything but the preview works
    }
    onCleanup(() => mirror?.dispose());
  });

  /** What they would look like with this on */
  const wearing = (k: keyof Outfit, v: string) => (k === "top" ? wearTop(draft(), v as Outfit["top"]) : ({ ...draft(), [k]: v } as Outfit));
  const set = <K extends keyof Outfit>(k: K, v: Outfit[K]) => put(wearing(k, v as string));
  const put = (next: Outfit) => {
    setDraft(next);
    setError("");
    mirror?.setOutfit(next);
  };

  async function save() {
    setBusy(true);
    setError("");
    try {
      await props.onSave(draft());
      props.onClose();
    } catch (e) {
      setError((e as Error).message || t`Couldn't save your outfit`);
    } finally {
      setBusy(false);
    }
  }

  /** A surprise from what you may wear */
  function shuffle() {
    const any = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];
    const free = <T extends string>(k: string, list: readonly T[]) => any(list.filter((v) => !locked(k, v)));
    put({
      ...draft(),
      hair: any(HAIRS.slice(1)),
      hairColor: any(HAIR_COLORS),
      face: any(FACES),
      eyeColor: any(EYE_COLORS),
      top: free("top", TOPS),
      topColor: any(CLOTH_COLORS),
      bottom: any(BOTTOMS),
      bottomColor: any(CLOTH_COLORS),
      shoes: any(SHOES),
      hat: Math.random() < 0.5 ? "none" : free("hat", HATS),
      eyewear: Math.random() < 0.6 ? "none" : free("eyewear", EYEWEAR),
      hand: Math.random() < 0.5 ? "none" : free("hand", HANDS),
      extra: Math.random() < 0.6 ? "none" : free("extra", EXTRAS),
      beard: Math.random() < 0.7 ? "none" : free("beard", BEARDS),
      neck: Math.random() < 0.7 ? "none" : free("neck", NECKS),
    });
    mirror?.play("cheer", 1.1);
  }

  function tabLabel(x: Tab) {
    switch (x) {
      case "face":
        return t`Face`;
      case "hair":
        return t`Hair`;
      case "clothes":
        return t`Clothes`;
      case "hat":
        return t`Hats`;
      case "eyewear":
        return t`Glasses`;
      case "hand":
        return t`In your hand`;
      default:
        return t`Extras`;
    }
  }

  function optionLabel(v: string) {
    switch (v) {
      case "none":
        return t`None`;
      case "short":
        return t`Short`;
      case "spiky":
        return t`Spiky`;
      case "bob":
        return t`Bob`;
      case "long":
        return t`Long`;
      case "bun":
        return t`Bun`;
      case "mohawk":
        return t`Mohawk`;
      case "curly":
        return t`Curly`;
      case "tee":
        return t`T-shirt`;
      case "hoodie":
        return t`Hoodie`;
      case "jacket":
        return t`Jacket`;
      case "tank":
        return t`Tank top`;
      case "sweater":
        return t`Sweater`;
      case "suit":
        return t`Suit`;
      case "sneakers":
        return t`Sneakers`;
      case "boots":
        return t`Boots`;
      case "slides":
        return t`Loafers`;
      case "cap":
        return t`Cap`;
      case "beanie":
        return t`Beanie`;
      case "crown":
        return t`Crown`;
      case "headphones":
        return t`Headphones`;
      case "cat_ears":
        return t`Cat ears`;
      case "halo":
        return t`Halo`;
      case "party":
        return t`Party hat`;
      case "happy":
        return t`Happy`;
      case "chill":
        return t`Chill`;
      case "wink":
        return t`Wink`;
      case "cool":
        return t`Cool`;
      case "surprised":
        return t`Surprised`;
      case "sleepy":
        return t`Sleepy`;
      case "glasses":
        return t`Glasses`;
      case "sunglasses":
        return t`Sunglasses`;
      case "scarf":
        return t`Scarf`;
      case "backpack":
        return t`Backpack`;
      case "wings":
        return t`Wings`;
      case "genesis_wings":
        return t`Genesis Wings`;
      case "cape":
        return t`Cape`;
      case "twin":
        return t`Pigtails`;
      case "sailor":
        return t`Sailor uniform`;
      case "bunny":
        return t`Bunny`;
      case "frog":
        return t`Frog`;
      case "witch":
        return t`Witch`;
      case "astro":
        return t`Astronaut`;
      case "knight":
        return t`Knight`;
      case "pants":
        return t`Trousers`;
      case "shorts":
        return t`Shorts`;
      case "skirt":
        return t`Skirt`;
      case "joy":
        return t`Joyful`;
      case "sweet":
        return t`Sweet`;
      case "fang":
        return t`Cheeky`;
      case "bandage":
        return t`Plaster`;
      case "heartglasses":
        return t`Heart glasses`;
      case "starglasses":
        return t`Star glasses`;
      case "pixelshades":
        return t`Pixel shades`;
      case "eyepatch":
        return t`Eye patch`;
      case "monocle":
        return t`Monocle`;
      case "lollipop":
        return t`Lollipop`;
      case "boba":
        return t`Boba tea`;
      case "balloon":
        return t`Balloon`;
      case "icecream":
        return t`Ice cream`;
      case "finger":
        return t`Foam finger`;
      case "wand":
        return t`Star wand`;
      case "glowstick":
        return t`Light stick`;
      case "teddy":
        return t`Teddy`;
      case "tulips":
        return t`Tulips`;
      case "paw":
        return t`Cat paw`;
      case "fade":
        return t`Fade`;
      case "slick":
        return t`Slicked back`;
      case "manbun":
        return t`Man bun`;
      case "dreads":
        return t`Dreadlocks`;
      case "stubble":
        return t`Stubble`;
      case "moustache":
        return t`Moustache`;
      case "full":
        return t`Full beard`;
      case "goatee":
        return t`Goatee`;
      case "braid":
        return t`Viking braid`;
      case "samurai":
        return t`Samurai`;
      case "racer":
        return t`Street racer`;
      case "ninja":
        return t`Ninja`;
      case "mafia":
        return t`Mafia boss`;
      case "viking":
        return t`Viking`;
      case "ottoman":
        return t`Ottoman`;
      case "fez":
        return t`Fez`;
      case "turkish_tea":
        return t`Turkish tea`;
      case "simit":
        return t`Simit`;
      case "smirk":
        return t`Smirk`;
      case "firm":
        return t`Serious`;
      case "grin":
        return t`Big grin`;
      case "katana":
        return t`Katana`;
      case "energy":
        return t`Energy drink`;
      case "dumbbell":
        return t`Dumbbell`;
      case "controller":
        return t`Game controller`;
      case "football":
        return t`Football`;
      case "guitar":
        return t`Electric guitar`;
      case "goldchain":
        return t`Gold chain`;
      case "dogtags":
        return t`Dog tags`;
      default:
        return v;
    }
  }

  const specialEmote = (k: keyof Outfit, v: string) => {
    if (k === "top" && v === "samurai") return t`Special emote: Bamboo slash`;
    if (k === "top" && v === "ninja") return t`Special emote: Smoke vanish`;
    if (k === "top" && v === "ottoman") return t`Special emote: Ottoman salute`;
    return undefined;
  };

  const Tile = (p: { k: keyof Outfit; v: string }) => {
    const [src, setSrc] = createSignal<string>();
    // the piece on you, without the things that would hide it
    createEffect(() => {
      const d = draft();
      const o: Outfit = { ...wearing(p.k, p.v), ...(p.k !== "hand" && { hand: "none" }) };
      if (p.k === "hair") o.hat = "none";
      if (p.k === "face") o.eyewear = o.beard = "none";
      if ((p.k === "face" || p.k === "beard") && FULL.includes(o.hat)) o.hat = "none";
      if (p.k === "neck" && !(o.top in NECK)) o.top = "tee";
      if ((p.k === "bottom" || p.k === "shoes") && COSTUMES.includes(d.top)) o.top = "tee";
      let live = true;
      onCleanup(() => (live = false));
      const wait = setTimeout(() => void thumbs.get(o, p.k, p.k === "top" && COSTUMES.includes(p.v)).then((u) => live && u && setSrc(u)), 60);
      onCleanup(() => clearTimeout(wait));
    });
    const lock = () => locked(p.k, p.v);
    const emoteTip = () => specialEmote(p.k, p.v);
    return (
      <button type="button" class="tile" data-on={draft()[p.k] === p.v ? "" : undefined} aria-label={optionLabel(p.v)} onClick={() => set(p.k, p.v)}>
        <span class="pic">
          <Show when={p.v === "none"} fallback={<Show when={src()}>{(u) => <img src={u()} alt="" draggable={false} />}</Show>}>
            <RoomIcon name="close" size={26} />
          </Show>
        </span>
        <Show when={emoteTip()}>
          {(tip) => (
            <span class="emote-badge" use:floating={{ tooltip: { placement: "top", content: tip() } }}>
              <Symbol size={12} fill>auto_awesome</Symbol>
            </span>
          )}
        </Show>
        <span class="nm">{optionLabel(p.v)}</span>
        <Show when={lock()}>
          {(l) => (
            <span class="price">
              <Show when={l().item} fallback={<RoomIcon name="lock" size={14} />}>
                {(i) => (
                  <>
                    <GangCoin size={13} />
                    {price(i().price)}
                  </>
                )}
              </Show>
            </span>
          )}
        </Show>
      </button>
    );
  };
  const Tiles = (p: { k: keyof Outfit; list: readonly string[] }) => (
    <div class="tiles">
      <For each={ownedOnly() ? p.list.filter((v) => !locked(p.k, v)) : p.list}>{(v) => <Tile k={p.k} v={v} />}</For>
    </div>
  );
  const Swatches = (p: { list: readonly string[]; k: keyof Outfit; label: string }) => (
    <div class="swatches" role="group" aria-label={p.label}>
      <For each={p.list}>
        {(c) => <button type="button" aria-label={c} data-on={draft()[p.k] === c ? "" : undefined} style={{ background: c }} onClick={() => set(p.k, c)} />}
      </For>
    </div>
  );

  return (
    <Panel>
      <header>
        <h3>
          <Trans>Your character</Trans>
        </h3>
        <span class="tools">
          <Show when={props.picture && emailConfirmed()}>
            <Puff
              type="button"
              aria-label={t`Use as profile picture`}
              use:floating={{ tooltip: { placement: "bottom", content: t`Use as profile picture` } }}
              onClick={() => setPicture(mine())}
            >
              <RoomIcon name="photo" />
            </Puff>
          </Show>
          <Puff type="button" aria-label={t`Surprise me`} use:floating={{ tooltip: { placement: "bottom", content: t`Surprise me` } }} onClick={shuffle}>
            <RoomIcon name="dice" />
          </Puff>
          <Puff type="button" aria-label={t`Close`} onClick={() => props.onClose()}>
            <RoomIcon name="close" size={20} />
          </Puff>
        </span>
      </header>
      <div class="preview" ref={preview} />
      <nav>
        <For each={TABS}>
          {([x, icon]) => (
            <Puff
              type="button"
              aria-label={tabLabel(x)}
              data-on={tab() === x ? "" : undefined}
              use:floating={{ tooltip: { placement: "top", content: tabLabel(x) } }}
              onClick={() => setTab(x)}
            >
              <RoomIcon name={icon} size={25} />
            </Puff>
          )}
        </For>
      </nav>
      <label class="owned-filter">
        <input type="checkbox" checked={ownedOnly()} onChange={(e) => setOwnedOnly(e.currentTarget.checked)} />
        <span>
          <Trans>Owned only</Trans>
        </span>
      </label>
      <div class="body">
        <Show when={tab() === "face"}>
          <span class="label">
            <Trans>Skin</Trans>
          </span>
          <Swatches list={SKINS} k="skin" label={t`Skin`} />
          <span class="label">
            <Trans>Eyes</Trans>
          </span>
          <Swatches list={EYE_COLORS} k="eyeColor" label={t`Eyes`} />
          <Tiles k="face" list={FACES} />
        </Show>
        <Show when={tab() === "hair"}>
          <Swatches list={HAIR_COLORS} k="hairColor" label={t`Colour`} />
          <Tiles k="hair" list={HAIRS} />
          <span class="label">
            <Trans>Beard</Trans>
          </span>
          <Tiles k="beard" list={BEARDS} />
        </Show>
        <Show when={tab() === "clothes"}>
          <span class="label">
            <Trans>Top</Trans>
          </span>
          <Show when={!COSTUMES.includes(draft().top)}>
            <Swatches list={CLOTH_COLORS} k="topColor" label={t`Top`} />
          </Show>
          <Tiles k="top" list={TOPS} />
          <Show when={!COSTUMES.includes(draft().top)}>
            <span class="label">
              <Trans>Bottoms</Trans>
            </span>
            <Swatches list={CLOTH_COLORS} k="bottomColor" label={t`Bottoms`} />
            <Tiles k="bottom" list={BOTTOMS} />
            <span class="label">
              <Trans>Shoes</Trans>
            </span>
            <Tiles k="shoes" list={SHOES} />
          </Show>
        </Show>
        <Show when={tab() === "hat"}>
          <Tiles k="hat" list={HATS} />
        </Show>
        <Show when={tab() === "eyewear"}>
          <Tiles k="eyewear" list={EYEWEAR} />
        </Show>
        <Show when={tab() === "hand"}>
          <span class="hint">
            <Trans>You put it away while you play 8-ball.</Trans>
          </span>
          <Tiles k="hand" list={HANDS} />
        </Show>
        <Show when={tab() === "extra"}>
          <Tiles k="extra" list={EXTRAS} />
          <span class="label">
            <Trans>Around your neck</Trans>
          </span>
          <Tiles k="neck" list={NECKS} />
        </Show>
      </div>
      <footer>
        <Show when={error()}>
          <span class="error">{error()}</span>
        </Show>
        <Show
          when={missing()[0]}
          fallback={
            <Puff kind="main" type="button" class="wide" disabled={busy()} onClick={save}>
              <Trans>Save</Trans>
            </Puff>
          }
        >
          {(m) => (
            <Show
              when={m().lock!.item}
              fallback={
                <span class="hint">
                  <Show when={m().v === "genesis_wings"} fallback={<Trans>{optionLabel(m().v)} comes to the Gang Shop soon. You can try it on until then.</Trans>}>
                    <Trans>Join Genesis to wear these wings.</Trans>
                  </Show>
                </span>
              }
            >
              {(item) => (
                <Puff kind="main" type="button" class="wide" onClick={buy}>
                  <Trans>Get {item().name}</Trans>
                  <GangCoin size={18} />
                  <span class="num">{price(item().price)}</span>
                </Puff>
              )}
            </Show>
          )}
        </Show>
      </footer>
      <Show when={picture()}>
        {(o) => (
          <Suspense>
            <CharacterPicture outfit={o()} onClose={() => setPicture(undefined)} onApply={usePicture} />
          </Suspense>
        )}
      </Show>
    </Panel>
  );
}

const Panel = styled(Card, {
  base: {
    position: "absolute",
    top: "12px",
    right: "12px",
    bottom: "calc(16px + var(--room-foot, 0px))",
    width: "min(352px, calc(100% - 24px))",
    overflow: "hidden",
    zIndex: 3,
    "& header": { display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 10px 0 20px" },
    "& .tools": { display: "flex", gap: "2px" },
    "& .preview": { flexShrink: 0, height: "min(230px, 32%)", margin: "4px 14px 0", borderRadius: "22px", cursor: "grab", touchAction: "none", background: "#e4d5fa" },
    "& nav": { display: "flex", justifyContent: "space-between", gap: "2px", padding: "10px 12px 8px" },
    "& nav button": { minWidth: "40px", flex: 1, padding: 0 },
    "& .owned-filter": {
      display: "inline-flex",
      alignItems: "center",
      gap: "7px",
      alignSelf: "flex-start",
      margin: "0 16px 6px",
      cursor: "pointer",
      fontSize: "12.5px",
      fontWeight: 700,
      color: "#5f4c82",
      userSelect: "none",
      "& input": { accentColor: "#7c5cff", width: "15px", height: "15px", cursor: "pointer" },
    },
    "& .body": { flex: 1, minHeight: 0, overflowY: "auto", scrollbarWidth: "thin", scrollbarColor: "#d9c8f2 transparent", display: "flex", flexDirection: "column", gap: "10px", padding: "4px 14px 14px" },
    "& .label": { paddingTop: "4px", fontSize: "13px", fontWeight: 900 },
    "& .hint": { fontSize: "12.5px", fontWeight: 700, lineHeight: 1.4, color: "#7d6b9b" },
    "& .tiles": { display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "9px" },
    "& .tile": {
      position: "relative",
      display: "flex",
      flexDirection: "column",
      minWidth: 0,
      padding: "4px 4px 7px",
      border: "none",
      borderRadius: "18px",
      cursor: "pointer",
      font: "inherit",
      color: "#3b2a5c",
      background: "#f4eafb",
      transition: "transform 0.2s cubic-bezier(.34,1.56,.64,1), background 0.15s",
      _hover: { background: "#ecdefa", transform: "translateY(-2px)" },
      "&:active": { transform: "scale(0.96)" },
      "&[data-on]": { color: "#fff", background: "#7c5cff" },
      "&:focus-visible": { outline: "3px solid #7c5cff", outlineOffset: "2px" },
    },
    "& .pic": { display: "grid", placeItems: "center", aspectRatio: "1", borderRadius: "15px", overflow: "hidden", background: "#fff8f1" },
    "& .pic img": { width: "100%", height: "100%", animation: "gangioPopIn 0.2s ease-out" },
    "& .emote-badge": {
      position: "absolute",
      top: "7px",
      right: "7px",
      display: "grid",
      placeItems: "center",
      width: "20px",
      height: "20px",
      borderRadius: "999px",
      color: "#fff",
      background: "#7c5cff",
      boxShadow: "0 2px 6px rgba(59,42,92,0.28)",
    },
    "& .nm": { padding: "5px 3px 0", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: "12px", fontWeight: 800, textAlign: "center" },
    "& .price": {
      position: "absolute",
      left: "50%",
      bottom: "27px",
      transform: "translateX(-50%)",
      display: "inline-flex",
      alignItems: "center",
      gap: "3px",
      padding: "2px 7px 2px 5px",
      borderRadius: "9px",
      fontFamily: "var(--fonts-monospace, ui-monospace, monospace)",
      fontSize: "11px",
      fontWeight: 800,
      color: "#3b2a5c",
      background: "#fff",
      boxShadow: "0 2px 0 #dccbea",
    },
    "& .swatches": { display: "flex", flexWrap: "wrap", gap: "8px", padding: "2px" },
    "& .swatches button": {
      width: "30px",
      height: "30px",
      border: "none",
      borderRadius: "50%",
      cursor: "pointer",
      boxShadow: "inset 0 -4px 0 rgba(59,42,92,0.14), inset 0 0 0 1px rgba(59,42,92,0.08)",
      transition: "transform 0.2s cubic-bezier(.34,1.56,.64,1)",
      _hover: { transform: "scale(1.12)" },
    },
    "& .swatches button[data-on]": { boxShadow: "inset 0 -4px 0 rgba(59,42,92,0.14), 0 0 0 3px #fff8f1, 0 0 0 6px #7c5cff" },
    "& footer": { display: "flex", flexDirection: "column", gap: "8px", padding: "10px 14px 18px", boxShadow: "0 -2px 0 #f0e4f8" },
    "& .wide": { width: "100%", height: "46px", fontSize: "15px" },
    "& .num": { fontFamily: "var(--fonts-monospace, ui-monospace, monospace)" },
    "& .error": { fontSize: "13px", fontWeight: 700, color: "#e5484d" },
    "@media (max-height: 520px)": { "& .preview": { display: "none" } },
  },
});
