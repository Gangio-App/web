import { For, Show, createMemo, createSignal, onCleanup, onMount } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import type { Channel, User } from "stoat.js";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { activityFor, frameFor, watchActivity } from "@revolt/common/lib/gangio";
import { useModals } from "@revolt/modal";
import { useNavigate } from "@revolt/routing";
import { useVoice } from "@revolt/rtc";
import { Avatar, UserStatus } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

interface Live {
  game?: { name: string; icon?: string | null };
  music?: { title: string; artist: string; art?: string | null; url?: string | null };
  anime?: { title: string; episode?: string; poster?: string; url?: string };
}

/** Steam / Spotify / anime for one person; failures just mean "nothing" */
async function loadLive(userId: string): Promise<Live> {
  const get = (url: string) =>
    fetch(url)
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
  const [steam, spotify, anime] = await Promise.all([
    get(`/api/steam/nowplaying/${userId}`),
    get(`/api/spotify/nowplaying/${userId}`),
    get(`/api/anime/watching/${userId}`),
  ]);
  return {
    game: steam?.isPlaying ? { name: steam.game, icon: steam.iconUrl ?? steam.logoUrl } : undefined,
    music: spotify?.isPlaying
      ? { title: spotify.title, artist: spotify.artist, art: spotify.albumArt, url: spotify.url }
      : undefined,
    anime: anime?.isWatching ? anime : undefined,
  };
}

/**
 * "Active now": what your friends are doing right now —
 * voice calls and streams, games, music, anime and shared apps.
 */
export function ActivityFeed() {
  const client = useClient();
  const { t } = useLingui();

  const friends = createMemo(() =>
    client()
      .users.toList()
      .filter((u) => u.relationship === "Friend" && u.online),
  );

  // live data, refreshed every 30s
  const [live, setLive] = createSignal<Record<string, Live>>({});
  let alive = true;
  async function refresh() {
    const list = friends().slice(0, 60);
    const results = await Promise.all(list.map(async (u) => [u.id, await loadLive(u.id)] as const));
    if (alive) setLive(Object.fromEntries(results));
  }
  onMount(() => {
    refresh();
    const timer = setInterval(refresh, 30_000);
    onCleanup(() => clearInterval(timer));
  });
  onCleanup(() => (alive = false));

  // shared screen activity ("Watching YouTube")
  const stops: (() => void)[] = [];
  onMount(() => {
    for (const u of friends().slice(0, 60)) stops.push(watchActivity(u.id));
  });
  onCleanup(() => stops.forEach((s) => s()));

  /** voice channel each friend is in */
  const voiceOf = (id: string): Channel | undefined =>
    client().channels.find((c) => !!c.voiceParticipants?.has(id));

  const cards = createMemo(() => {
    const data = live();
    const out: { user: User; live: Live; voice?: Channel; streaming: boolean; score: number }[] = [];
    for (const user of friends()) {
      const l = data[user.id] ?? {};
      const voice = voiceOf(user.id);
      const streaming = !!voice?.voiceParticipants.get(user.id)?.isScreensharing();
      const shared = activityFor(user.id);
      const score = (streaming ? 8 : 0) + (voice ? 4 : 0) + (l.game ? 3 : 0) + (l.anime ? 2 : 0) + (l.music ? 1 : 0) + (shared ? 1 : 0);
      if (score) out.push({ user, live: l, voice, streaming, score });
    }
    return out.sort((a, b) => b.score - a.score);
  });

  const voiceGroups = createMemo(() => {
    const map = new Map<string, { channel: Channel; users: User[] }>();
    for (const c of cards()) {
      if (!c.voice) continue;
      const g = map.get(c.voice.id) ?? { channel: c.voice, users: [] };
      g.users.push(c.user);
      map.set(c.voice.id, g);
    }
    return [...map.values()];
  });

  return (
    <Feed>
      <Show
        when={cards().length}
        fallback={
          <Empty>
            <Symbol size={40}>bedtime</Symbol>
            <strong>
              <Trans>It's quiet for now…</Trans>
            </strong>
            <span>
              <Trans>When friends play a game, listen to music, stream or hang out in voice, you'll see it here.</Trans>
            </span>
          </Empty>
        }
      >
        <Show when={voiceGroups().length}>
          <Title>
            <Trans>Hanging out in voice</Trans>
          </Title>
          <Grid>
            <For each={voiceGroups()}>{(g) => <VoiceCard channel={g.channel} users={g.users} />}</For>
          </Grid>
        </Show>

        <Title>
          <Trans>Active now</Trans>
        </Title>
        <Grid>
          <For each={cards()}>
            {(c, i) => (
              <FriendCard
                user={c.user}
                live={c.live}
                voice={c.voice}
                streaming={c.streaming}
                index={i()}
                sharedText={activityFor(c.user.id)?.text}
                t={t}
              />
            )}
          </For>
        </Grid>
      </Show>
    </Feed>
  );
}

