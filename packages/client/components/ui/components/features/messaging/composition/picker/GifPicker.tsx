import {
  For,
  Match,
  Show,
  Suspense,
  Switch,
  createMemo,
  createSignal,
  onCleanup,
  useContext,
} from "solid-js";

import { useLingui } from "@lingui-solid/solid/macro";
import { useQuery } from "@tanstack/solid-query";
import { styled } from "styled-system/jsx";

import { useState } from "@revolt/state";
import { savedMedia, toggleSaved, isSaved } from "@revolt/common/lib/savedMedia";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { CompositionMediaPickerContext, PickerSearch } from "./CompositionMediaPicker";

type GifCategory = { title: string; image: string };

type GifResult = {
  url: string;
  title?: string;
  images: {
    original: { url: string };
    fixed_height_small: { webp: string };
    fixed_width?: { webp: string; width: string; height: string };
  };
};

const GIPHY_API_KEY = "3FZme1a1eGFbp5ziEXNqoP508pRVeza9";

export function GifPicker() {
  const { t } = useLingui();
  /** What's in the box, and what we search for (a moment after typing stops) */
  const state = useState();
  const media = savedMedia(state.auth.getSession()?.token);
  const [stars, setStars] = createSignal(false);
  const favorites = createMemo(() => (media() ?? []).filter(item => item.kind === "gif"));
  const [text, setText] = createSignal("");
  const [query, setQuery] = createSignal("");
  let timer: number | undefined;
  onCleanup(() => clearTimeout(timer));

  const type = (v: string) => {
    setStars(false);
    setText(v);
    clearTimeout(timer);
    timer = setTimeout(() => setQuery(v.trim().toLowerCase()), v ? 350 : 0) as unknown as number;
  };
  const open = (v: string) => {
    clearTimeout(timer);
    setStars(false);
    setText(v === "trending" ? "" : v);
    setQuery(v);
  };

  return (
    <Stack>
      <PickerSearch
        placeholder={query() === "trending" ? t`Trending GIFs` : t`Search for GIFs`}
        value={text()}
        onInput={type}
        lead={
          query() || stars() ? (
            <button class={back} aria-label={t`Back`} onClick={() => open("")}>
              <Symbol size={20}>arrow_back</Symbol>
            </button>
          ) : undefined
        }
      />
      <button type="button" aria-pressed={stars()} onClick={() => {
        const next = !stars(); open(""); setStars(next);
      }} style={{ display:"flex", "align-items":"center", gap:"6px", margin:"0 10px", padding:"8px 12px",
        border:0, "border-radius":"10px", cursor:"pointer", background:stars() ? "var(--md-sys-color-primary-container)" : "var(--md-sys-color-surface-container-high)", color:"inherit" }}>
        <Symbol size={18} fill={true}>star</Symbol> {t`Favorite GIFs`} · {favorites().length}
      </button>
      {/* the search box stays while GIFs load */}
      <Suspense
        fallback={
          <Scroller>
            <Tiles>
              <Skeleton count={8} />
            </Tiles>
          </Scroller>
        }
      >
        <Switch fallback={<Categories open={open} />}>
          <Match when={stars()}>
            <Scroller>
              <Show when={favorites().length} fallback={<None><Symbol size={36}>star</Symbol>{t`Star a GIF to save it here.`}</None>}>
                <Masonry><For each={favorites()}>{(m, i) =>
                  <GifItem index={i()} item={{ url:m.url, title:m.name ?? "", images:{
                    original:{ url:m.url }, fixed_height_small:{ webp:m.url },
                    fixed_width:{ webp:m.url, width:String(m.width ?? 4), height:String(m.height ?? 3) }
                  } }} />
                }</For></Masonry>
              </Show>
            </Scroller>
          </Match>
          <Match when={query()}>
            <GifSearch query={query()} />
          </Match>
        </Switch>
      </Suspense>
    </Stack>
  );
}

const back = "gangio-gif-back";

const Stack = styled("div", {
  base: {
    flex: 1,
    minHeight: 0,
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    "& .gangio-gif-back": {
      display: "grid",
      placeItems: "center",
      width: "28px",
      height: "28px",
      marginLeft: "-6px",
      border: "none",
      borderRadius: "8px",
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface)",
      background: "none",
      animation: "gangioPopIn 0.2s ease-out",
      transition: "background 0.15s, transform 0.2s cubic-bezier(.34,1.56,.64,1)",
      _hover: { background: "color-mix(in srgb, var(--md-sys-color-on-surface) 10%, transparent)", transform: "translateX(-2px)" },
    },
  },
});

/** Scrolling area under the search box */
const Scroller = styled("div", {
  base: {
    flex: 1,
    minHeight: 0,
    overflowY: "auto",
    padding: "0 10px 10px",
  },
});

