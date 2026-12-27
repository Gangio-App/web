import { AccountNotice } from "@revolt/ui/components/floating/AccountNotice";
import { gameIconFor } from "@revolt/common/lib/gameIcons";
import { played } from "@revolt/ui/components/features/profiles/ProfileActivity";
import { createEffect, createSignal, onMount, onCleanup, For, Show, Switch, Match } from "solid-js";
import { useProfileDetails, paintGradient } from "@revolt/common/lib/ProfileDetails";
import { useLingui } from "@lingui-solid/solid/macro";
import { useQuery } from "@tanstack/solid-query";
import { styled } from "styled-system/jsx";
import { css } from "styled-system/css";
import { ServerMember, User, Server, UserPermission } from "stoat.js";

import { UserContextMenu } from "@revolt/app";
import { useNavigate } from "@revolt/routing";

import { BioMarkdown } from "@revolt/ui/components/features/profiles/BioMarkdown";
import { Dialog, DialogProps, Profile, Avatar, OverflowingText, NameGlow, UserStatus } from "@revolt/ui";
import { ProfileEffectOverlay } from "@revolt/app/interface/ProfileEffect";
import { ServerTag } from "@revolt/app/interface/ServerTag";
import { useClient } from "@revolt/client";
import { useState } from "@revolt/state";

import { useModals } from "..";
import { Modals } from "../types";
import { BotTag } from "@revolt/app/interface/BotTag";
import { ShopItemPreview } from "@revolt/app/interface/ShopItemPreview";
import { type ShopItem, activityFor, fetchShop, fetchWishlist, frameFor, privateProfileFor, liveFetch, watchActivity } from "@revolt/common/lib/gangio";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

// --- Activity types ---
type SteamActivity = {
  isPlaying: boolean;
  game?: string;
  appid?: string;
  iconUrl?: string | null;
  recent?: {
    appid: string;
    name: string;
    iconUrl?: string;
    last_played?: number;
  }[];
};

type SpotifyActivity = {
  isPlaying: boolean;
  title?: string;
  artist?: string;
  albumArt?: string;
  url?: string;
  duration_ms?: number;
  progress_ms?: number;
  isRecent?: boolean;
  playedAt?: string;
};

type AnimeActivity = {
  isWatching: boolean;
  title?: string;
  episode?: string;
  poster?: string;
  url?: string;
  progress?: number;
  duration?: number;
  isRecent?: boolean;
  updatedAt?: string;
};

type ActivityItem = {
  type: "steam" | "game" | "spotify" | "anime";
  label: string;
  sublabel: string;
  icon: string;
  color: string;
  url?: string;
  timestamp: Date;
  isRecent?: boolean;
};

