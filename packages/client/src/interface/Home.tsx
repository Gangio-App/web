import { For, JSX, Show, createMemo, createResource, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { PublicChannelInvite } from "stoat.js";
import type { Channel, User } from "stoat.js";
import { css } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { GangCoin } from "@revolt/app/interface/GangCoin";
import { IS_DEV, useClient } from "@revolt/client";
import { fetchShop, frameFor, shopCheckin } from "@revolt/common/lib/gangio";
import { useModals } from "@revolt/modal";
import { useNavigate } from "@revolt/routing";
import { useState } from "@revolt/state";
import { Avatar, Button, Header, UserStatus, iconSize } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import MdHome from "@material-design-icons/svg/filled/home.svg?component-solid";

import { HeaderIcon } from "./common/CommonHeader";

const OFFICIAL_SERVER_ID = "01M9AM86F4VSJHW1QYPPWW9HB9";

/** "Good morning" etc. by local time */
function useGreeting() {
  const { t } = useLingui();
  const hour = new Date().getHours();
  if (hour < 5) return t`Up late`;
  if (hour < 12) return t`Good morning`;
  if (hour < 18) return t`Good afternoon`;
  return t`Good evening`;
}

/**
 * Home: what's happening with your people right now, where you left off,
 * and quick ways to do more.
 */
export function HomePage() {
  const { t } = useLingui();
  const { openModal } = useModals();
  const navigate = useNavigate();
  const client = useClient();
  const state = useState();
  const token = () => state.auth.getSession()?.token;
  const greeting = useGreeting();

  const me = () => client().user;

  // ---- coins and daily check-in
  const [shop, { mutate }] = createResource(() => fetchShop(token()).catch(() => null));
  const [checking, setChecking] = createSignal(false);
  async function checkIn() {
    setChecking(true);
    try {
      mutate(await shopCheckin(token()));
    } catch {
      /* already checked in or offline */
    } finally {
      setChecking(false);
    }
  }

  // ---- friends
  const friends = createMemo(() =>
    client()
      .users.toList()
      .filter((u) => u.relationship === "Friend"),
  );
  const online = createMemo(() =>
    friends()
      .filter((u) => u.online)
      .sort((a, b) => a.displayName.localeCompare(b.displayName)),
  );

  // ---- voice rooms with people in them (your servers and group calls)
  const rooms = createMemo(() =>
    client()
      .channels.toList()
      .filter((c) => (c.voiceParticipants?.size ?? 0) > 0 && (c.isVoice || c.type !== "TextChannel"))
      .map((channel) => ({
        channel,
        users: [...channel.voiceParticipants.keys()]
          .map((id) => client().users.get(id))
          .filter((u): u is User => !!u),
      }))
      .filter((r) => r.users.length)
      .sort((a, b) => {
        const fa = a.users.filter((u) => u.relationship === "Friend").length;
        const fb = b.users.filter((u) => u.relationship === "Friend").length;
        return fb - fa || b.users.length - a.users.length;
      })
      .slice(0, 6),
  );

  // ---- where you left off: DMs, groups and unread server channels
  const recent = createMemo(() =>
    client()
      .channels.toList()
      .filter(
        (c) =>
          c.lastMessageId &&
          (c.type === "DirectMessage" || c.type === "Group" || (c.type === "TextChannel" && c.unread)),
      )
      .sort((a, b) => (b.lastMessageId! > a.lastMessageId! ? 1 : -1))
      .slice(0, 6),
  );

  const channelLink = (c: Channel) => (c.server ? `/server/${c.server.id}/channel/${c.id}` : `/channel/${c.id}`);
  const inOfficial = () => client().servers.get(OFFICIAL_SERVER_ID) !== undefined;

  async function openOfficial() {
    if (inOfficial()) return navigate(`/server/${OFFICIAL_SERVER_ID}`);
    const code = await fetch("/api/news/public/onboarding")
      .then((r) => r.json())
      .then((d: { invite?: string | null }) => d.invite || "gangio")
      .catch(() => "gangio");
    const invite = await client().api.get(`/invites/${code}`);
    openModal({ type: "invite", invite: PublicChannelInvite.from(client(), invite) });
  }

  async function message(user: User) {
    const dm = await user.openDM();
    navigate(`/channel/${dm.id}`);
  }

  const summary = () => {
    const n = online().length;
    const v = rooms().reduce((sum, r) => sum + r.users.length, 0);
    if (!n && !v) return t`It's quiet right now. Start something?`;
    if (!v) return n === 1 ? t`1 friend is online.` : t`${n} friends are online.`;
    return n === 1 ? t`1 friend online, ${v} hanging out in voice.` : t`${n} friends online, ${v} hanging out in voice.`;
  };

  return (
    <Base>
      <Header placement="primary">
        <HeaderIcon>
          <MdHome {...iconSize(22)} />
        </HeaderIcon>
        <Trans>Home</Trans>
      </Header>

      <div use:scrollable={{ class: scroller }}>
        <Page>
          {/* Greeting */}
          <Hero>
            <Avatar
              size={56}
              src={me()?.animatedAvatarURL}
              fallback={me()?.displayName}
              frame={frameFor(me()?.id) ?? undefined}
            />
            <div class="text">
              <h1>
                {greeting}, {me()?.displayName}
              </h1>
              <p>{summary()}</p>
            </div>
            <Show when={shop()}>
              {(p) => (
                <div class="wallet">
                  <button type="button" class="coins" onClick={() => navigate("/shop")} title={t`Gang Shop`}>
                    <GangCoin size={18} />
                    {p().balance.toLocaleString()}
                  </button>
                  <button
                    type="button"
                    class="checkin"
                    data-ready={p().can_checkin ? "" : undefined}
                    disabled={!p().can_checkin || checking()}
                    onClick={checkIn}
                  >
                    <Symbol size={18} fill>
                      {p().can_checkin ? "event_available" : "local_fire_department"}
                    </Symbol>
                    <Show when={p().can_checkin} fallback={<Trans>{p().streak} day streak</Trans>}>
                      <Trans>Daily check-in</Trans>
                    </Show>
                  </button>
                </div>
              )}
            </Show>
          </Hero>

          {/* Voice rooms */}
          <Section>
            <Title>
              <Symbol size={18} fill>
                graphic_eq
              </Symbol>
              <Trans>Hanging out now</Trans>
            </Title>
            <Show
              when={rooms().length}
              fallback={
                <Empty>
                  <Symbol size={28}>headset_mic</Symbol>
                  <div>
                    <strong>
                      <Trans>Nobody's in voice yet</Trans>
                    </strong>
                    <span>
                      <Trans>When people you know jump into a voice channel, it shows up here so you can join them.</Trans>
                    </span>
                  </div>
                </Empty>
              }
            >
              <Rooms>
                <For each={rooms()}>
                  {(room) => (
                    <button type="button" class="room" onClick={() => navigate(channelLink(room.channel))}>
                      <div class="where">
                        <Show
                          when={room.channel.server}
                          fallback={
                            <span class="icon">
                              <Symbol size={18}>call</Symbol>
                            </span>
                          }
                        >
                          {(server) => (
                            <Avatar size={28} src={server().animatedIconURL} fallback={server().name} shape="rounded-square" />
                          )}
                        </Show>
                        <div class="names">
                          <strong>{room.channel.name || room.channel.displayName}</strong>
                          <span>{room.channel.server?.name ?? t`Group call`}</span>
                        </div>
                        <span class="live">
                          <i />
                          {room.users.length}
                        </span>
                      </div>
                      <div class="people">
                        <For each={room.users.slice(0, 5)}>
                          {(user) => (
                            <Avatar size={30} src={user.animatedAvatarURL} fallback={user.displayName} />
                          )}
                        </For>
                        <Show when={room.users.length > 5}>
                          <span class="more">+{room.users.length - 5}</span>
                        </Show>
                        <span class="join">
                          <Trans>Join</Trans>
                        </span>
                      </div>
                    </button>
                  )}
                </For>
              </Rooms>
            </Show>
          </Section>

          <Columns>
            {/* Where you left off */}
            <Section>
              <Title>
                <Symbol size={18} fill>
                  history
                </Symbol>
                <Trans>Jump back in</Trans>
              </Title>
              <Show
                when={recent().length}
                fallback={
                  <Empty>
                    <Symbol size={28}>forum</Symbol>
                    <div>
                      <strong>
                        <Trans>No conversations yet</Trans>
                      </strong>
                      <span>
                        <Trans>Message a friend or join a server to get things going.</Trans>
                      </span>
                    </div>
                  </Empty>
                }
              >
                <List>
                  <For each={recent()}>
                    {(c) => (
                      <button type="button" class="row" onClick={() => navigate(channelLink(c))}>
                        <Show
                          when={c.type === "DirectMessage" && c.recipient}
                          fallback={
                            <Avatar
                              size={36}
                              src={c.server?.animatedIconURL ?? c.animatedIconURL}
                              fallback={c.server?.name ?? c.name}
                              shape="rounded-square"
                            />
                          }
                        >
                          {(user) => (
                            <Avatar
                              size={36}
                              src={user().animatedAvatarURL}
                              fallback={user().displayName}
                              holepunch="bottom-right"
                              overlay={<UserStatus.Graphic status={user().presence} userId={user().id} />}
                            />
                          )}
                        </Show>
                        <div class="names">
                          <strong>
                            {c.type === "DirectMessage"
                              ? c.recipient?.displayName
                              : c.type === "TextChannel"
                                ? `#${c.name}`
                                : c.name}
                          </strong>
                          <span>
                            {c.type === "DirectMessage"
                              ? t`Direct message`
                              : c.type === "Group"
                                ? t`Group`
                                : c.server?.name}
                          </span>
                        </div>
                        <Show
                          when={c.mentions?.size}
                          fallback={
                            <Show when={c.unread}>
                              <span class="dot" />
                            </Show>
                          }
                        >
                          <span class="count">{c.mentions!.size}</span>
                        </Show>
                      </button>
                    )}
                  </For>
                </List>
              </Show>
            </Section>

            {/* Friends online */}
            <Section>
              <Title>
                <Symbol size={18} fill>
                  group
                </Symbol>
                <Trans>Friends online</Trans>
                <button type="button" class="all" onClick={() => navigate("/friends")}>
                  <Trans>All friends</Trans>
                </button>
              </Title>
              <Show
                when={online().length}
                fallback={
                  <Empty>
                    <Symbol size={28}>person_add</Symbol>
                    <div>
                      <strong>
                        <Show when={friends().length} fallback={<Trans>Add your first friend</Trans>}>
                          <Trans>Everyone's offline</Trans>
                        </Show>
                      </strong>
                      <span>
                        <Trans>Invite friends with your link and earn Genesis badges.</Trans>
                      </span>
                    </div>
                  </Empty>
                }
              >
                <List>
                  <For each={online().slice(0, 8)}>
                    {(user) => (
                      <button type="button" class="row" onClick={() => message(user)}>
                        <Avatar
                          size={36}
                          src={user.animatedAvatarURL}
                          fallback={user.displayName}
                          holepunch="bottom-right"
                          overlay={<UserStatus.Graphic status={user.presence} userId={user.id} />}
                        />
                        <div class="names">
                          <strong>{user.displayName}</strong>
                          <span>{user.status?.text || user.username}</span>
                        </div>
                        <span class="hover">
                          <Symbol size={18}>chat_bubble</Symbol>
                        </span>
                      </button>
                    )}
                  </For>
                </List>
              </Show>
            </Section>
          </Columns>

          {/* Quick actions */}
          <Section>
            <Title>
              <Symbol size={18} fill>
                bolt
              </Symbol>
              <Trans>Quick actions</Trans>
            </Title>
            <Actions>
              <Action
                icon="add_circle"
                label={<Trans>Create a server</Trans>}
                onClick={() => openModal({ type: "create_group_or_server", client: client()! })}
              />
              <Action
                icon="person_add"
                label={<Trans>Invite friends</Trans>}
                hint={<Trans>Earn badges</Trans>}
                onClick={() => openModal({ type: "settings", config: "user", context: { page: "referrals" } })}
              />
              <Action icon="storefront" label={<Trans>Gang Shop</Trans>} onClick={() => navigate("/shop")} />
              <Action
                icon="groups_3"
                label={<Trans>Official server</Trans>}
                hint={inOfficial() ? undefined : <Trans>Join</Trans>}
                onClick={() => void openOfficial()}
              />
              <Action icon="auto_awesome" label={<Trans>Typing Vibe</Trans>} onClick={() => openModal({ type: "settings", config: "user", context: { page: "profile" } })} />
              <Show when={!window.native}>
                <Action icon="download" label={<Trans>Desktop app</Trans>} onClick={() => navigate("/download")} />
              </Show>
              <Action
                icon="rate_review"
                label={<Trans>Feedback</Trans>}
                onClick={() => openModal({ type: "settings", config: "user", context: { page: "feedback" } })}
              />
              <Action
                icon="favorite"
                label={<Trans>Support Gangio</Trans>}
                onClick={() => window.open("https://buymeacoffee.com/korybantes")}
              />
            </Actions>
          </Section>

          <Show when={IS_DEV}>
            <Button onPress={() => navigate("/dev")}>
              <Trans>Open Development Page</Trans>
            </Button>
          </Show>
        </Page>
      </div>
    </Base>
  );
}

function Action(props: { icon: string; label: JSX.Element; hint?: JSX.Element; onClick: () => void }) {
  return (
    <button type="button" class="action" onClick={() => props.onClick()}>
      <span class="icon">
        <Symbol size={22} fill>
          {props.icon}
        </Symbol>
      </span>
      <span class="label">{props.label}</span>
      <Show when={props.hint}>
        <span class="hint">{props.hint}</span>
      </Show>
    </button>
  );
}

const Base = styled("div", {
  base: {
    width: "100%",
    minHeight: 0,
    display: "flex",
    flexDirection: "column",
    color: "var(--md-sys-color-on-surface)",
  },
});

const scroller = css({ flexGrow: 1, minHeight: 0 });

const Page = styled("div", {
  base: {
    boxSizing: "border-box",
    width: "100%",
    maxWidth: "1040px",
    margin: "0 auto",
    padding: "28px 28px 48px",
    display: "flex",
    flexDirection: "column",
    gap: "28px",
    animation: "gangioFadeUp 0.3s ease-out both",
    "@media (max-width: 768px)": { padding: "16px 14px 32px", gap: "22px" },
  },
});

const Hero = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "16px",
    flexWrap: "wrap",
    "& .text": { flex: 1, minWidth: "220px" },
    "& h1": { margin: 0, fontSize: "26px", fontWeight: 800, letterSpacing: "-0.02em", lineHeight: 1.2 },
    "& p": { margin: "4px 0 0", fontSize: "14.5px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .wallet": { display: "flex", gap: "8px" },
    "& .wallet button": {
      all: "unset",
      cursor: "pointer",
      display: "inline-flex",
      alignItems: "center",
      gap: "8px",
      height: "40px",
      padding: "0 14px",
      borderRadius: "12px",
      fontSize: "14px",
      fontWeight: 700,
      background: "var(--md-sys-color-surface-container-high)",
      transition: "background 0.15s",
      _hover: { background: "var(--md-sys-color-surface-container-highest)" },
    },
    "& .checkin": { color: "var(--md-sys-color-on-surface-variant)" },
    "& .checkin:disabled": { cursor: "default", _hover: { background: "var(--md-sys-color-surface-container-high)" } },
    "& .checkin[data-ready]": {
      color: "var(--md-sys-color-on-primary)",
      background: "var(--md-sys-color-primary)",
      _hover: { background: "var(--md-sys-color-primary)", filter: "brightness(1.08)" },
    },
  },
});