function Categories(props: { open: (q: string) => void }) {
  const { t } = useLingui();

  const categories = useQuery<GifCategory[]>(() => ({
    queryKey: ["trendingGifCategories"],
    queryFn: () =>
      fetch(`https://api.giphy.com/v1/gifs/categories?api_key=${GIPHY_API_KEY}`)
        .then((r) => r.json())
        .then((resp) =>
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          resp.data.map((cat: any) => ({
            title: cat.name,
            image: cat.gif.images.fixed_height_still.url,
          })),
        ),
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
  }));

  const trending = useQuery<GifResult | null>(() => ({
    queryKey: ["trendingGif1"],
    queryFn: () =>
      fetch(`https://api.giphy.com/v1/gifs/trending?api_key=${GIPHY_API_KEY}&limit=1`)
        .then((r) => r.json())
        .then((resp) => resp.data[0]),
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
    initialData: null,
  }));

  return (
    <Scroller>
      <Tiles>
        <Tile data-trending="" onClick={() => props.open("trending")} style={{ "animation-delay": "0ms" }}>
          <Show when={trending.data}>
            <img src={trending.data!.images.fixed_height_small.webp} alt="" loading="lazy" />
          </Show>
          <span class="veil" />
          <span class="title">
            <Symbol size={20}>trending_up</Symbol>
            {t`Trending GIFs`}
          </span>
        </Tile>
        <Show when={categories.data} fallback={<Skeleton count={7} />}>
          <For each={categories.data}>
            {(cat, i) => (
              <Tile onClick={() => props.open(cat.title)} style={{ "animation-delay": `${Math.min(i() + 1, 12) * 25}ms` }}>
                <img src={cat.image} alt="" loading="lazy" />
                <span class="veil" />
                <span class="title">{cat.title}</span>
              </Tile>
            )}
          </For>
        </Show>
      </Tiles>
    </Scroller>
  );
}

/** Grey shimmering blocks while GIFs load */
function Skeleton(props: { count: number; tall?: boolean }) {
  return (
    <For each={Array.from({ length: props.count })}>
      {(_, i) => (
        <span
          class="gangio-gif-skel"
          style={{
            height: props.tall ? `${[120, 90, 150, 105, 135, 95][i() % 6]}px` : "100px",
            "animation-delay": `${i() * 80}ms`,
          }}
        />
      )}
    </For>
  );
}


const Tiles = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
    gap: "8px",
    "& .gangio-gif-skel": {
      display: "block",
      breakInside: "avoid",
      marginBottom: 0,
      borderRadius: "12px",
      background: "var(--md-sys-color-surface-container-high)",
      animation: "gangioBlink 1.2s ease-in-out infinite",
    },
  },
});

const Tile = styled("button", {
  base: {
    position: "relative",
    overflow: "hidden",
    height: "100px",
    padding: 0,
    border: "none",
    borderRadius: "12px",
    cursor: "pointer",
    isolation: "isolate",
    background: "var(--md-sys-color-surface-container-high)",
    animation: "gangioPopIn 0.35s cubic-bezier(.2,.9,.3,1.1) backwards",
    transition: "transform 0.2s cubic-bezier(.34,1.56,.64,1), box-shadow 0.15s",
    "& img": {
      position: "absolute",
      inset: 0,
      width: "100%",
      height: "100%",
      objectFit: "cover",
      transition: "transform 0.4s cubic-bezier(.2,.8,.2,1)",
    },
    "& .veil": {
      position: "absolute",
      inset: 0,
      background: "rgba(0, 0, 0, 0.6)",
      transition: "background 0.15s",
    },
    "& .title": {
      position: "absolute",
      inset: 0,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      gap: "6px",
      padding: "0 8px",
      fontSize: "14.5px",
      fontWeight: 800,
      textAlign: "center",
      color: "#fff",
      textShadow: "0 1px 3px rgba(0,0,0,0.5)",
    },
    _hover: { transform: "translateY(-2px)", boxShadow: "inset 0 0 0 2px var(--md-sys-color-primary)" },
    "&:hover img": { transform: "scale(1.08)" },
    "&:hover .veil": { background: "rgba(0, 0, 0, 0.42)" },
    "&:active": { transform: "scale(0.97)" },
    "&:focus-visible": { outline: "2px solid var(--md-sys-color-primary)", outlineOffset: "2px" },
    "&[data-trending] .veil": { background: "color-mix(in srgb, var(--md-sys-color-primary) 62%, transparent)" },
    "&[data-trending]:hover .veil": { background: "color-mix(in srgb, var(--md-sys-color-primary) 45%, transparent)" },
  },
});