function timeAgo(date: Date): string {
  const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (seconds < 60) return "Just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

type TabType = "activity" | "friends" | "servers";

export function UserProfileModal(
  props: DialogProps & Modals & { type: "user_profile" },
) {
  const { openModal } = useModals();
  const { t } = useLingui();
  const client = useClient();
  const state = useState();
  const token = () => state.auth.getSession()?.token;
  const limited = () => privateProfileFor(props.user);
  const details = useProfileDetails(() => props.user);
  const [chosenTab, setActiveTab] = createSignal<TabType>("activity");
  const activeTab = () => limited() && chosenTab() === "activity" ? "friends" : chosenTab();
  // a game the desktop app detected (Roblox, Fortnite...): not on Steam, so it
  // comes from the shared activity instead of the query below
  // eslint-disable-next-line solid/reactivity
  createEffect(() => { if (!limited()) onCleanup(watchActivity(props.user.id)); });
  const [tick, setTick] = createSignal(Date.now());
  const ticker = setInterval(() => setTick(Date.now()), 30000);
  onCleanup(() => clearInterval(ticker));
  const wishlistQuery = useQuery(() => ({
    queryKey: ["wishlist", props.user.id],
    queryFn: () => fetchWishlist(token(), props.user.id).catch(() => null),
    staleTime: 0,
    enabled: !limited() && !props.user.bot,
  }));

  async function openWishlistItem(e: MouseEvent, item: ShopItem) {
    e.stopPropagation();
    try {
      const profile = await fetchShop(token());
      openModal({
        type: "shop_item",
        recipient: props.user.id === client().user?.id ? undefined : props.user,
        item,
        profile,
        onBought: () => void wishlistQuery.refetch(),
        onGifted: () => void wishlistQuery.refetch(),
      });
    } catch {
      openModal({ type: "wishlist", user: props.user });
    }
  }
  const activityItems = (): ActivityItem[] => {
    const items: ActivityItem[] = activityQuery.data ?? [];
    const a = activityFor(props.user.id, client().user?.id);
    if (a?.kind !== "playing" || items.some((i) => i.type === "steam" && !i.isRecent)) return items;
    return [
      {
        type: "game",
        label: a.text,
        sublabel: a.since ? played(new Date(a.since).toISOString(), tick()) : t`Playing now`,
        icon: gameIconFor(a.text) ?? "",
        color: "var(--gangio-voice-ok, #10b981)",
        timestamp: new Date(a.since ?? Date.now()),
      },
      ...items,
    ];
  };
  const activityQuery = useQuery(() => ({
    queryKey: ["activity", props.user.id],
    enabled: !limited(),
    queryFn: async () => {
      try {
        const [steamRes, spotifyRes, animeRes] = await Promise.allSettled([
          liveFetch(`/api/steam/nowplaying/${props.user.id}`),
          liveFetch(`/api/spotify/nowplaying/${props.user.id}`),
          liveFetch(`/api/anime/watching/${props.user.id}`),
        ]);

        const items: ActivityItem[] = [];
        const now = new Date();

        // Steam
        if (steamRes.status === "fulfilled" && steamRes.value.ok) {
          const data: SteamActivity = await steamRes.value.json();
          // Current game
          if (data.isPlaying && data.game) {
            const iconUrl = data.iconUrl || (data.appid
              ? `https://cdn.cloudflare.steamstatic.com/steam/apps/${data.appid}/capsule_sm_120.jpg`
              : "/assets/socials/steam.svg");
            items.push({
              type: "steam",
              label: data.game,
              sublabel: "Playing now",
              icon: iconUrl,
              color: "var(--md-sys-color-primary)",
              url: data.appid ? `https://store.steampowered.com/app/${data.appid}` : undefined,
              timestamp: now,
            });
          }

          // History (last 5)
          if (data.recent && data.recent.length > 0) {
            data.recent.slice(0, 5).forEach(game => {
              // Don't show if it's the currently playing one
              if (data.isPlaying && String(data.appid) == String(game.appid)) return;

              items.push({
                type: "steam",
                label: game.name,
                sublabel: "Recently played",
                icon: game.iconUrl || (game.appid ? `https://cdn.cloudflare.steamstatic.com/steam/apps/${game.appid}/capsule_sm_120.jpg` : "/assets/socials/steam.svg"),
                color: "var(--md-sys-color-primary)",
                url: game.appid ? `https://store.steampowered.com/app/${game.appid}` : undefined,
                timestamp: game.last_played ? new Date(game.last_played * 1000) : new Date(Date.now() - 1000 * 60 * 60 * 24),
                isRecent: true
              });
            });
          }
        }

        // Spotify
        if (spotifyRes.status === "fulfilled" && spotifyRes.value.ok) {
          const data = await spotifyRes.value.json();
          if (data.isPlaying && data.title) {
            items.push({
              type: "spotify",
              label: data.title,
              sublabel: `by ${data.artist || "Unknown"}`,
              icon: data.albumArt || "/assets/socials/spotify.svg",
              color: "var(--md-sys-color-primary)",
              url: data.url,
              timestamp: now,
            });
          }

          // History (Spotify: only last one)
          if (data.recent && data.recent.length > 0) {
            const track = data.recent[0];
            // Don't show if it's the currently playing one
            if (!(data.isPlaying && data.title === track.title)) {
              items.push({
                type: "spotify",
                label: track.title,
                sublabel: `Last played by ${track.artist || "Unknown"}`,
                icon: track.albumArt || "/assets/socials/spotify.svg",
                color: "var(--md-sys-color-primary)",
                url: track.url,
                timestamp: track.playedAt ? new Date(track.playedAt) : now,
                isRecent: true
              });
            }
          }
        }

        // Anime
        if (animeRes.status === "fulfilled" && animeRes.value.ok) {
          const data = await animeRes.value.json();
          if (data.isWatching && data.title) {
            items.push({
              type: "anime",
              label: data.title,
              sublabel: `Watching Ep ${data.episode || "?"}`,
              icon: data.poster || "/assets/socials/anime.svg",
              color: "var(--md-sys-color-primary)",
              url: data.url,
              timestamp: now,
            });
          }

          // History
          if (data.recent && data.recent.length > 0) {
            data.recent.forEach((anime: any) => {
              // Don't show if it's the currently watching one
              if (data.isWatching && data.title === anime.title) return;

              items.push({
                type: "anime",
                label: anime.title,
                sublabel: `Last watched Ep ${anime.episode || "?"}`,
                icon: anime.poster || "/assets/socials/anime.svg",
                color: "var(--md-sys-color-primary)",
                url: anime.url,
                timestamp: anime.updatedAt ? new Date(anime.updatedAt) : now,
                isRecent: true
              });
            });
          }
        }
        
        // Sort: Active items first, then history by timestamp (newest first)
        return items.sort((a, b) => {
           if (!!a.isRecent !== !!b.isRecent) return a.isRecent ? 1 : -1;
           const timeA = a.timestamp?.getTime() || 0;
           const timeB = b.timestamp?.getTime() || 0;
           return timeB - timeA;
        });
      } catch (e) {
        console.error("Activity fetch error:", e);
        return [];
      }
    },
    refetchInterval: 10000, // 10s is enough for history
    placeholderData: (prev: ActivityItem[] | undefined) => prev,
  }));

  const profileQuery = useQuery(() => ({
    queryKey: ["profile", props.user.id],
    enabled: !limited(),
    queryFn: () => props.user.fetchProfile(),
  }));

  const mutualQuery = useQuery(() => ({
    queryKey: ["mutual", props.user.id],
    queryFn: async () => {
      if (props.user.self || props.user.bot) {
        return { users: [], groups: [] };
      }
      const clnt = client();
      if (!clnt || !clnt.users) return { users: [], groups: [] };
      const { users, servers } = await props.user.fetchMutual();
      return {
        users: (users as string[])
          .map((userId: string) => clnt.users.get(userId)!)
          .filter((user) => !!user),
        groups: [
          ...(servers as string[])
            .map((serverId: string) => clnt.servers.get(serverId)!)
            .filter((server) => !!server),
          ...clnt.channels.filter(
            (channel) =>
              channel.type === "Group" &&
              channel.recipientIds.has(props.user.id),
          ),
        ],
      };
    },
  }));

  const navigate = useNavigate();
  const [busy, setBusy] = createSignal(false);
  const canMessage = () =>
    !props.user.bot && !props.user.self && (props.user.permission & UserPermission.SendMessage) !== 0;

  async function act(fn: () => Promise<unknown>) {
    setBusy(true);
    try {
      await fn();
    } catch (error) {
      openModal({ type: "error2", error });
    } finally {
      setBusy(false);
    }
  }

  function openDm() {
    props.user
      .openDM()
      .then((channel) => {
        props.onClose();
        navigate(channel.path ?? `/channel/${channel.id}`);
      })
      .catch(() =>
        openModal({
          type: "error2",
          error: new Error(t`Couldn't open a DM. They may only accept messages from friends.`),
        }),
      );
  }

  function openGift() {
    props.user
      .openDM()
      .then((channel) => openModal({ type: "send_gift", user: props.user, channel }))
      .catch(() => void 0);
  }

  const friendCount = () => mutualQuery.data?.users.length ?? 0;
  const serverCount = () => mutualQuery.data?.groups.length ?? 0;

  return (
    <Dialog
      show={props.show}
      onClose={props.onClose}
      padding={0}
      wide
    >
      <Stage data-fx-stage="">
      {/* outside the card, which clips: entrances reach a little past its edges */}
      <Show when={!limited()}><Entrance>
        <ProfileEffectOverlay userId={props.user.id} />
      </Entrance></Show>
      <ModalContainer>
        <Show when={privateProfileFor(props.user)}>
          <PrivateStrip>
            <Symbol size={16} fill>
              lock
            </Symbol>
            {t`Private Profile`}
          </PrivateStrip>
        </Show>

        <CloseButton
          aria-label={t`Close`}
          style={{ top: privateProfileFor(props.user) ? "4px" : "14px" }}
          onClick={props.onClose}
        >
          <Symbol size={22}>close</Symbol>
        </CloseButton>

        <Columns>
        {/* LEFT PANEL */}
        <div style={{ position: "relative", display: "flex", "flex-shrink": 0 }}>
        <LeftPanel style={{"background-image":paintGradient(details()?.gradient)}}>
          <CustomBanner
            data-empty={!limited() && profileQuery.data?.animatedBannerURL ? undefined : ""}
            style={{
              "background-image": !limited() && profileQuery.data?.animatedBannerURL ? `url('${profileQuery.data.animatedBannerURL}')` : "none",
            }}
            onClick={
              !limited() && profileQuery.data?.banner
                ? () => openModal({ type: "image_viewer", file: profileQuery.data!.banner! })
                : undefined
            }
          />

          <LeftContent>
            {/* avatar overlaps the banner; the status bubble sits beside it */}
            <HeaderRow>
              <CustomAvatarWrapper data-fx-anchor="">
                <Avatar
                  src={props.user.animatedAvatarURL}
                  frame={frameFor(props.user.id) ?? undefined}
                  size={96}
                  holepunch="bottom-right"
                  overlay={<UserStatus.Graphic status={props.user.presence} userId={props.user?.id} />}
                  onClick={(e: Event) => {
                    e.stopPropagation();
                    if (props.user.avatar) {
                      openModal({ type: "image_viewer", file: props.user.avatar });
                    }
                  }}
                  interactive={props.user.avatar ? true : false}
                />
              </CustomAvatarWrapper>
              <Show when={!limited() && props.user.status?.text}>
                <BubbleWrap>
                  <StatusBubble title={props.user.status?.text ?? undefined}>
                    {props.user.status?.text}
                  </StatusBubble>
                  <ThinkingCircle style={{ width: "9px", height: "9px", bottom: "-6px", left: "2px" }} />
                  <ThinkingCircle style={{ width: "5px", height: "5px", bottom: "-13px", left: "-6px" }} />
                </BubbleWrap>
              </Show>
            </HeaderRow>

            <IdentitySection>
              <DisplayName>
                <NameGlow userId={props.user.id}>
                  {props.user.displayName || props.user.username}
                </NameGlow>
              </DisplayName>
              <UsernameText>
                {props.user.username}
                <Show when={props.user.discriminator !== "0000"}>
                  <span>#{props.user.discriminator}</span>
                </Show>
                <Show when={props.user.bot}>
                  <BotTag userId={props.user.id} />
                </Show>
                <Show when={!limited()}><ServerTag userId={props.user.id} /></Show>
              </UsernameText>
              <Show when={!limited()}><BadgeList>
                <Profile.Badges user={props.user} compact />
              </BadgeList></Show>
              <AccountNotice flags={props.user.flags} />
            </IdentitySection>

            {/* one row: main action, then small square buttons */}
            <ActionRow>
              <Switch>
                <Match when={props.user.self}>
                  <button class="main" onClick={() => (props.onClose(), openModal({ type: "settings", config: "user" }))}>
                    <Symbol size={18}>edit</Symbol>
                    {t`Edit Profile`}
                  </button>
                </Match>
                <Match when={props.user.bot}>
                  <Show when={canMessage()}>
                    <button class="main" onClick={openDm}>
                      <Symbol size={18}>chat_bubble</Symbol>
                      {t`Message`}
                    </button>
                  </Show>
                </Match>
                <Match when={props.user.relationship === "None"}>
                  <button class="main" disabled={busy()} onClick={() => act(() => props.user.addFriend())}>
                    <Symbol size={18}>person_add</Symbol>
                    {t`Add Friend`}
                  </button>
                </Match>
                <Match when={props.user.relationship === "Incoming"}>
                  <button class="main" disabled={busy()} onClick={() => act(() => props.user.addFriend())}>
                    <Symbol size={18}>how_to_reg</Symbol>
                    {t`Accept`}
                  </button>
                  <button
                    class="sq"
                    aria-label={t`Ignore`}
                    disabled={busy()}
                    use:floating={{ tooltip: { placement: "top", content: t`Ignore` } }}
                    onClick={() => act(() => props.user.removeFriend())}
                  >
                    <Symbol size={20}>close</Symbol>
                  </button>
                </Match>
                <Match when={props.user.relationship === "Outgoing"}>
                  <button
                    class="main"
                    data-quiet=""
                    disabled={busy()}
                    use:floating={{ tooltip: { placement: "top", content: t`Cancel friend request` } }}
                    onClick={() => act(() => props.user.removeFriend())}
                  >
                    <Symbol size={18}>schedule_send</Symbol>
                    {t`Pending`}
                  </button>
                </Match>
                <Match when={props.user.relationship === "Friend" && canMessage()}>
                  <button class="main" onClick={openDm}>
                    <Symbol size={18}>chat_bubble</Symbol>
                    {t`Message`}
                  </button>
                </Match>
              </Switch>

              <Show when={canMessage() && props.user.relationship !== "Friend"}>
                <button
                  class="sq"
                  aria-label={t`Message`}
                  use:floating={{ tooltip: { placement: "top", content: t`Message` } }}
                  onClick={openDm}
                >
                  <Symbol size={20}>chat_bubble</Symbol>
                </button>
              </Show>
              <Show when={canMessage()}>
                <button
                  class="sq"
                  aria-label={t`Send a gift`}
                  use:floating={{ tooltip: { placement: "top", content: t`Send a gift` } }}
                  onClick={openGift}
                >
                  <Symbol size={20}>redeem</Symbol>
                </button>
              </Show>
              <button
                class="sq"
                aria-label={t`More`}
                use:floating={{
                  contextMenu: () => <UserContextMenu user={props.user} />,
                  contextMenuHandler: "click",
                }}
              >
                <Symbol size={20}>more_horiz</Symbol>
              </button>
            </ActionRow>

            <Show when={privateProfileFor(props.user)}>
              <PrivateNote>
                {(() => {
                  const name = props.user.displayName || props.user.username;
                  return privateProfileFor(props.user) === "friends"
                    ? t`${name}'s profile is private, so some info is hidden. Add them as a friend to see more.`
                    : t`${name}'s profile is private, so some info is hidden.`;
                })()}
              </PrivateNote>
            </Show>

            <Show when={!privateProfileFor(props.user) && profileQuery.data?.content}>
              <InfoBlock>
                <SectionLabel>{t`About Me`}</SectionLabel>
                <BioText>
                  <BioMarkdown user={props.user} content={profileQuery.data?.content ?? ""} />
                </BioText>
              </InfoBlock>
            </Show>

            <Show when={!limited()}>
            <InfoBlock>
              <SectionLabel>{t`Member Since`}</SectionLabel>
              <BioText>
                {props.user.createdAt.toLocaleDateString(undefined, {
                  year: "numeric",
                  month: "short",
                  day: "numeric",
                })}
              </BioText>
            </InfoBlock>

            <Show when={props.user.self || (wishlistQuery.data && wishlistQuery.data.items.length > 0)}>
              <WishlistGroup
                role="button"
                tabIndex={0}
                onClick={() => openModal({ type: "wishlist", user: props.user })}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    openModal({ type: "wishlist", user: props.user });
                  }
                }}
              >
                <div class="head">
                  <span class="title">
                    <Symbol size={14}>favorite</Symbol>
                    <span>Wishlist</span>
                    <Show when={(wishlistQuery.data?.items.length ?? 0) > 0}>
                      <span class="cnt">{wishlistQuery.data!.items.length}</span>
                    </Show>
                  </span>
                  <Symbol size={16}>chevron_right</Symbol>
                </div>
                <Show
                  when={wishlistQuery.data && wishlistQuery.data.items.length > 0}
                  fallback={
                    <div class="empty-hint">Add items from the Gang Shop</div>
                  }
                >
                  <div class="thumbs">
                    <For each={wishlistQuery.data!.items.slice(0, 4)}>
                      {(item) => (
                        <button
                          type="button"
                          class="thumb"
                          title={item.name}
                          onClick={(e) => void openWishlistItem(e, item)}
                        >
                          <ShopItemPreview
                            item={item}
                            user={{
                              animatedAvatarURL: props.user.animatedAvatarURL,
                              displayName: props.user.displayName || props.user.username,
                            }}
                            size="sm"
                          />
                        </button>
                      )}
                    </For>
                    <Show when={wishlistQuery.data!.items.length > 4}>
                      <div class="more">+{wishlistQuery.data!.items.length - 4}</div>
                    </Show>
                  </div>
                </Show>
              </WishlistGroup>
            </Show>

            <Show when={!props.user.self}>
              <Profile.Note userId={props.user.id} />
            </Show>
            </Show>
          </LeftContent>
        </LeftPanel>
        </div>

        {/* RIGHT PANEL */}
        <RightPanel>
          <TabBar>
            <Show when={!limited()}>
            <Tab
              active={activeTab() === "activity"}
              onClick={() => {
                setActiveTab("activity");
                activityQuery.refetch();
              }}
            >
              {t`Activity`}
            </Tab>
            </Show>
            <Show when={!props.user.self && !props.user.bot}>
              <Tab
                active={activeTab() === "friends"}
                onClick={() => setActiveTab("friends")}
              >
                {(() => { const count = friendCount(); return count ? t`${count} Mutual Friends` : t`No Mutual Friends`; })()}
              </Tab>
              <Tab
                active={activeTab() === "servers"}
                onClick={() => setActiveTab("servers")}
              >
                {(() => { const count = serverCount(); return count ? t`${count} Mutual Servers` : t`No Mutual Servers`; })()}
              </Tab>
            </Show>
          </TabBar>

          <TabContent>
            <Switch>
              {/* ACTIVITY TAB */}
              <Match when={activeTab() === "activity"}>
                <Show
                  when={!activityQuery.isLoading || activityItems().length > 0}
                  fallback={
                    <EmptyState>
                      <EmptyIcon>
                        <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" style={{ opacity: 0.4 }}>
                          <circle cx="12" cy="12" r="10"></circle>
                          <path d="M12 6v6l4 2"></path>
                        </svg>
                      </EmptyIcon>
                      <EmptyText>Loading activity...</EmptyText>
                    </EmptyState>
                  }
                >
                <Show
                  when={activityItems().length > 0}
                  fallback={
                    <EmptyState>
                      <EmptyIcon>
                        <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="var(--md-sys-color-primary)" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" style={{ opacity: 0.6 }}>
                          <path d="M12 2a10 10 0 1 0 10 10 4 4 0 0 1-5-5 4 4 0 0 1-5-5"></path>
                          <path d="M12 18h.01"></path>
                          <path d="M7 13c0-1.5 2-1.5 2-3s-1-2-2-2"></path>
                        </svg>
                      </EmptyIcon>
                      <EmptyText>No recent activity</EmptyText>
                      <EmptySubtext>
                        When this user is playing a game, listening to music, or watching anime, it'll show up here.
                      </EmptySubtext>
                    </EmptyState>
                  }
                >
                  {/* ACTIVE ACTIVITY */}
                  <Show when={activityItems().some((i: ActivityItem) => !i.isRecent)}>
                    <SectionLabel>Currently Active</SectionLabel>
                    <ActivityList>
                      <For each={activityItems().filter((i: ActivityItem) => !i.isRecent)}>
                        {(item: ActivityItem) => (
                          <ActivityCard
                            style={{ cursor: item.url ? "pointer" : "default" }}
                            onClick={item.url ? () => window.open(item.url, "_blank") : undefined}
                          >
                            <ActivityIcon>
                              <Show when={item.icon} fallback={<Symbol size={32}>sports_esports</Symbol>}>
                                <img
                                  src={item.icon}
                                  alt={item.label}
                                  style={{ width: "100%", height: "100%", "object-fit": "cover" }}
                                />
                              </Show>
                              <ActivityBadge style={{ background: item.type === 'spotify' ? '#363636' : item.color }}>
                                <Show when={item.type === "steam"}>
                                  <img src="/assets/socials/steam.svg" width={16} height={16} />
                                </Show>
                                <Show when={item.type === "game"}>
                                  <Symbol size={14} fill>sports_esports</Symbol>
                                </Show>
                                <Show when={item.type === "spotify"}>
                                  <img src="/assets/socials/spotify.svg" width={16} height={16} />
                                </Show>
                                <Show when={item.type === "anime"}>
                                  <span style={{ "font-size": "12px", color: "white" }}>📺</span>
                                </Show>
                              </ActivityBadge>
                            </ActivityIcon>
                            <ActivityInfo>
                              <ActivityTitle title={item.label}>{item.label}</ActivityTitle>
                              <ActivitySub>
                                {item.sublabel}
                                <span style={{ color: item.color, "font-weight": "bold", "margin-left": "8px", "display": "inline-flex", "align-items": "center", gap: "4px" }}>
                                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                                    <path d="M12 20v-6M12 10V4M4 12h16" style={{ display: item.type === 'steam' ? 'block' : 'none' }} />
                                    <path d="M11 5L6 9H2v6h4l5 4V5z" style={{ display: item.type === 'spotify' ? 'block' : 'none' }} />
                                    <circle cx="12" cy="12" r="10" style={{ display: item.type === 'anime' ? 'block' : 'none' }} />
                                  </svg>
                                  {item.type === 'steam' || item.type === 'game' ? 'Playing' : item.type === 'spotify' ? 'Listening' : 'Watching'}
                                </span>
                              </ActivitySub>
                            </ActivityInfo>
                          </ActivityCard>
                        )}
                      </For>
                    </ActivityList>
                  </Show>

                  {/* HISTORY SECTION */}
                  <Show when={activityItems().some((i: ActivityItem) => i.isRecent)}>
                    <SectionLabel style={{ "margin-bottom": "12px" }}>Activity History</SectionLabel>
                    <ActivityList>
                      <For each={activityItems().filter((i: ActivityItem) => i.isRecent)}>
                        {(item: ActivityItem) => (
                          <ActivityCard
                            style={{ cursor: item.url ? "pointer" : "default", opacity: 0.8 }}
                            onClick={item.url ? () => window.open(item.url, "_blank") : undefined}
                          >
                            <ActivityIcon size="small">
                              <img
                                src={item.icon}
                                alt={item.label}
                                style={{ width: "100%", height: "100%", "object-fit": "cover", filter: "grayscale(0.4)" }}
                              />
                            </ActivityIcon>
                            <ActivityInfo>
                              <ActivityTitle title={item.label}>{item.label}</ActivityTitle>
                              <ActivitySub>{item.sublabel}</ActivitySub>
                            </ActivityInfo>
                            <ActivityTime style={{ color: item.isRecent ? "var(--md-sys-color-on-surface-variant)" : "var(--md-sys-color-primary)" }}>
                              <TimeIcon>
                                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                                  {/* Steam: Controller */}
                                  <path d="M6 12h.01M9 12h.01M15 12h.01M18 12h.01M4 11v4a2 2 0 002 2h12a2 2 0 002-2v-4a5 5 0 00-5-5H9a5 5 0 00-5 5z" style={{ display: item.type === 'steam' ? 'block' : 'none' }} />
                                  {/* Spotify: Music Note */}
                                  <path d="M9 18V5l12-2v13" style={{ display: item.type === 'spotify' ? 'block' : 'none' }} />
                                  <circle cx="6" cy="18" r="3" style={{ display: item.type === 'spotify' ? 'block' : 'none' }} />
                                  <circle cx="18" cy="16" r="3" style={{ display: item.type === 'spotify' ? 'block' : 'none' }} />
                                  {/* Anime: Play Circle */}
                                  <circle cx="12" cy="12" r="10" style={{ display: item.type === 'anime' ? 'block' : 'none' }} />
                                  <path d="M10 8l6 4-6 4V8z" style={{ display: item.type === 'anime' ? 'block' : 'none' }} />
                                </svg>
                              </TimeIcon>
                              {timeAgo(item.timestamp)}
                            </ActivityTime>
                          </ActivityCard>
                        )}
                      </For>
                    </ActivityList>
                  </Show>
                </Show>
              </Show>
            </Match>

              {/* MUTUAL FRIENDS TAB */}
              <Match when={activeTab() === "friends"}>
                <Show
                  when={mutualQuery.data && mutualQuery.data.users.length > 0}
                  fallback={
                    <EmptyState>
                      <EmptyIcon>
                        <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" style={{ opacity: 0.4 }}>
                          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
                          <circle cx="9" cy="7" r="4"></circle>
                          <path d="M23 21v-2a4 4 0 0 0-3-3.87"></path>
                          <path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
                        </svg>
                      </EmptyIcon>
                      <EmptyText>No mutual friends</EmptyText>
                    </EmptyState>
                  }
                >
                  <SectionLabel style={{ "margin-bottom": "12px" }}>Mutual Friends</SectionLabel>
                  <MutualList>
                    <For each={mutualQuery.data?.users}>
                      {(user: User) => (
                        <MutualItem
                          onClick={() => openModal({ type: "user_profile", user })}
                        >
                          <Avatar
                            src={user.animatedAvatarURL}
                            fallback={user.displayName}
                            size={40}
                          />
                          <MutualName>
                            <OverflowingText style={{ "font-weight": "700" }}>{user.displayName || user.username}</OverflowingText>
                            <MutualUsername>{user.username}#{user.discriminator}</MutualUsername>
                          </MutualName>
                        </MutualItem>
                      )}
                    </For>
                  </MutualList>
                </Show>
              </Match>

              {/* MUTUAL SERVERS TAB */}
              <Match when={activeTab() === "servers"}>
                <Show
                  when={mutualQuery.data && mutualQuery.data.groups.length > 0}
                  fallback={
                    <EmptyState>
                      <EmptyIcon>
                        <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" style={{ opacity: 0.4 }}>
                          <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path>
                          <polyline points="9 22 9 12 15 12 15 22"></polyline>
                        </svg>
                      </EmptyIcon>
                      <EmptyText>No mutual servers</EmptyText>
                    </EmptyState>
                  }
                >
                  <MutualList>
                    <For each={mutualQuery.data?.groups}>
                      {(group: Server) => {
                        // Server flags: 1 = official, 2 = verified (group DMs have none)
                        const flag = () => (group as Server).flags as number | undefined;
                        const badge = () =>
                          flag() === 1 ? t`Official Server` : flag() === 2 ? t`Verified` : undefined;
                        return (
                          <MutualItem
                            onClick={() => {
                              props.onClose();
                              navigate(group instanceof Server ? `/server/${group.id}` : `/channel/${group.id}`);
                            }}
                          >
                            <ServerIconWrap>
                              <Avatar
                                src={group.animatedIconURL}
                                fallback={group.name}
                                size={40}
                              />
                              <Show when={badge()}>
                                <span
                                  class="seal"
                                  data-official={flag() === 1 ? "" : undefined}
                                  use:floating={{ tooltip: { placement: "top", content: badge()! } }}
                                >
                                  <Symbol size={14} fill>
                                    verified
                                  </Symbol>
                                </span>
                              </Show>
                            </ServerIconWrap>
                            <MutualName style={{ "flex-direction": "row", "align-items": "center", gap: "6px" }}>
                              <OverflowingText style={{ "font-weight": "700" }}>{group.name}</OverflowingText>
                              <Show when={badge()}>
                                <span
                                  class="tag"
                                  data-official={flag() === 1 ? "" : undefined}
                                  use:floating={{ tooltip: { placement: "top", content: badge()! } }}
                                >
                                  <Symbol size={16} fill>
                                    verified
                                  </Symbol>
                                </span>
                              </Show>
                            </MutualName>
                          </MutualItem>
                        );
                      }}
                    </For>
                  </MutualList>
                </Show>
              </Match>
            </Switch>
          </TabContent>
        </RightPanel>
        </Columns>
      </ModalContainer>
      </Stage>
    </Dialog>
  );
}