function VoiceCard(props: { channel: Channel; users: User[] }) {
  const navigate = useNavigate();
  const voice = useVoice();
  return (
    <Card data-voice="">
      <Row>
        <Icon data-kind="voice">
          <Symbol size={20}>headset_mic</Symbol>
        </Icon>
        <Info>
          <strong>{props.channel.name}</strong>
          <span>{props.channel.server?.name ?? ""}</span>
        </Info>
      </Row>
      <Faces>
        <For each={props.users.slice(0, 6)}>
          {(u) => <Avatar src={u.animatedAvatarURL} size={28} frame={frameFor(u.id) ?? undefined} />}
        </For>
      </Faces>
      <JoinButton
        onClick={() => {
          voice.connect(props.channel);
          navigate(props.channel.path);
        }}
      >
        <Symbol size={16}>call</Symbol>
        <Trans>Join</Trans>
      </JoinButton>
    </Card>
  );
}

function FriendCard(props: {
  user: User;
  live: Live;
  voice?: Channel;
  streaming: boolean;
  index: number;
  sharedText?: string;
  t: ReturnType<typeof useLingui>["t"];
}) {
  const { openModal } = useModals();
  const navigate = useNavigate();
  const t = props.t;

  const openProfile = () => openModal({ type: "user_profile", user: props.user });

  return (
    <Card style={{ "animation-delay": `${Math.min(props.index, 12) * 40}ms` }}>
      <Row data-clickable="" onClick={openProfile}>
        <Avatar
          src={props.user.animatedAvatarURL}
          size={40}
          frame={frameFor(props.user.id) ?? undefined}
          holepunch="bottom-right"
          overlay={<UserStatus.Graphic status={props.user.presence} />}
        />
        <Info>
          <strong>{props.user.displayName}</strong>
          <span>
            {props.user.username}#{props.user.discriminator}
          </span>
        </Info>
      </Row>

      <Show when={props.streaming && props.voice}>
        <Line data-kind="live" data-clickable="" onClick={() => navigate(props.voice!.path)}>
          <Icon data-kind="live">
            <Symbol size={18}>screen_share</Symbol>
          </Icon>
          <Info>
            <strong>{props.sharedText ?? t`Streaming`}</strong>
            <span>{props.voice!.name}</span>
          </Info>
          <i class="badge">LIVE</i>
        </Line>
      </Show>

      <Show when={!props.streaming && props.sharedText}>
        <Line>
          <Icon data-kind="live">
            <Symbol size={18}>smart_display</Symbol>
          </Icon>
          <Info>
            <strong>{props.sharedText}</strong>
          </Info>
        </Line>
      </Show>

      <Show when={props.live.game}>
        {(game) => (
          <Line>
            <Show when={game().icon} fallback={<Icon data-kind="game"><Symbol size={18}>sports_esports</Symbol></Icon>}>
              <img class="art" src={game().icon!} alt="" />
            </Show>
            <Info>
              <span>
                <Trans>Playing</Trans>
              </span>
              <strong>{game().name}</strong>
            </Info>
          </Line>
        )}
      </Show>

      <Show when={props.live.music}>
        {(music) => (
          <Line
            data-clickable={music().url ? "" : undefined}
            onClick={() => music().url && window.open(music().url!, "_blank", "noopener")}
          >
            <Show when={music().art} fallback={<Icon data-kind="music"><Symbol size={18}>music_note</Symbol></Icon>}>
              <img class="art" src={music().art!} alt="" />
            </Show>
            <Info>
              <strong>{music().title}</strong>
              <span>{music().artist}</span>
            </Info>
            <Icon data-kind="music" class="tiny">
              <Symbol size={14}>graphic_eq</Symbol>
            </Icon>
          </Line>
        )}
      </Show>

      <Show when={props.live.anime}>
        {(anime) => (
          <Line>
            <Show when={anime().poster} fallback={<Icon data-kind="anime"><Symbol size={18}>live_tv</Symbol></Icon>}>
              <img class="art" src={anime().poster!} alt="" />
            </Show>
            <Info>
              <span>
                <Trans>Watching</Trans>
              </span>
              <strong>
                {anime().title}
                <Show when={anime().episode}> · {anime().episode}</Show>
              </strong>
            </Info>
          </Line>
        )}
      </Show>

      <Show when={props.voice && !props.streaming}>
        <Line data-clickable="" onClick={() => navigate(props.voice!.path)}>
          <Icon data-kind="voice">
            <Symbol size={18}>headset_mic</Symbol>
          </Icon>
          <Info>
            <span>
              <Trans>In voice</Trans>
            </span>
            <strong>{props.voice!.name}</strong>
          </Info>
        </Line>
      </Show>
    </Card>
  );
}

