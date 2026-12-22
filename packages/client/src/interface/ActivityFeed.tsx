import { For, Show, createMemo, createSignal, onCleanup, onMount } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import type { Channel, User } from "stoat.js";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { activityFor, elapsedSince, frameFor, watchActivity, liveFetch } from "@revolt/common/lib/gangio";
import { gameIconFor } from "@revolt/common/lib/gameIcons";
import { useModals } from "@revolt/modal";
import { useNavigate } from "@revolt/routing";
import { VoiceTime } from "./VoiceTime";
import { useVoice } from "@revolt/rtc";
import { Avatar, NameGlow, UserStatus } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

interface Live {
  game?: { name: string; icon?: string | null };
  music?: { title: string; artist: string; art?: string | null };
  anime?: { title: string; episode?: string; poster?: string };
}

/** Steam / Spotify / anime for one person; failures just mean "nothing" */
async function loadLive(userId: string): Promise<Live> {
  const get = (url: string) =>
    liveFetch(url)
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
  const [steam, spotify, anime] = await Promise.all([
    get(`/api/steam/nowplaying/${userId}`),
    get(`/api/spotify/nowplaying/${userId}`),
    get(`/api/anime/watching/${userId}`),
  ]);
  return {
    game: steam?.isPlaying ? { name: steam.game, icon: steam.iconUrl ?? steam.logoUrl } : undefined,
    music: spotify?.isPlaying ? { title: spotify.title, artist: spotify.artist, art: spotify.albumArt } : undefined,
    anime: anime?.isWatching ? anime : undefined,
  };
}

/**
 * Compact "Active now" column for the Friends hub
 */
export function ActiveNow() {
  const client = useClient();
  const { t } = useLingui();

  const friends = createMemo(() =>
    client()
      .users.toList()
      .filter((u) => u.relationship === "Friend" && u.online)
      .slice(0, 60),
  );

  const [live, setLive] = createSignal<Record<string, Live>>({});
  let alive = true;
  async function refresh() {
    const results = await Promise.all(friends().map(async (u) => [u.id, await loadLive(u.id)] as const));
    if (alive) setLive(Object.fromEntries(results));
  }
  const stops: (() => void)[] = [];
  onMount(() => {
    refresh();
    const timer = setInterval(refresh, 30_000);
    for (const u of friends()) stops.push(watchActivity(u.id));
    onCleanup(() => clearInterval(timer));
  });
  onCleanup(() => {
    alive = false;
    stops.forEach((s) => s());
  });

  const voiceOf = (id: string): Channel | undefined => client().channels.find((c) => !!c.voiceParticipants?.has(id));

  /** one line per friend, most interesting thing first */
  const people = createMemo(() => {
    const out: { user: User; icon: string; tone: string; line: string; sub?: string; art?: string | null }[] = [];
    for (const user of friends()) {
      const l = live()[user.id] ?? {};
      const voice = voiceOf(user.id);
      const streaming = !!voice?.voiceParticipants.get(user.id)?.isScreensharing();
      const sharedActivity = activityFor(user.id);
      const shared = sharedActivity?.text;
      if (streaming) out.push({ user, icon: "screen_share", tone: "red", line: shared ?? t`Streaming`, sub: voice!.server ? voice!.name : undefined });
      else if (l.game) out.push({ user, icon: "sports_esports", tone: "blue", line: l.game.name, sub: t`Playing`, art: l.game.icon });
      else if (l.anime) out.push({ user, icon: "live_tv", tone: "purple", line: l.anime.title, sub: l.anime.episode, art: l.anime.poster });
      else if (l.music) out.push({ user, icon: "music_note", tone: "spotify", line: l.music.title, sub: l.music.artist, art: l.music.art });
      else if (shared) out.push({ user, icon: sharedActivity?.kind === "playing" ? "sports_esports" : "smart_display", tone: sharedActivity?.kind === "playing" ? "blue" : "red", line: shared, sub: sharedActivity?.kind === "playing" ? (sharedActivity.since ? `${t`Playing`} · ${elapsedSince(sharedActivity.since)}` : t`Playing`) : undefined, art: sharedActivity?.kind === "playing" ? gameIconFor(shared) : undefined });
    }
    return out;
  });

  const calls = createMemo(() => {
    const map = new Map<string, { channel: Channel; users: User[] }>();
    for (const user of friends()) {
      const ch = voiceOf(user.id);
      if (!ch) continue;
      const g = map.get(ch.id) ?? { channel: ch, users: [] };
      g.users.push(user);
      map.set(ch.id, g);
    }
    return [...map.values()];
  });

  return (
    <Base>
      <h3 data-activity-heading="">
        <Trans>Active now</Trans>
      </h3>
      <Show
        when={people().length || calls().length}
        fallback={
          <Quiet data-quiet="">
            <strong>
              <Trans>It's quiet for now…</Trans>
            </strong>
            <span>
              <Trans>When a friend plays a game, listens to music or hangs out in voice, you'll see it here.</Trans>
            </span>
          </Quiet>
        }
      >
        <For each={calls()}>{(call) => <CallCard channel={call.channel} users={call.users} />}</For>
        <For each={people()}>
          {(p) => (
            <PersonCard user={p.user} icon={p.icon} tone={p.tone} line={p.line} sub={p.sub} art={p.art} />
          )}
        </For>
      </Show>
    </Base>
  );
}