// ===== Styled Components =====

const Stage = styled("div", { base: { position: "relative" } });

// the entrance plays over the left column, the part that matches the small profile
const Entrance = styled("div", {
  base: {
    position: "absolute",
    top: 0,
    left: 0,
    width: "360px",
    height: "100%",
    zIndex: 6,
    pointerEvents: "none",
    "@media (max-width: 760px)": { width: "100%", height: "min(100%, 560px)" },
  },
});

const ModalContainer = styled("div", {
  base: {
    position: "relative",
    display: "flex",
    flexDirection: "column",
    width: "min(940px, calc(100vw - 32px))",
    height: "min(680px, calc(100vh - 64px))",
    boxShadow: "0 16px 48px rgba(0, 0, 0, 0.45)",
    overflow: "hidden",
    borderRadius: "16px",
    background: "var(--md-sys-color-surface-container)",
  },
});

const Columns = styled("div", {
  base: {
    flex: 1,
    minHeight: 0,
    display: "flex",
    "@media (max-width: 760px)": { flexDirection: "column", overflowY: "auto" },
  },
});

const ActionRow = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    "& button": {
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      gap: "6px",
      height: "36px",
      border: "none",
      borderRadius: "8px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "14px",
      fontWeight: 600,
      whiteSpace: "nowrap",
      transition: "background 0.12s, filter 0.12s",
      _disabled: { opacity: 0.6, cursor: "default" },
    },
    "& .main": {
      padding: "0 16px",
      color: "var(--md-sys-color-on-primary)",
      background: "var(--md-sys-color-primary)",
      _hover: { filter: "brightness(1.08)" },
    },
    "& .main[data-quiet]": {
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-highest)",
    },
    "& .sq": {
      width: "36px",
      padding: 0,
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-highest)",
      _hover: { background: "color-mix(in srgb, var(--md-sys-color-on-surface) 16%, var(--md-sys-color-surface-container-highest))" },
    },
  },
});