const Section = styled("section", {
  base: { display: "flex", flexDirection: "column", gap: "10px", minWidth: 0 },
});

const Title = styled("h2", {
  base: {
    margin: 0,
    display: "flex",
    alignItems: "center",
    gap: "8px",
    fontSize: "13px",
    fontWeight: 800,
    letterSpacing: "0.05em",
    textTransform: "uppercase",
    color: "var(--md-sys-color-on-surface-variant)",
    "& > :first-child": { color: "var(--md-sys-color-primary)" },
    "& .all": {
      all: "unset",
      cursor: "pointer",
      marginLeft: "auto",
      fontSize: "12.5px",
      fontWeight: 700,
      textTransform: "none",
      letterSpacing: 0,
      color: "var(--md-sys-color-primary)",
      _hover: { textDecoration: "underline" },
    },
  },
});

const Empty = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "14px",
    padding: "16px 18px",
    borderRadius: "16px",
    color: "var(--md-sys-color-on-surface-variant)",
    background: "var(--md-sys-color-surface-container-low)",
    border: "1px dashed color-mix(in srgb, var(--md-sys-color-outline) 35%, transparent)",
    "& div": { display: "flex", flexDirection: "column", gap: "2px" },
    "& strong": { color: "var(--md-sys-color-on-surface)", fontSize: "14px" },
    "& span": { fontSize: "13px" },
  },
});

