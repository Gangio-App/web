import { Show, createSignal, onCleanup, onMount } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { liveFetch } from "@revolt/common/lib/gangio";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

type Steam = {
  isPlaying: boolean;
  appid?: string;
  game?: string;
  iconUrl?: string | null;
  startedAt?: string;
};

const [game, setGame] = createSignal<Steam | null>(null);

/** The game you are playing right now, if any; the user panel squares off under it */
export const playingNow = () => game();

/** "12:04" under an hour, "1:05:09" after */
function clock(since: number, now: number) {
  const s = Math.max(0, Math.floor((now - since) / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

/**
 * Shown above your user panel while Steam says you are in a game, the same
 * way the voice card sits there during a call: the game's art blurred
 * behind, its icon and name, and a running timer.
 */
export function GameNow(props: { userId: string }) {
  const { t } = useLingui();
  const [now, setNow] = createSignal(Date.now());

  const load = async () => {
    try {
      const res = await liveFetch(`/api/steam/nowplaying/${props.userId}`);
      const json: Steam | null = res?.ok ? await res.json() : null;
      setGame(json?.isPlaying && json.game ? json : null);
    } catch {
      // keep what we had, the next poll tries again
    }
  };

  onMount(() => {
    load();
    const poll = setInterval(load, 60_000);
    const tick = setInterval(() => setNow(Date.now()), 1000);
    onCleanup(() => {
      clearInterval(poll);
      clearInterval(tick);
      setGame(null);
    });
  });

  const art = (g: Steam) =>
    g.appid ? `https://cdn.cloudflare.steamstatic.com/steam/apps/${g.appid}/header.jpg` : undefined;
  const icon = (g: Steam) => {
    if (g.appid && g.iconUrl) {
      const hash = g.iconUrl.replace(/^.*\/([a-f0-9]+)\.jpg$/, "$1");
      return `https://cdn.cloudflare.steamstatic.com/steamcommunity/public/images/apps/${g.appid}/${hash}.jpg`;
    }
    return g.appid
      ? `https://cdn.cloudflare.steamstatic.com/steam/apps/${g.appid}/capsule_sm_120.jpg`
      : "/assets/socials/steam.svg";
  };

  return (
    <Show when={game()}>
      {(g) => (
        <Card data-game-now="">
          <div class="bg" style={{ "background-image": art(g()) ? `url("${art(g())}")` : undefined }} />
          <img class="icon" src={icon(g())} alt="" draggable={false} />
          <div class="txt">
            <span class="state">
              <i />
              <Trans>Playing</Trans>
              <Show when={g().startedAt}>
                <b>{clock(new Date(g().startedAt!).getTime(), now())}</b>
              </Show>
            </span>
            <strong>{g().game}</strong>
          </div>
          <Show when={g().appid}>
            <a
              class="open"
              href={`https://store.steampowered.com/app/${g().appid}`}
              target="_blank"
              rel="noreferrer"
              aria-label={t`Open in Steam`}
              use:floating={{ tooltip: { placement: "top", content: t`Open in Steam` } }}
            >
              <Symbol size={18}>open_in_new</Symbol>
            </a>
          </Show>
        </Card>
      )}
    </Show>
  );
}

const Card = styled("div", {
  base: {
    position: "relative",
    isolation: "isolate",
    flexShrink: 0,
    display: "flex",
    alignItems: "center",
    gap: "10px",
    // top part of one card with the user panel (or voice card) underneath
    margin: "0 8px",
    padding: "10px 8px 10px 10px",
    overflow: "hidden",
    borderRadius: "16px 16px 0 0",
    background: "var(--md-sys-color-surface-container-high)",
    boxShadow:
      "0 -8px 24px -12px rgba(0, 0, 0, 0.45), inset 1px 1px 0 color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent), inset -1px 0 0 color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
    borderBottom: "1px solid var(--gangio-divider)",
    animation: "gangioMenuRise 0.24s cubic-bezier(.23, 1, .32, 1) both",
    transformOrigin: "bottom center",
    "& .bg": {
      position: "absolute",
      inset: "-16px",
      zIndex: -1,
      backgroundSize: "cover",
      backgroundPosition: "center",
      filter: "blur(14px) saturate(1.2) brightness(0.45)",
      opacity: 0.9,
    },
    "& .icon": {
      flexShrink: 0,
      width: "36px",
      height: "36px",
      borderRadius: "9px",
      objectFit: "cover",
      boxShadow: "0 4px 12px -4px rgba(0, 0, 0, 0.6), 0 0 0 1px rgba(255, 255, 255, 0.12)",
    },
    "& .txt": { flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "1px" },
    "& .state": {
      display: "flex",
      alignItems: "center",
      gap: "6px",
      fontSize: "12px",
      fontWeight: 800,
      color: "#10b981",
    },
    "& .state i": {
      width: "7px",
      height: "7px",
      borderRadius: "50%",
      background: "#10b981",
      animation: "gangioBlink 1.6s ease-in-out infinite",
    },
    "& .state b": { fontWeight: 700, fontVariantNumeric: "tabular-nums", color: "rgba(255, 255, 255, 0.7)" },
    "& strong": {
      fontSize: "14px",
      fontWeight: 800,
      color: "#fff",
      overflow: "hidden",
      whiteSpace: "nowrap",
      textOverflow: "ellipsis",
    },
    "& .open": {
      display: "grid",
      placeItems: "center",
      width: "32px",
      height: "32px",
      borderRadius: "8px",
      color: "rgba(255, 255, 255, 0.75)",
      transition: "background-color var(--transitions-fast), color var(--transitions-fast)",
      "&:hover": { color: "#fff", background: "rgba(255, 255, 255, 0.14)" },
    },
  },
});