const InfoBlock = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "6px" },
});

const PrivateNote = styled("div", {
  base: {
    padding: "12px 14px",
    borderRadius: "10px",
    fontSize: "14px",
    lineHeight: 1.45,
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container-high)",
  },
});


const CloseButton = styled("button", {
  base: {
    position: "absolute",
    top: "12px",
    right: "12px",
    zIndex: 10,
    display: "grid",
    placeItems: "center",
    width: "36px",
    height: "36px",
    border: "none",
    borderRadius: "50%",
    cursor: "pointer",
    color: "var(--md-sys-color-on-surface-variant)",
    background: "var(--md-sys-color-surface-container-high)",
    transition: "background 0.12s, color 0.12s",
    _hover: { color: "var(--md-sys-color-on-surface)", background: "var(--md-sys-color-surface-container-highest)" },
  },
});


const LeftPanel = styled("div", {
  base: {
    width: "360px",
    flexShrink: 0,
    display: "flex",
    flexDirection: "column",
    background: "var(--md-sys-color-surface-container-low)",
    overflowY: "auto",
    scrollbarWidth: "none",
    "&::-webkit-scrollbar": { display: "none" },
    "@media (max-width: 760px)": { width: "100%", overflowY: "visible" },
  },
});

const LeftContent = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "16px",
    padding: "0 20px 24px",
    position: "relative",
    zIndex: 1,
  },
});