function CallCard(props: { channel: Channel; users: User[] }) {
  const navigate = useNavigate();
  const voice = useVoice();
  const client = useClient();
  const inCall = () => voice.channel()?.id === props.channel.id;

  return (
    <Card>
      <div class="top">
        <Show
          when={props.channel.server}
          fallback={
            <span class="ic" data-tone="green">
              <Symbol size={18}>call</Symbol>
            </span>
          }
        >
          <Avatar size={32} src={props.channel.server!.animatedIconURL} fallback={props.channel.server!.name} shape="rounded-square" />
        </Show>
        <div class="txt">
          <strong>
            {props.channel.server ? props.channel.name : <Trans>Private call</Trans>}
          </strong>
          <span>{props.channel.server?.name ?? props.users.map((u) => u.displayName).join(", ")}</span>
        </div>
        <VoiceTime channel={props.channel} userId={inCall() ? client().user?.id : undefined} />
      </div>
      <div class="bottom">
        <div class="faces">
          <For each={props.users.slice(0, 5)}>
            {(u) => <Avatar size={24} src={u.animatedAvatarURL} />}
          </For>
          <Show when={props.users.length > 5}>
            <i>+{props.users.length - 5}</i>
          </Show>
        </div>
        <button
          type="button"
          disabled={inCall()}
          onClick={() => {
            voice.connect(props.channel);
            navigate(props.channel.path);
          }}
        >
          {inCall() ? <Trans>Joined</Trans> : <Trans>Join</Trans>}
        </button>
      </div>
    </Card>
  );
}

function PersonCard(props: { user: User; icon: string; tone: string; line: string; sub?: string; art?: string | null }) {
  const { openModal } = useModals();
  return (
    <Card data-clickable="" onClick={() => openModal({ type: "user_profile", user: props.user })}>
      <div class="top">
        <Avatar
          size={32}
          src={props.user.animatedAvatarURL}
          frame={frameFor(props.user.id) ?? undefined}
          holepunch="bottom-right"
          overlay={<UserStatus.Graphic status={props.user.presence} userId={props.user?.id} />}
        />
        <div class="txt">
          <strong>
            <NameGlow userId={props.user.id}>{props.user.displayName}</NameGlow>
          </strong>
          <span
            class="act"
            data-tone={props.tone}
            use:floating={{ tooltip: { placement: "top", content: props.sub ? `${props.line} · ${props.sub}` : props.line } }}
          >
            <i class="chip">
              <Symbol size={14} fill>{props.icon}</Symbol>
            </i>
            <em>{props.line}</em>
          </span>
        </div>
        <Show when={props.art}>
          <img
            class="art"
            src={props.art!}
            alt=""
            use:floating={{ tooltip: { placement: "left", content: props.sub ? `${props.line} · ${props.sub}` : props.line } }}
          />
        </Show>
      </div>
      <Show when={props.sub}>
        <small data-tone={props.tone}>
          <b />
          {props.sub}
        </small>
      </Show>
    </Card>
  );
}