const Rooms = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))",
    gap: "10px",
    "& .room": {
      all: "unset",
      cursor: "pointer",
      boxSizing: "border-box",
      display: "flex",
      flexDirection: "column",
      gap: "12px",
      padding: "14px",
      borderRadius: "16px",
      background: "var(--md-sys-color-surface-container)",
      border: "1px solid color-mix(in srgb, var(--md-sys-color-outline) 18%, transparent)",
      transition: "background 0.15s, transform 0.15s",
      _hover: { background: "var(--md-sys-color-surface-container-high)", transform: "translateY(-1px)" },
    },
    "& .where": { display: "flex", alignItems: "center", gap: "10px", minWidth: 0 },
    "& .icon": {
      width: "28px",
      height: "28px",
      display: "grid",
      placeItems: "center",
      borderRadius: "9px",
      color: "var(--md-sys-color-primary)",
      background: "var(--md-sys-color-surface-container-highest)",
    },
    "& .names": { flex: 1, minWidth: 0, display: "flex", flexDirection: "column" },
    "& .names strong, & .names span": { whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" },
    "& .names strong": { fontSize: "14px" },
    "& .names span": { fontSize: "12px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .live": {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      fontSize: "12px",
      fontWeight: 800,
      color: "#10b981",
    },
    "& .live i": {
      width: "7px",
      height: "7px",
      borderRadius: "50%",
      background: "#10b981",
      animation: "vibePulse 1.6s ease-in-out infinite",
    },
    "& .people": { display: "flex", alignItems: "center" },
    "& .people > :not(:first-child)": { marginLeft: "-8px" },
    "& .people > *": { borderRadius: "50%", boxShadow: "0 0 0 2.5px var(--md-sys-color-surface-container)" },
    "& .more": {
      height: "30px",
      minWidth: "30px",
      display: "grid",
      placeItems: "center",
      fontSize: "11.5px",
      fontWeight: 800,
      background: "var(--md-sys-color-surface-container-highest)",
    },
    "& .join": {
      marginLeft: "auto !important",
      boxShadow: "none !important",
      padding: "6px 14px",
      borderRadius: "10px !important",
      fontSize: "13px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-primary)",
      background: "var(--md-sys-color-primary)",
    },
  },
});