const HeaderRow = styled("div", {
  base: {
    display: "flex",
    alignItems: "flex-start",
    gap: "12px",
    marginTop: "-56px",
    marginBottom: "-6px",
  },
});

const BubbleWrap = styled("div", {
  base: {
    position: "relative",
    minWidth: 0,
    flex: 1,
    marginTop: "10px",
    display: "flex",
  },
});

const CustomBanner = styled("div", {
  base: {
    flexShrink: 0,
    height: "140px",
    width: "100%",
    backgroundSize: "cover",
    backgroundPosition: "center",
    backgroundColor: "color-mix(in srgb, var(--md-sys-color-primary) 30%, var(--md-sys-color-surface-container-highest))",
    "&:not([data-empty])": { cursor: "pointer" },
  },
});

const CustomAvatarWrapper = styled("div", {
  base: {
    flexShrink: 0,
    borderRadius: "50%",
    border: "6px solid var(--md-sys-color-surface-container-low)",
    background: "var(--md-sys-color-surface-container-low)",
    zIndex: 10,
  },
});

const IdentitySection = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4px",
  },
});

const DisplayName = styled("h1", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "6px",
    fontSize: "24px",
    fontWeight: "900",
    color: "var(--md-sys-color-on-surface)",
    lineHeight: "1.2",
    letterSpacing: "-0.02em",
  },
});


