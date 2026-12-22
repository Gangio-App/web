import { For, Index, Show, createEffect, createMemo, createSignal, onCleanup, onMount } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import type { Channel, User } from "stoat.js";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { activityFor, elapsedSince, fetchStreamThumb, frameFor, watchActivity, liveFetch } from "@revolt/common/lib/gangio";
import { gameIconFor } from "@revolt/common/lib/gameIcons";
import { useModals } from "@revolt/modal";
import { useNavigate } from "@revolt/routing";
import { VoiceTime } from "./VoiceTime";
import { useVoice } from "@revolt/rtc";
import { useState } from "@revolt/state";
import { Avatar, NameGlow, UserStatus } from "@revolt/ui";
import { SolidIcon, type SolidIconName } from "@revolt/ui/components/utils/SolidIcon";

interface Live {
  game?: { name: string; icon?: string | null; since?: number };
  music?: { title: string; artist: string; art?: string | null; at?: number; length?: number };
  anime?: { title: string; episode?: string; poster?: string };
}

/** One thing a friend is doing */
interface Doing {
  tone: "red" | "blue" | "purple" | "spotify";
  icon: SolidIconName;
  label: string;
  title: string;
  detail?: string;
  since?: number;
  art?: string | null;
  song?: { at: number; length: number };
  /** the voice channel they stream in */
  stream?: Channel;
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
    game: steam?.isPlaying ? {
          name: steam.game,
          // the store picture is sharp at this size, the list icon is 32px
          icon: steam.appid
            ? `https://cdn.cloudflare.steamstatic.com/steam/apps/${steam.appid}/capsule_231x87.jpg`
            : steam.iconUrl ?? steam.logoUrl,
          since: steam.startedAt ? new Date(steam.startedAt).getTime() : undefined,
        } : undefined,
    music: spotify?.isPlaying ? {
          title: spotify.title,
          artist: spotify.artist,
          art: spotify.albumArt,
          // when the song began, so the bar can move between refreshes
          at: spotify.duration_ms ? Date.now() - (spotify.progress_ms ?? 0) : undefined,
          length: spotify.duration_ms,
        } : undefined,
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

  const listening = (app: string) => t`Listening to ${app}`;

  /** everything one friend is doing right now, a stream first */
  function doing(user: User): Doing[] {
    const out: Doing[] = [];
    const l = live()[user.id] ?? {};
    const voice = voiceOf(user.id);
    const shared = activityFor(user.id);
    const streaming = !!voice?.voiceParticipants.get(user.id)?.isScreensharing();
    const same = (name: string) => shared?.text.toLowerCase() === name.toLowerCase();

    if (streaming) {
      out.push({
        tone: "red",
        icon: "screen",
        label: t`Streaming`,
        title: shared?.text ?? (voice!.server ? voice!.name : user.displayName),
        since: shared?.since,
        art: shared ? l.game && same(l.game.name) ? l.game.icon : gameIconFor(shared.text) : undefined,
        stream: voice,
      });
    }
    if (l.game && !(streaming && same(l.game.name)))
      out.push({ tone: "blue", icon: "gamepad", label: t`Playing`, title: l.game.name, since: l.game.since ?? (same(l.game.name!) ? shared?.since : undefined), art: l.game.icon });
    if (shared && !streaming && !(l.game && same(l.game.name)) && !(shared.kind === "listening" && l.music))
      out.push({
        tone: shared.kind === "playing" ? "blue" : shared.kind === "listening" ? "spotify" : "purple",
        icon: shared.kind === "playing" ? "gamepad" : shared.kind === "listening" ? "music" : "video",
        label: shared.kind === "playing" ? t`Playing` : shared.kind === "listening" ? listening(shared.text) : t`Watching`,
        title: shared.text,
        since: shared.since,
        art: gameIconFor(shared.text),
      });
    if (l.anime) out.push({ tone: "purple", icon: "tv", label: t`Watching`, title: l.anime.title, detail: l.anime.episode, art: l.anime.poster });
    if (l.music)
      out.push({ tone: "spotify", icon: "music", label: listening("Spotify"), title: l.music.title, detail: l.music.artist, art: l.music.art, song: l.music.at && l.music.length ? { at: l.music.at, length: l.music.length } : undefined });
    return out;
  }