const Columns = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
    gap: "24px",
    "@media (max-width: 900px)": { gridTemplateColumns: "1fr" },
  },
});

const List = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    padding: "6px",
    borderRadius: "16px",
    background: "var(--md-sys-color-surface-container-low)",
    "& .row": {
      all: "unset",
      cursor: "pointer",
      boxSizing: "border-box",
      display: "flex",
      alignItems: "center",
      gap: "12px",
      padding: "8px 10px",
      borderRadius: "12px",
      transition: "background 0.12s",
      _hover: { background: "var(--md-sys-color-surface-container-high)" },
    },
    "& .names": { flex: 1, minWidth: 0, display: "flex", flexDirection: "column" },
    "& .names strong, & .names span": { whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" },
    "& .names strong": { fontSize: "14px", fontWeight: 600 },
    "& .names span": { fontSize: "12.5px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .dot": { width: "8px", height: "8px", borderRadius: "50%", background: "var(--md-sys-color-on-surface)" },
    "& .count": {
      minWidth: "18px",
      height: "18px",
      padding: "0 5px",
      boxSizing: "border-box",
      display: "grid",
      placeItems: "center",
      borderRadius: "999px",
      fontSize: "11px",
      fontWeight: 800,
      color: "#fff",
      background: "var(--md-sys-color-error)",
    },
    "& .hover": { opacity: 0, color: "var(--md-sys-color-on-surface-variant)", transition: "opacity 0.12s" },
    "& .row:hover .hover": { opacity: 1 },
  },
});

const Actions = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))",
    gap: "8px",
    "& .action": {
      all: "unset",
      cursor: "pointer",
      boxSizing: "border-box",
      position: "relative",
      display: "flex",
      flexDirection: "column",
      gap: "10px",
      padding: "14px",
      borderRadius: "14px",
      background: "var(--md-sys-color-surface-container)",
      transition: "background 0.15s",
      _hover: { background: "var(--md-sys-color-surface-container-high)" },
    },
    "& .icon": {
      width: "38px",
      height: "38px",
      display: "grid",
      placeItems: "center",
      borderRadius: "11px",
      color: "var(--md-sys-color-primary)",
      background: "color-mix(in srgb, var(--md-sys-color-primary) 14%, transparent)",
    },
    "& .label": { fontSize: "13.5px", fontWeight: 700 },
    "& .hint": {
      position: "absolute",
      top: "12px",
      right: "12px",
      padding: "2px 7px",
      borderRadius: "999px",
      fontSize: "10.5px",
      fontWeight: 800,
      color: "var(--md-sys-color-primary)",
      background: "color-mix(in srgb, var(--md-sys-color-primary) 14%, transparent)",
    },
  },
});