const UsernameText = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "6px",
    fontSize: "14px",
    fontWeight: 500,
    color: "var(--md-sys-color-on-surface)",
    "& > span": { marginLeft: "-6px", color: "var(--md-sys-color-on-surface-variant)" },
  },
});

const BadgeList = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "4px",
    marginTop: "4px",
    "&:empty": { display: "none" },
    "& > div": { display: "flex", gap: "4px", padding: 0, background: "none" },
  },
});


const ThinkingCircle = styled("div", {
  base: {
    position: "absolute",
    background: "var(--md-sys-color-surface-container-high)",
    borderRadius: "100%",
  },
});

const StatusBubble = styled("div", {
  base: {
    padding: "6px 12px",
    background: "var(--md-sys-color-surface-container-high)",
    borderRadius: "16px",
    fontSize: "12px",
    fontWeight: 600,
    lineHeight: 1.35,
    color: "var(--md-sys-color-on-surface)",
    maxWidth: "100%",
    lineClamp: "2",
    overflow: "hidden",
    wordBreak: "break-word",
    boxShadow: "0 6px 18px -6px rgba(0, 0, 0, 0.45)",
    position: "relative",
    zIndex: 20,
  },
});

const BioText = styled("div", {
  base: {
    fontSize: "14px",
    lineHeight: 1.55,
    color: "var(--md-sys-color-on-surface)",
    wordBreak: "break-word",
    userSelect: "text",
  },
});