  // the people themselves stay the same objects, so cards update in place
  const people = createMemo(() => {
    const live = (u: User) => !!doing(u)[0]?.stream;
    return friends()
      .filter((u) => doing(u).length)
      .sort((a, b) => Number(live(b)) - Number(live(a)));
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
          {(user) => <PersonCard user={user} doing={doing(user)} />}
        </For>
      </Show>
    </Base>
  );
}

function CallCard(props: { channel: Channel; users: User[] }) {
  const navigate = useNavigate();
  const voice = useVoice();
  const client = useClient();
  const { t } = useLingui();
  const inCall = () => voice.channel()?.id === props.channel.id;
  const names = () => props.users.map((u) => u.displayName).join(", ");
  const place = () => (props.channel.server ? `${props.channel.name} · ${props.channel.server.name}` : t`Private call`);

  return (
    <Card>
      <div class="top">
        <Show
          when={props.channel.server}
          fallback={
            <span class="ic" data-tone="green">
              <SolidIcon name="phone" size={18} />
            </span>
          }
        >
          <Avatar size={32} src={props.channel.server!.animatedIconURL} fallback={props.channel.server!.name} shape="rounded-square" />
        </Show>
        <div class="txt" use:floating={{ tooltip: { placement: "top", content: place() } }}>
          <strong>
            {props.channel.server ? props.channel.name : <Trans>Private call</Trans>}
          </strong>
          <Show when={props.channel.server}>
            <span>{props.channel.server!.name}</span>
          </Show>
        </div>
        <VoiceTime channel={props.channel} userId={inCall() ? client().user?.id : undefined} icon />
      </div>
      <div class="bottom">
        <div class="faces">
          <For each={props.users.slice(0, 5)}>
            {(u) => (
              <span class="face" use:floating={{ tooltip: { placement: "top", content: u.displayName } }}>
                <Avatar size={26} src={u.animatedAvatarURL} />
              </span>
            )}
          </For>
          <Show when={props.users.length > 5}>
            <i>+{props.users.length - 5}</i>
          </Show>
        </div>
        <span class="names" use:floating={{ tooltip: { placement: "top", content: names() } }}>
          {names()}
        </span>
        <button
          type="button"
          class="join"
          disabled={inCall()}
          use:floating={{ tooltip: { placement: "top", content: inCall() ? t`Joined` : t`Join Voice` } }}
          onClick={() => {
            voice.connect(props.channel);
            navigate(props.channel.path);
          }}
        >
          <SolidIcon name={inCall() ? "check" : "headphones"} size={16} />
          {inCall() ? <Trans>Joined</Trans> : <Trans>Join</Trans>}
        </button>
      </div>
    </Card>
  );
}

/** One friend: who they are, then a block for each thing they are doing */
function PersonCard(props: { user: User; doing: Doing[] }) {
  const { openModal } = useModals();
  const { t } = useLingui();
  return (
    <Card data-clickable="" onClick={() => openModal({ type: "user_profile", user: props.user })}>
      <div class="top">
        <span class="who" use:floating={{ tooltip: { placement: "top", content: t`View profile` } }}>
          <Avatar
            size={36}
            src={props.user.animatedAvatarURL}
            frame={frameFor(props.user.id) ?? undefined}
            holepunch="bottom-right"
            overlay={<UserStatus.Graphic status={props.user.presence} userId={props.user?.id} />}
          />
        </span>
        <div class="txt">
          <strong class="name">
            <NameGlow userId={props.user.id}>{props.user.displayName}</NameGlow>
          </strong>
          <span class="does">
            <For each={props.doing}>
              {(d) => (
                <span data-tone={d.tone}>
                  <SolidIcon name={d.icon} size={14} />
                  {d.label}
                </span>
              )}
            </For>
          </span>
        </div>
        <Show when={props.doing[0]?.stream}>
          <span class="live">
            <Trans>LIVE</Trans>
          </span>
        </Show>
      </div>
      <Index each={props.doing}>{(d) => <ActivityBlock user={props.user} doing={d()} />}</Index>
    </Card>
  );
}

const [minute, setMinute] = createSignal(Date.now());
let clocks = 0;
let clock: ReturnType<typeof setInterval>;

function ActivityBlock(props: { user: User; doing: Doing }) {
  const navigate = useNavigate();
  const voice = useVoice();
  const { t } = useLingui();
  const [broken, setBroken] = createSignal<string>();
  const art = () => (props.doing.art && props.doing.art !== broken() ? props.doing.art : undefined);

  const since = () => {
    const time = new Date(props.doing.since ?? 0).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    return t`Since ${time}`;
  };

  onMount(() => {
    if (!clocks++) {
      setMinute(Date.now());
      clock = setInterval(() => setMinute(Date.now()), 30_000);
    }
    onCleanup(() => {
      if (!--clocks) clearInterval(clock);
    });
  });

  return (
    <div class="block" data-tone={props.doing.tone}>
      <Show when={props.doing.stream}>
        <StreamPicture userId={props.user.id} />
      </Show>
      <div class="row">
        <span class="pic" use:floating={{ tooltip: { placement: "top", content: props.doing.label } }}>
          <Show when={art()} fallback={<SolidIcon name={props.doing.icon} size={26} />}>
            <img src={art()!} alt="" onError={() => setBroken(art())} />
          </Show>
        </span>
        <div class="what">
          <b use:floating={{ tooltip: { placement: "top", content: props.doing.title } }}>{props.doing.title}</b>
          <Show when={props.doing.detail}>
            <span>{props.doing.detail}</span>
          </Show>
          <Show when={props.doing.stream?.server}>
            <span class="where">
              <SolidIcon name="volume" size={14} />
              <em>{props.doing.stream!.name} · {props.doing.stream!.server!.name}</em>
            </span>
          </Show>
          <Show when={props.doing.since}>
            <span class="time" use:floating={{ tooltip: { placement: "top", content: since() } }}>
              <SolidIcon name="clock" size={14} />
              {elapsedSince(props.doing.since!, minute())}
            </span>
          </Show>
        </div>
      </div>
      <Show when={props.doing.song} keyed>
        {(song) => <SongBar at={song.at} length={song.length} />}
      </Show>
      <Show when={props.doing.stream}>
        <button
          type="button"
          class="watch"
          onClick={(e) => {
            e.stopPropagation();
            const channel = props.doing.stream!;
            if (voice.channel()?.id !== channel.id) voice.connect(channel);
            navigate(channel.path);
          }}
        >
          <SolidIcon name="play" size={15} />
          {t`Watch stream`}
        </button>
      </Show>
    </div>
  );
}

/** The latest picture of a stream; nothing at all until there is one */
function StreamPicture(props: { userId: string }) {
  const state = useState();
  const [image, setImage] = createSignal<string | null>(null);
  createEffect(() => {
    const id = props.userId;
    let gone = false;
    const load = () =>
      fetchStreamThumb(state.auth.getSession()?.token, id)
        .then((r) => !gone && setImage(r.image))
        .catch(() => void 0);
    load();
    const timer = setInterval(load, 20_000);
    onCleanup(() => {
      gone = true;
      clearInterval(timer);
    });
  });
  return (
    <Show when={image()}>
      <img class="screen" src={image()!} alt="" />
    </Show>
  );
}

const clockText = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

function SongBar(props: { at: number; length: number }) {
  const [now, setNow] = createSignal(Date.now());
  const timer = setInterval(() => setNow(Date.now()), 1000);
  onCleanup(() => clearInterval(timer));
  const done = () => Math.min(props.length, Math.max(0, now() - props.at));
  return (
    <div class="song">
      <i>
        <u style={{ transform: `scaleX(${done() / props.length})` }} />
      </i>
      <span>{clockText(done())}</span>
      <span>{clockText(props.length)}</span>
    </div>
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
    gap: "10px",
    padding: "12px",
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
    "& .who, & .face": { display: "flex", flexShrink: 0 },
    "& .txt > .does": { display: "flex", alignItems: "center", gap: "10px", marginTop: "1px" },
    "& .does > span": { "--tone": "#7ea2ff", display: "flex", alignItems: "center", gap: "5px", minWidth: 0 },
    "& .does > span[data-tone=purple]": { "--tone": "#b98cff" },
    "& .does > span[data-tone=spotify]": { "--tone": "#1db954" },
    "& .does > span[data-tone=red]": { "--tone": "#f2777b" },
    "& .does svg": { color: "var(--tone)" },
    // room for glowing name styles, which were cut off
    "& .txt > .name": { padding: "2px 6px", margin: "-2px -6px", fontSize: "14px", lineHeight: 1.3 },
    "& .live": {
      flexShrink: 0,
      padding: "3px 7px",
      borderRadius: "6px",
      fontSize: "10.5px",
      fontWeight: 800,
      lineHeight: 1.2,
      color: "#fff",
      background: "#e5484d",
    },
    "& .block": {
      "--tone": "#5b8cff",
      display: "flex",
      flexDirection: "column",
      gap: "10px",
      padding: "10px",
      borderRadius: "10px",
      background: "var(--md-sys-color-surface-container-low)",
    },
    "& .block[data-tone=purple]": { "--tone": "#a974ff" },
    "& .block[data-tone=spotify]": { "--tone": "#1db954" },
    "& .block[data-tone=red]": { "--tone": "#f2777b" },
    "& .screen": { width: "100%", aspectRatio: "16 / 9", objectFit: "cover", borderRadius: "8px", display: "block", background: "#000" },
    "& .row": { display: "flex", alignItems: "center", gap: "12px", minWidth: 0 },
    "& .pic": {
      display: "grid",
      placeItems: "center",
      width: "52px",
      height: "52px",
      flexShrink: 0,
      borderRadius: "10px",
      overflow: "hidden",
      color: "var(--tone)",
      background: "color-mix(in srgb, var(--tone) 14%, transparent)",
    },
    "& .pic img": { width: "100%", height: "100%", objectFit: "cover" },
    "& .what": { flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "2px", fontSize: "12px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .what b": { fontSize: "14px", fontWeight: 700, color: "var(--md-sys-color-on-surface)" },
    "& .what b, & .what > span, & .where em": { overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" },
    "& .where, & .time": { display: "flex", alignItems: "center", gap: "5px" },
    "& .time": { alignSelf: "flex-start" },
    "& .where em": { fontStyle: "normal", minWidth: 0 },
    "& .what .time": { fontWeight: 600, fontVariantNumeric: "tabular-nums", color: "var(--gangio-voice-ok, #10b981)" },
    "& .song": { display: "grid", gridTemplateColumns: "auto auto", justifyContent: "space-between", rowGap: "5px", fontSize: "11px", fontVariantNumeric: "tabular-nums", color: "var(--md-sys-color-on-surface-variant)" },
    "& .song i": { gridColumn: "1 / -1", height: "4px", borderRadius: "2px", overflow: "hidden", background: "var(--md-sys-color-surface-container-highest)" },
    "& .song u": { display: "block", height: "100%", transformOrigin: "left", background: "var(--tone)", transition: "transform 1s linear" },
    "& .watch": {
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      gap: "6px",
      height: "36px",
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "13px",
      fontWeight: 700,
      color: "#fff",
      background: "#7C5CFF",
      boxShadow: "inset 0 -3px 0 #5a3bd6",
      transition: "background 0.12s, transform 0.08s, box-shadow 0.08s",
      _hover: { background: "#8a6dff" },
      _active: { transform: "translateY(2px)", boxShadow: "inset 0 -1px 0 #5a3bd6" },
    },
    "& .names": { flex: 1, minWidth: 0, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis", fontSize: "12px", color: "var(--md-sys-color-on-surface-variant)", paddingLeft: "6px" },
    "& .bottom": { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" },
    "& .faces": { display: "flex", alignItems: "center" },
    "& .faces > *": { marginRight: "-6px", borderRadius: "50%", boxShadow: "0 0 0 2px var(--md-sys-color-surface-container)" },
    "& .faces i": { marginLeft: "10px", fontStyle: "normal", fontSize: "11px", fontWeight: 800, color: "var(--md-sys-color-on-surface-variant)", boxShadow: "none" },
    "& .join": {
      display: "flex",
      alignItems: "center",
      gap: "6px",
      flexShrink: 0,
      height: "34px",
      padding: "0 14px 2px 12px",
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "13px",
      fontWeight: 800,
      color: "#fff",
      background: "#7C5CFF",
      boxShadow: "inset 0 -3px 0 #5a3bd6",
      transition: "background 0.12s, transform 0.08s, box-shadow 0.08s",
      _hover: { background: "#8a6dff" },
      _active: { transform: "translateY(2px)", boxShadow: "inset 0 -1px 0 #5a3bd6" },
      _disabled: {
        cursor: "default",
        transform: "none",
        paddingBottom: 0,
        color: "var(--gangio-voice-ok, #10b981)",
        background: "var(--md-sys-color-surface-container-highest)",
        boxShadow: "none",
      },
    },
  },
});