const Base = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    "& h3": { margin: "2px 2px 6px", fontSize: "18px", fontWeight: 900, color: "var(--md-sys-color-on-surface)" },
  },
});

const Quiet = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4px",
    padding: "16px",
    borderRadius: "16px",
    textAlign: "center",
    background: "var(--md-sys-color-surface-container)",
    "& strong": { fontSize: "14px", color: "var(--md-sys-color-on-surface)" },
    "& span": { fontSize: "12.5px", lineHeight: 1.5, color: "var(--md-sys-color-on-surface-variant)" },
  },
});

const Card = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    padding: "10px 12px",
    borderRadius: "14px",
    background: "var(--md-sys-color-surface-container)",
    animation: "gangioFadeUp 0.25s ease-out both",
    transition: "background 0.12s",
    "&[data-clickable]": { cursor: "pointer", _hover: { background: "var(--md-sys-color-surface-container-high)" } },
    "& .top": { display: "flex", alignItems: "center", gap: "10px", minWidth: 0 },
    "& .ic": { display: "grid", placeItems: "center", width: "32px", height: "32px", borderRadius: "10px", flexShrink: 0 },
    "& .ic[data-tone=green]": { color: "var(--md-sys-color-primary)", background: "color-mix(in srgb, var(--md-sys-color-primary) 14%, transparent)" },
    "& .txt": { flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "1px" },
    "& .txt > strong, & .txt > span": { overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" },
    "& .txt strong": { fontSize: "13.5px", fontWeight: 700, color: "var(--md-sys-color-on-surface)" },
    "& .txt > span": { fontSize: "12px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .act": { display: "flex", alignItems: "center", gap: "6px", "--tone": "var(--md-sys-color-primary)" },
    "& .act[data-tone=blue], & small[data-tone=blue]": { "--tone": "#5b8cff" },
    "& .act[data-tone=purple], & small[data-tone=purple]": { "--tone": "#a974ff" },
    "& .act[data-tone=spotify], & small[data-tone=spotify]": { "--tone": "#1db954" },
    "& .act[data-tone=red], & small[data-tone=red]": { "--tone": "#ef4444" },
    "& .chip": {
      display: "grid",
      placeItems: "center",
      width: "20px",
      height: "20px",
      flexShrink: 0,
      borderRadius: "6px",
      color: "var(--tone)",
      background: "color-mix(in srgb, var(--tone) 18%, transparent)",
    },
    "& .act em": { fontStyle: "normal", fontWeight: 600, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" },
    "& .art": { width: "40px", height: "40px", borderRadius: "10px", objectFit: "cover", flexShrink: 0 },
    "& small": {
      display: "flex",
      alignItems: "center",
      gap: "6px",
      paddingLeft: "42px",
      marginTop: "-4px",
      fontSize: "11.5px",
      fontWeight: 600,
      color: "var(--md-sys-color-on-surface-variant)",
      "--tone": "var(--md-sys-color-primary)",
    },
    "& small b": { width: "6px", height: "6px", borderRadius: "50%", background: "var(--tone)", flexShrink: 0 },
    "& .bottom": { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" },
    "& .faces": { display: "flex", alignItems: "center" },
    "& .faces > *": { marginRight: "-6px", borderRadius: "50%", boxShadow: "0 0 0 2px var(--md-sys-color-surface-container)" },
    "& .faces i": { marginLeft: "10px", fontStyle: "normal", fontSize: "11px", fontWeight: 800, color: "var(--md-sys-color-on-surface-variant)", boxShadow: "none" },
    "& .bottom button": {
      height: "28px",
      padding: "0 12px",
      border: "none",
      borderRadius: "8px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "12px",
      fontWeight: 800,
      color: "var(--md-sys-color-on-primary)",
      background: "var(--md-sys-color-primary)",
      _disabled: { opacity: 0.5, cursor: "default" },
    },
  },
});