const RightPanel = styled("div", {
  base: {
    flex: 1,
    display: "flex",
    flexDirection: "column",
    minWidth: 0,
    background: "var(--md-sys-color-surface-container)",
  },
});

const TabBar = styled("div", {
  base: {
    display: "flex",
    gap: "24px",
    margin: "0 24px",
    padding: "20px 48px 0 0",
    borderBottom: "1px solid color-mix(in srgb, var(--md-sys-color-on-surface) 10%, transparent)",
    flexShrink: 0,
  },
});

const Tab = styled("button", {
  base: {
    all: "unset",
    cursor: "pointer",
    padding: "0 0 12px",
    marginBottom: "-1px",
    fontSize: "15px",
    fontWeight: 600,
    color: "var(--md-sys-color-on-surface-variant)",
    borderBottom: "2px solid transparent",
    transition: "color 0.12s, border-color 0.12s",
    whiteSpace: "nowrap",
    _hover: { color: "var(--md-sys-color-on-surface)" },
  },
  variants: {
    active: {
      true: {
        color: "var(--md-sys-color-on-surface)",
        borderBottomColor: "var(--md-sys-color-on-surface)",
      },
    },
  },
});

const TabContent = styled("div", {
  base: {
    flex: 1,
    overflowY: "auto",
    padding: "24px",
  },
});

const SectionLabel = styled("div", {
  base: {
    fontSize: "11px",
    fontWeight: "800",
    textTransform: "uppercase",
    letterSpacing: "0.1em",
    color: "var(--md-sys-color-on-surface-variant)",
    opacity: 0.6,
    marginBottom: "12px",
  },
});

const StatusText = styled("span", {
  base: {
    fontSize: "14px",
    color: "var(--md-sys-color-on-surface)",
    userSelect: "text",
    lineHeight: "1.4",
  },
});

const ActivityList = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "10px",
  },
});

const ActivityCard = styled("div", {
  base: {
    background: "var(--md-sys-color-surface-container-low)",
    border: "1px solid var(--md-sys-color-outline-variant)",
    borderRadius: "20px",
    padding: "16px",
    display: "flex",
    gap: "16px",
    alignItems: "center",
    transition: "all 0.2s cubic-bezier(0.4, 0, 0.2, 1)",
    position: "relative",
    overflow: "hidden",
    textDecoration: "none",
    color: "inherit",

    _hover: {
      background: "var(--md-sys-color-surface-container-high)",
      transform: "translateY(-1px)",
      boxShadow: "0 4px 12px rgba(0,0,0,0.05)",
      borderColor: "var(--md-sys-color-outline)",
    },

    _active: {
      transform: "scale(0.99)",
    },
  },
});