const Feed = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    paddingBlock: "12px 32px",
  },
});

const Title = styled("h3", {
  base: {
    marginTop: "8px",
    fontSize: "13px",
    fontWeight: 800,
    letterSpacing: "0.04em",
    textTransform: "uppercase",
    color: "var(--md-sys-color-on-surface-variant)",
  },
});

const Grid = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))",
    gap: "12px",
  },
});

const Card = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    padding: "14px",
    borderRadius: "18px",
    background: "var(--md-sys-color-surface-container-low)",
    border: "1px solid var(--md-sys-color-outline-variant)",
    animation: "gangioFadeUp 0.35s ease-out both",
    transition: "transform 0.15s, border-color 0.15s",
    _hover: { transform: "translateY(-2px)", borderColor: "var(--md-sys-color-outline)" },
    "&[data-voice]": { background: "linear-gradient(135deg, rgba(16,185,129,0.10), transparent 70%), var(--md-sys-color-surface-container-low)" },
  },
});

const Row = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    minWidth: 0,
    "&[data-clickable]": { cursor: "pointer" },
  },
});

const Line = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    minWidth: 0,
    padding: "8px",
    borderRadius: "12px",
    background: "var(--md-sys-color-surface-container)",
    "& .art": { width: "36px", height: "36px", borderRadius: "8px", objectFit: "cover", flexShrink: 0 },
    "& .badge": {
      fontStyle: "normal",
      fontSize: "10px",
      fontWeight: 900,
      padding: "2px 6px",
      borderRadius: "6px",
      color: "#fff",
      background: "#ef4444",
    },
    "&[data-clickable]": {
      cursor: "pointer",
      _hover: { background: "var(--md-sys-color-surface-container-high)" },
    },
  },
});

const Icon = styled("span", {
  base: {
    display: "grid",
    placeItems: "center",
    width: "36px",
    height: "36px",
    borderRadius: "10px",
    flexShrink: 0,
    "&.tiny": { width: "22px", height: "22px", background: "none !important" },
    "&[data-kind=voice]": { color: "#34d399", background: "rgba(16,185,129,0.14)" },
    "&[data-kind=live]": { color: "#f87171", background: "rgba(239,68,68,0.14)" },
    "&[data-kind=game]": { color: "#60a5fa", background: "rgba(59,130,246,0.14)" },
    "&[data-kind=music]": { color: "#1db954", background: "rgba(29,185,84,0.14)" },
    "&[data-kind=anime]": { color: "#c084fc", background: "rgba(168,85,247,0.14)" },
  },
});

const Info = styled("div", {
  base: {
    flex: 1,
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    gap: "1px",
    "& strong, & span": { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
    "& strong": { fontSize: "13px", fontWeight: 700, color: "var(--md-sys-color-on-surface)" },
    "& span": { fontSize: "12px", color: "var(--md-sys-color-on-surface-variant)" },
  },
});

const Faces = styled("div", {
  base: {
    display: "flex",
    gap: "4px",
    flexWrap: "wrap",
  },
});

const JoinButton = styled("button", {
  base: {
    alignSelf: "flex-start",
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    height: "32px",
    padding: "0 14px",
    border: "none",
    borderRadius: "10px",
    cursor: "pointer",
    font: "inherit",
    fontSize: "13px",
    fontWeight: 800,
    color: "#fff",
    background: "linear-gradient(135deg, #10b981, #059669)",
    _hover: { filter: "brightness(1.08)" },
  },
});

const Empty = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    textAlign: "center",
    gap: "8px",
    padding: "64px 24px",
    color: "var(--md-sys-color-on-surface-variant)",
    "& strong": { fontSize: "16px", color: "var(--md-sys-color-on-surface)" },
    "& span": { maxWidth: "360px", fontSize: "13px" },
  },
});