function GifSearch(props: { query: string }) {
  const { t } = useLingui();
  const search = useQuery<GifResult[]>(() => ({
    queryKey: ["gifs", props.query],
    queryFn: () => {
      const endpoint =
        props.query === "trending"
          ? `https://api.giphy.com/v1/gifs/trending?api_key=${GIPHY_API_KEY}&limit=30`
          : `https://api.giphy.com/v1/gifs/search?api_key=${GIPHY_API_KEY}&q=${encodeURIComponent(props.query)}&limit=30`;
      return fetch(endpoint)
        .then((r) => r.json())
        .then((resp) => resp.data);
    },
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
  }));

  const list = createMemo(() => search.data ?? []);

  return (
    <Scroller>
      <Show
        when={!search.isLoading}
        fallback={
          <Masonry>
            <Skeleton count={8} tall />
          </Masonry>
        }
      >
        <Show
          when={list().length}
          fallback={
            <None>
              <Symbol size={40}>search_off</Symbol>
              <strong>{t`No GIFs found`}</strong>
              <span>{t`Try another word.`}</span>
            </None>
          }
        >
          <Masonry>
            <For each={list()}>{(item, i) => <GifItem item={item} index={i()} />}</For>
          </Masonry>
        </Show>
      </Show>
    </Scroller>
  );
}

const Masonry = styled("div", {
  base: {
    columnCount: 2,
    columnGap: "8px",
    "& .gangio-gif-skel": {
      display: "block",
      breakInside: "avoid",
      marginBottom: "8px",
      borderRadius: "12px",
      background: "var(--md-sys-color-surface-container-high)",
      animation: "gangioBlink 1.2s ease-in-out infinite",
    },
  },
});

const None = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "4px",
    padding: "56px 0",
    fontSize: "13px",
    color: "var(--md-sys-color-on-surface-variant)",
    animation: "gangioPopIn 0.3s ease-out",
    "& strong": { fontSize: "15px", color: "var(--md-sys-color-on-surface)" },
  },
});

const GifItem = (props: { item: GifResult; index: number }) => {
  const { t } = useLingui();
  const { onMessage, close } = useContext(CompositionMediaPickerContext);
  const state = useState();
  const [busy, setBusy] = createSignal(false);
  const [failed, setFailed] = createSignal(false);
  const url = () => props.item.images.original.url;
  const label = () => isSaved(url()) ? t`Remove from favorites` : t`Add to favorites`;
  const ratio = () => {
    const w = Number(props.item.images.fixed_width?.width);
    const h = Number(props.item.images.fixed_width?.height);
    return w && h ? `${w} / ${h}` : "4 / 3";
  };

  return (
    <div style={{ position:"relative", "break-inside":"avoid", "margin-bottom":"8px" }}>
    <Gif
      style={{ "aspect-ratio": ratio(), "animation-delay": `${Math.min(props.index, 12) * 30}ms` }}
      aria-label={props.item.title || t`Send GIF`}
      onClick={() => {
        onMessage(`![](${props.item.images.original.url})`);
        close();
      }}
    >
      <img src={props.item.images.fixed_width?.webp ?? props.item.images.fixed_height_small.webp} alt="" loading="lazy" />
      <span class="send">
        <Symbol size={16}>send</Symbol>
      </span>
    </Gif>
    <button type="button" title={label()} aria-label={label()} aria-pressed={isSaved(url())}
      disabled={busy()} style={{position:"absolute", top:"6px", left:"6px", background:"#161624ca",
        color:isSaved(url()) ? "#ffda65" : "white", border:0, "border-radius":"50%", cursor:"pointer",
        width:"32px", height:"32px", display:"grid", "place-items":"center" }}
      onClick={async e => {
        e.stopPropagation();
        setBusy(true); setFailed(false);
        try {
          const image = props.item.images.fixed_width;
          await toggleSaved(state.auth.getSession()?.token, { kind:"gif", url:url(), name:props.item.title || null,
            width:Number(image?.width) || null, height:Number(image?.height) || null });
        } catch { setFailed(true); } finally { setBusy(false); }
      }}>
      <Symbol size={20} fill={isSaved(url())}>star</Symbol>
    </button>
    <Show when={failed()}><span role="alert">{t`Try again`}</span></Show>
    </div>
  );
};

const Gif = styled("button", {
  base: {
    position: "relative",
    display: "block",
    width: "100%",
    marginBottom: "8px",
    padding: 0,
    overflow: "hidden",
    breakInside: "avoid",
    border: "none",
    borderRadius: "12px",
    cursor: "pointer",
    background: "var(--md-sys-color-surface-container-high)",
    animation: "gangioPopIn 0.35s cubic-bezier(.2,.9,.3,1.1) backwards",
    transition: "transform 0.2s cubic-bezier(.34,1.56,.64,1), box-shadow 0.15s",
    "& img": { display: "block", width: "100%", height: "100%", objectFit: "cover" },
    "& .send": {
      position: "absolute",
      right: "6px",
      bottom: "6px",
      display: "grid",
      placeItems: "center",
      width: "28px",
      height: "28px",
      borderRadius: "50%",
      color: "#fff",
      background: "var(--md-sys-color-primary)",
      opacity: 0,
      transform: "scale(0.6)",
      transition: "opacity 0.15s, transform 0.25s cubic-bezier(.34,1.56,.64,1)",
    },
    _hover: { transform: "translateY(-2px)", boxShadow: "0 0 0 2px var(--md-sys-color-primary)" },
    "&:hover .send": { opacity: 1, transform: "scale(1)" },
    "&:active": { transform: "scale(0.97)" },
  },
});