const ActivityIcon = styled("div", {
  base: {
    position: "relative",
    display: "grid",
    placeItems: "center",
    flexShrink: 0,
    borderRadius: "8px",
    overflow: "hidden",
    background: "var(--md-sys-color-surface-container-high)",
  },
  variants: {
    size: {
      normal: {
        width: "80px",
        height: "80px",
      },
      small: {
        width: "48px",
        height: "48px",
      },
    },
  },
  defaultVariants: {
    size: "normal",
  },
});

const ActivityBadge = styled("div", {
  base: {
    position: "absolute",
    bottom: "-6px",
    right: "-6px",
    width: "24px",
    height: "24px",
    borderRadius: "50%",
    border: "2px solid var(--md-sys-color-surface-container)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    boxShadow: "0 2px 8px rgba(0,0,0,0.4)",
    zIndex: 1,
  },
});

const ActivityInfo = styled("div", {
  base: {
    flex: 1,
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    gap: "2px",
  },
});

const ActivityTitle = styled("div", {
  base: {
    fontSize: "15px",
    fontWeight: "700",
    color: "var(--md-sys-color-on-surface)",
    lineHeight: "1.2",
    marginBottom: "2px",
    display: "-webkit-box",
    lineClamp: "2",
    WebkitLineClamp: "2",
    WebkitBoxOrient: "vertical",
    overflow: "hidden",
  },
});

const ActivitySub = styled("div", {
  base: {
    fontSize: "13px",
    color: "var(--md-sys-color-on-surface-variant)",
    lineHeight: "1.4",
    opacity: 0.8,
  },
});

const ActivityTime = styled("div", {
  base: {
    fontSize: "12px",
    fontWeight: "700",
    flexShrink: 0,
    display: "flex",
    alignItems: "center",
    gap: "6px",
    opacity: 0.9,
  },
});

const TimeIcon = styled("span", {
  base: {
    fontSize: "14px",
  },
});

const EmptyState = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    padding: "60px 20px",
    textAlign: "center",
    gap: "12px",
    flex: 1,
  },
});

const EmptyIcon = styled("div", {
  base: {
    fontSize: "48px",
    marginBottom: "8px",
    opacity: 0.5,
  },
});

const EmptyText = styled("div", {
  base: {
    fontSize: "16px",
    fontWeight: "700",
    color: "var(--md-sys-color-on-surface)",
  },
});

const EmptySubtext = styled("div", {
  base: {
    fontSize: "14px",
    color: "var(--md-sys-color-on-surface-variant)",
    maxWidth: "280px",
    lineHeight: "1.5",
    opacity: 0.8,
  },
});

const MutualList = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "6px",
  },
});

const MutualItem = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "14px",
    padding: "10px 14px",
    borderRadius: "10px",
    cursor: "pointer",
    transition: "background 0.15s, transform 0.1s",

    _hover: {
      background: "var(--md-sys-color-surface-container-high)",
    },

    _active: {
      transform: "scale(0.99)",
    },

    "& .tag": { display: "inline-flex", flexShrink: 0, color: "#10b981" },
    "& .tag[data-official]": { color: "var(--md-sys-color-primary)" },
  },
});

const MutualName = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    minWidth: 0,
    gap: "1px",
  },
});

const MutualUsername = styled("span", {
  base: {
    fontSize: "13px",
    color: "var(--md-sys-color-on-surface-variant)",
    opacity: 0.6,
  },
});


const PrivateStrip = styled("div", {
  base: {
    flexShrink: 0,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "6px",
    height: "44px",
    fontSize: "15px",
    fontWeight: 600,
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container-high)",
    borderBottom: "1px solid color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
  },
});

const ServerIconWrap = styled("div", {
  base: {
    position: "relative",
    flexShrink: 0,
    "& .seal": {
      position: "absolute",
      right: "-4px",
      bottom: "-4px",
      display: "grid",
      placeItems: "center",
      width: "20px",
      height: "20px",
      borderRadius: "50%",
      color: "#10b981",
      background: "var(--md-sys-color-surface-container)",
    },
    "& .seal[data-official]": { color: "var(--md-sys-color-primary)" },
  },
});

const WishlistGroup = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    width: "100%",
    padding: "12px",
    borderRadius: "12px",
    cursor: "pointer",
    textAlign: "left",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container)",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 7%, transparent)",
    transition: "background 0.15s, box-shadow 0.15s",
    _hover: {
      background: "var(--md-sys-color-surface-container-high)",
      boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-primary) 35%, transparent)",
    },
    "& .head": {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      width: "100%",
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& .title": {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      fontSize: "11.5px",
      fontWeight: 800,
      letterSpacing: "0.05em",
      textTransform: "uppercase",
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& .cnt": {
      minWidth: "18px",
      height: "18px",
      padding: "0 6px",
      borderRadius: "6px",
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      fontSize: "11px",
      fontWeight: 800,
      color: "var(--md-sys-color-on-surface)",
      background: "rgba(255, 255, 255, 0.08)",
    },
    "& .thumbs": {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      overflow: "hidden",
    },
    "& .thumb": {
      flexShrink: 0,
      width: "56px",
      height: "56px",
      padding: 0,
      border: "none",
      cursor: "pointer",
      borderRadius: "10px",
      display: "grid",
      placeItems: "center",
      overflow: "hidden",
      background: "rgba(0, 0, 0, 0.24)",
      boxShadow: "inset 0 0 0 1px rgba(255, 255, 255, 0.07)",
      transition: "box-shadow 0.14s, transform 0.14s",
      _hover: {
        boxShadow: "inset 0 0 0 1.5px var(--md-sys-color-primary)",
        transform: "translateY(-1px)",
      },
    },
    "& .more": {
      flexShrink: 0,
      width: "40px",
      height: "56px",
      borderRadius: "10px",
      display: "grid",
      placeItems: "center",
      fontSize: "12px",
      fontWeight: 800,
      color: "var(--md-sys-color-on-surface-variant)",
      background: "rgba(255, 255, 255, 0.06)",
    },
    "& .empty-hint": {
      fontSize: "12.5px",
      fontWeight: 600,
      color: "var(--md-sys-color-on-surface-variant)",
    },
  },
});
