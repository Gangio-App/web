import { useKickLive } from "@revolt/common/lib/kickLive";
import {
  Match,
  Show,
  Switch,
  createEffect,
  createMemo,
  createSignal,
  on,
  onCleanup,
  onMount,
} from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { VirtualContainer } from "@minht11/solid-virtual-container";
import { Channel, ServerMember, User } from "stoat.js";
import { styled } from "styled-system/jsx";

import { floatingUserMenus } from "@revolt/app/menus/UserContextMenu";
import { useClient } from "@revolt/client";
import { TextWithEmoji } from "@revolt/markdown";
import { userInformation } from "@revolt/markdown/users";
import {
  Avatar,
  Deferred,
  FitText,
  OverflowingText,
  Profile,
  Tooltip,
  UserStatus,
  Username,
  typography,
} from "@revolt/ui";
import { ServerTag } from "@revolt/app/interface/ServerTag";
import { RoleIcon } from "@revolt/app/interface/RoleIcon";
import { GenesisIcon } from "@revolt/app/interface/GenesisIcon";
import { BotTag } from "@revolt/app/interface/BotTag";
import { Symbol } from "@revolt/ui/components/utils/Symbol";
import { activityFor, frameFor, watchActivity, liveFetch } from "@revolt/common/lib/gangio";
import { gameIconFor } from "@revolt/common/lib/gameIcons";
import { Nameplate } from "@revolt/app/interface/Nameplate";
import {
  canMoveMembers,
  draggedUser,
  endUserDrag,
  startUserDrag,
} from "@revolt/common/lib/voiceMove";

import { DMProfilePanel } from "./DMProfilePanel";

interface Props {
  /**
   * Channel
   */
  channel: Channel;

  /**
   * Scroll target element
   */
  scrollTargetElement: HTMLDivElement;
}

/**
 * Member Sidebar
 */
export function MemberSidebar(props: Props) {
  return (
    <Switch>
      <Match when={props.channel.type === "DirectMessage"}>
        <DirectMessageSidebar
          channel={props.channel}
          scrollTargetElement={props.scrollTargetElement}
        />
      </Match>
      <Match when={props.channel.type === "Group"}>
        <GroupMemberSidebar
          channel={props.channel}
          scrollTargetElement={props.scrollTargetElement}
        />
      </Match>
      <Match when={props.channel.type === "TextChannel"}>
        <ServerMemberSidebar
          channel={props.channel}
          scrollTargetElement={props.scrollTargetElement}
        />
      </Match>
    </Switch>
  );
}

/**
 * Direct Message Sidebar
 */
export function DirectMessageSidebar(props: Props) {
  return (
    <DMSidebarContainer>
      <Show when={props.channel.recipient}>
        {(user) => <DMProfilePanel user={user()} />}
      </Show>
    </DMSidebarContainer>
  );
}

const DMSidebarContainer = styled("div", {
  base: {
    height: "100%",
    boxSizing: "border-box",
    padding: "var(--gap-md)",
    paddingLeft: 0,
    width: "100%",
  },
});

/**
 * Servers to not fetch all members for
 */
const LARGE_SERVERS = [
  "01F7ZSBSFHQ8TA81725KQCSDDP",
  "01G3PKD1YJ2H484MDX6KP9WRBN",
  // top servers on discover
  "01K313D0VP0HPNG30DNZ4Q672H",
  "01J31CCMTYKFPGCM13VRP3B289",
  "01H2Y4Y97PW6584PHN1TAVN5WR",
  "01HVKQBBQ3DQVVNK3M8DHXV30D",
  "01GDS83RMZW89AV0BZG24NEXYC",
  "01J5W0XERBBGK77BMDVPZJ20JW",
];

/**
 * Online and visible: an Invisible user shows as Offline to everyone else
 */
function isOnline(user?: User) {
  return !!user?.online && user.presence !== "Invisible";
}

const byName = new Intl.Collator();

/**
 * Everyone sharing their screen: worked out once per list, not once per row
 */
function useSharers() {
  const client = useClient();
  return createMemo(
    () => {
      const ids = new Set<string>();
      for (const channel of client()?.channels.toList() ?? [])
        for (const [id, participant] of channel.voiceParticipants ?? [])
          if (participant.isScreensharing()) ids.add(id);
      return ids;
    },
    undefined,
    { equals: (a, b) => a.size === b.size && [...a].every((id) => b.has(id)) },
  );
}

/**
 * Server Member Sidebar
 */
export function ServerMemberSidebar(props: Props) {
  const client = useClient();
  const sharers = useSharers();
  const { t } = useLingui();

  // todo: useQuery
  createEffect(
    on(
      () => props.channel.serverId,
      (serverId) =>
        props.channel.server?.syncMembers(
          LARGE_SERVERS.includes(serverId) ? true : false,
          200,
        ),
    ),
  );

  // Stage 1: Find roles and members
  const stage1 = createMemo(() => {
    const hoistedRoles = props.channel.server!.orderedRoles.filter(
      (role) => role.hoist,
    );

    const cl = client();
    if (!cl || !cl.serverMembers) return [[], hoistedRoles] as const;

    const members = cl.serverMembers.filter(
      (member) => member.id.server === props.channel.serverId,
    );

    return [members, hoistedRoles] as const;
  });

  // Stage 2: Filter members by permissions (if necessary)
  const stage2 = createMemo(() => {
    const [members] = stage1();
    if (props.channel.potentiallyRestrictedChannel) {
      return members.filter((member) =>
        member.hasPermission(props.channel, "ViewChannel"),
      );
    } else {
      return members;
    }
  });

  // Stage 3: Categorise each member entry into role lists
  const stage3 = createMemo(() => {
    const [, hoistedRoles] = stage1();
    const members = stage2();

    const byRole: Record<string, ServerMember[]> = { default: [], offline: [] };
    hoistedRoles.forEach((role) => (byRole[role.id] = []));

    for (const member of members) {
      if (!isOnline(member.user)) {
        byRole["offline"].push(member);
        continue;
      }

      if (member.roles.length) {
        let assigned;
        for (const hoistedRole of hoistedRoles) {
          if (member.roles.includes(hoistedRole.id)) {
            byRole[hoistedRole.id].push(member);
            assigned = true;
            break;
          }
        }

        if (assigned) continue;
      }

      byRole["default"].push(member);
    }

    return [
      ...hoistedRoles.map((role) => ({
        role,
        members: byRole[role.id],
      })),
      {
        role: {
          id: "default",
          name: t`Online`,
        },
        members: byRole["default"],
      },
      {
        role: {
          id: "offline",
          name: t`Offline`,
        },
        members: byRole["offline"],
      },
    ].filter((entry) => entry.members.length);
  });

  // Stage 4: Perform sorting on role lists
  const roles = createMemo(() => {
    const roles = stage3();

    return roles.map((entry) => ({
      ...entry,
      members: [...entry.members].sort(
        (a, b) =>
          byName.compare(
            a.nickname ?? a.user?.displayName ?? "",
            b.nickname ?? b.user?.displayName ?? "",
          ),
      ),
    }));
  });

  // Stage 5: Flatten into a single list with caching
  const objectCache = new Map();

  const elements = createMemo(() => {
    const elements: (
      | { t: 0; roleId?: string; name: string; count: number }
      | { t: 1; member: ServerMember }
    )[] = [];

    // Create elements
    for (const role of roles()) {
      const roleId = role.role.id !== "default" && role.role.id !== "offline" ? role.role.id : undefined;
      const roleElement = objectCache.get((roleId ?? role.role.name) + role.members.length);
      if (roleElement) {
        elements.push(roleElement);
      } else {
        elements.push({
          t: 0,
          roleId,
          name: role.role.name,
          count: role.members.length,
        });
      }

      for (const member of role.members) {
        const memberElement = objectCache.get(member.id);
        if (memberElement) {
          elements.push(memberElement);
        } else {
          elements.push({
            t: 1,
            member,
          });
        }
      }
    }

    // Flush cache
    objectCache.clear();

    // Populate cache
    for (const element of elements) {
      if (element.t === 0) {
        objectCache.set((element.roleId ?? element.name) + element.count, element);
      } else {
        objectCache.set(element.member.id, element);
      }
    }

    return elements;
  });

  const onlineMembers = createMemo(
    () => stage1()[0].filter((member) => isOnline(member.user)).length,
  );

  const onlineText = () => {
    const count = onlineMembers();
    return t`${count} online`;
  };

  return (
    <Container>
      <Show when={!LARGE_SERVERS.includes(props.channel.serverId)}>
        <MemberTitle>
          <span class="dot" />
          {onlineText()}
        </MemberTitle>
      </Show>

      <Deferred>
        <VirtualContainer
          items={elements()}
          scrollTarget={props.scrollTargetElement}
          itemSize={{ height: 48 }}
        >
          {(item) => (
            <div
              style={{
                ...item.style,
                width: "100%",
              }}
            >
              <Switch
                fallback={
                  <CategoryTitle>
                    <Show when={(item.item as { roleId?: string }).roleId}>
                      {(rid) => <RoleIcon serverId={props.channel.serverId} roleId={rid()} size={15} />}
                    </Show>
                    <span class="name">{(item.item as { name: string }).name}</span>
                    <span class="count">{(item.item as { count: number }).count}</span>
                  </CategoryTitle>
                }
              >
                <Match when={item.item.t === 1}>
                  <Member
                    member={(item.item as { member: ServerMember }).member}
                    sharers={sharers()}
                  />
                </Match>
              </Switch>
            </div>
          )}
        </VirtualContainer>
      </Deferred>
    </Container>
  );
}

/**
 * Group Member Sidebar
 */
export function GroupMemberSidebar(props: Props) {
  const sharers = useSharers();
  const { t } = useLingui();
  const membersText = () => {
    const count = props.channel.recipientIds.size;
    return t`${count} members`;
  };

  return (
    <Container>
      <MemberTitle>
        <Symbol size={16}>group</Symbol>
        {membersText()}
      </MemberTitle>

      <Deferred>
        <VirtualContainer
          items={props.channel.recipients.toSorted((a, b) =>
            byName.compare(a.displayName, b.displayName),
          )}
          scrollTarget={props.scrollTargetElement}
          itemSize={{ height: 48 }}
        >
          {(item) => (
            <div
              style={{
                ...item.style,
                width: "100%",
              }}
            >
              <Member user={item.item} sharers={sharers()} />
            </div>
          )}
        </VirtualContainer>
      </Deferred>
    </Container>
  );
}

/**
 * Container styles
 */
const Container = styled("div", {
  base: {
    paddingBottom: "12px",
    width: "var(--gangio-members-width, 296px)",
  },
});

/**
 * Category Title
 */
const CategoryTitle = styled("div", {
  base: {
    display: "flex",
    alignItems: "flex-end",
    gap: "6px",
    height: "100%",
    padding: "0 16px 6px",
    fontSize: "13px",
    fontWeight: 600,
    color: "var(--md-sys-color-on-surface-variant)",
    "& .name": { minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
    "& .count": { flexShrink: 0, opacity: 0.7 },
    "& .count::before": { content: '"— "' },
  },
});

/**
 * Member title
 */
const MemberTitle = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    margin: "12px 8px 2px",
    padding: "6px 8px",
    fontSize: "13px",
    fontWeight: 600,
    color: "var(--md-sys-color-on-surface-variant)",
    "& .dot": {
      width: "8px",
      height: "8px",
      borderRadius: "50%",
      background: "#10b981",
    },
  },
});

/**
 * Styles required to correctly display name and status
 */
const NameStatusStack = styled("div", {
  base: {
    flex: 1,
    minWidth: 0,
    height: "100%",
    display: "flex",
    flexDirection: "column",
    justifyContent: "center",
    gap: "1px",
    "& .name-row": { display: "flex", alignItems: "center", gap: "5px", minWidth: 0 },
  },
});

/**
 * One member: avatar, name with tags, status underneath
 */
const MemberRow = styled("div", {
  base: {
    position: "relative",
    isolation: "isolate",
    overflow: "hidden",
    display: "flex",
    alignItems: "center",
    gap: "12px",
    height: "46px",
    margin: "1px 6px",
    padding: "0 8px",
    borderRadius: "10px",
    cursor: "pointer",
    userSelect: "none",
    color: "var(--md-sys-color-on-surface)",
    transition: "background var(--transitions-fast), opacity var(--transitions-fast)",
    _hover: {
      background: "color-mix(in srgb, var(--md-sys-color-on-surface) 7%, transparent)",
    },
    "& ._status": { fontSize: "12px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .status-container": {
      position: "relative",
      display: "flex",
      alignItems: "center",
      gap: "6px",
      width: "100%",
      overflow: "hidden",
      whiteSpace: "nowrap",
      cursor: "default",
    },
    "& .status-content": {
      display: "flex",
      alignItems: "center",
      gap: "6px",
      flexShrink: 0,
      width: "max-content",
      transition: "transform 2.5s ease-in-out",
    },
    "& .status-container:hover .status-content": { transform: "translateX(var(--marquee-dist, 0px))" },
    "&:has(> [data-nameplate])": {
      color: "#fff",
      "--md-sys-color-on-surface": "#fff",
      "--md-sys-color-on-surface-variant": "rgba(255, 255, 255, 0.78)",
    },
    // offline people fade back, like they're not in the room
    "&[data-offline]": { opacity: 0.45 },
    "&[data-offline]:hover": { opacity: 1 },
  },
});

/**
 * Member
 */
function Member(props: { user?: User; member?: ServerMember; sharers: Set<string> }) {
  const { t } = useLingui();

  /**
   * Create user information
   */
  const user = () =>
    userInformation((props.user ?? props.member?.user)!, props.member);

  /**
   * Get user status
   */
  const [steamGame, setSteamGame] = createSignal<string | null>(null);
  const [steamAppIcon, setSteamAppIcon] = createSignal<string | null>(null);
  const [spotifyTrack, setSpotifyTrack] = createSignal<string | null>(null);
  const [animeStatus, setAnimeStatus] = createSignal<{ title: string; episode: string; poster: string; url: string; } | null>(null);

  const u = () => (props.user ?? props.member?.user);

  const kickLive = useKickLive(() => u()?.id);

  // Member rows are virtualised/reused. We must ignore stale async responses.
  let activityToken = 0;

  const fetchActivity = async (userId: string, token: number) => {
    if (!userId) return;

    try {
      const steamRes = await liveFetch(`/api/steam/nowplaying/${userId}`);
      if (steamRes.ok) {
        const data = await steamRes.json();
        if (token === activityToken && u()?.id === userId) {
          setSteamGame(data?.isPlaying ? data?.game : null);
          setSteamAppIcon(
            data?.isPlaying ? (data?.iconUrl ?? data?.logoUrl ?? null) : null,
          );
        }
      } else {
        if (token === activityToken && u()?.id === userId) {
          setSteamGame(null);
          setSteamAppIcon(null);
        }
      }
    } catch {
      if (token === activityToken && u()?.id === userId) {
        setSteamGame(null);
        setSteamAppIcon(null);
      }
    }

    try {
      const spotifyRes = await liveFetch(`/api/spotify/nowplaying/${userId}`);
      if (spotifyRes.ok) {
        const data = await spotifyRes.json();
        if (token === activityToken && u()?.id === userId) {
          setSpotifyTrack(
            data?.isPlaying
              ? `Listening to ${data?.title} by ${data?.artist}`
              : null,
          );
        }
      } else {
        if (token === activityToken && u()?.id === userId) {
          setSpotifyTrack(null);
        }
      }
    } catch {
      if (token === activityToken && u()?.id === userId) {
        setSpotifyTrack(null);
      }
    }

    try {
      const animeRes = await liveFetch(`/api/anime/watching/${userId}`);
      if (animeRes.ok) {
        const data = await animeRes.json();
        if (token === activityToken && u()?.id === userId) {
          setAnimeStatus(data?.isWatching ? data : null);
        }
      } else {
        if (token === activityToken && u()?.id === userId) {
          setAnimeStatus(null);
        }
      }
    } catch {
      if (token === activityToken && u()?.id === userId) {
        setAnimeStatus(null);
      }
    }
  };

  let statusContainerRef: HTMLDivElement | undefined;
  let statusContentRef: HTMLDivElement | undefined;

  /**
   * A long status slides while hovered. Measured only then: doing it for every
   * row while the list was being built froze the page on slower computers.
   */
  const measureStatus = () => {
    if (!statusContainerRef || !statusContentRef) return;
    const over = statusContentRef.scrollWidth - statusContainerRef.offsetWidth;
    statusContainerRef.style.setProperty("--marquee-dist", over > 0 ? `-${over + 8}px` : "0px");
  };

  // IMPORTANT: Member rows are virtualised/reused. Reset and re-poll when the user changes.
  createEffect(() => {
    const user = u();
    const id = user?.id;
    const online = user?.online;

    activityToken++;
    const token = activityToken;

    setSteamGame(null);
    setSteamAppIcon(null);
    setSpotifyTrack(null);
    setAnimeStatus(null);

    if (!id || !online) {
      return;
    }

    const poll = () => fetchActivity(id, token);
    poll();

    const interval = setInterval(poll, 30000); // shared cache keeps repeats cheap
    onCleanup(() => clearInterval(interval));
  });

  const client = useClient();

  // screen sharing: "Watching YouTube" (from the shared window) or just "Streaming"
  createEffect(() => {
    const id = u()?.id;
    if (id) onCleanup(watchActivity(id));
  });
  const sharing = () => props.sharers.has(u()?.id ?? "");
  const streamStatus = () => {
    const id = u()?.id;
    if (!id) return null;
    const a = activityFor(id, client().user?.id);
    if (a) {
      const app = a.text;
      switch (a.kind) {
        case "watching":
          return t`Watching ${app}`;
        case "listening":
          return t`Listening to ${app}`;
        case "playing":
          return t`Playing ${app}`;
        default:
          return t`Streaming ${app}`;
      }
    }
    return sharing() ? t`Streaming` : null;
  };

  const activityStatus = () =>
    streamStatus() ||
    (u()?.online ? (steamGame() ? `Playing ${steamGame()}` : (animeStatus() ? `Watching ${animeStatus()?.title}${animeStatus()?.episode ? ` • Ep ${animeStatus()?.episode}` : ""}` : spotifyTrack())) : null);

  const playingIcon = () => {
    const id = u()?.id;
    const a = id ? activityFor(id, client().user?.id) : undefined;
    return a?.kind === "playing" ? gameIconFor(a.text) : undefined;
  };

  const activityIcon = () => {
    if (playingIcon()) {
      return (
        <img
          src={playingIcon()}
          width={14}
          height={14}
          style={{
            "object-fit": "cover",
            "border-radius": "4px",
            "flex-shrink": "0",
            border: "1px solid rgba(255,255,255,0.15)",
          }}
        />
      );
    }

    if (streamStatus()) {
      return (
        <span
          style={{
            width: "7px",
            height: "7px",
            "flex-shrink": "0",
            "border-radius": "50%",
            background: "#ef4444",
            "box-shadow": "0 0 0 2px rgba(239, 68, 68, 0.25)",
          }}
        />
      );
    }

    if (steamGame()) {
      return (
        <img
          src={steamAppIcon() ?? "/assets/socials/steam.svg"}
          width={14}
          height={14}
          style={{
            "object-fit": "cover",
            "border-radius": "4px",
            border: "1px solid rgba(255,255,255,0.15)",
          }}
        />
      );
    }

    if (animeStatus()) {
      return (
        <img
          src={animeStatus()?.poster}
          width={14}
          height={14}
          style={{
            "object-fit": "cover",
            "border-radius": "4px",
            border: "1px solid rgba(255,255,255,0.15)",
          }}
        />
      );
    }

    if (spotifyTrack()) {
      return (
        <img
          src="/assets/socials/spotify.svg"
          width={14}
          height={14}
          style={{
            "object-fit": "contain",
            "flex-shrink": "0",
            filter: "drop-shadow(0 0 1px rgba(0,0,0,0.2))",
          }}
        />
      );
    }

    return null;
  };

  const customStatus = () => (props.user ?? props.member?.user)?.status?.text;

  const presenceStatus = () =>
    (props.user ?? props.member?.user)?.statusMessage((s) =>
      s === "Online"
        ? t`Online`
        : s === "Busy"
          ? t`Busy`
          : s === "Focus"
            ? t`Focus`
            : s === "Idle"
              ? t`Idle`
              : t`Offline`,
    );

  const status = () => activityStatus() || customStatus() || presenceStatus();

  // people with Move Members can drag members onto voice channels
  const canDrag = () => !!props.member && canMoveMembers(props.member.server);
  const beingDragged = () => !!u() && draggedUser()?.id === u()!.id;

  return (
    <div
      draggable={canDrag()}
      onDragStart={(event) => {
        const who = u();
        if (!canDrag() || !who) return;
        startUserDrag(event, {
          id: who.id,
          serverId: props.member!.id.server,
          name: user().username,
          avatar: user().avatar,
        });
      }}
      onDragEnd={endUserDrag}
      style={{
        opacity: beingDragged() ? 0.4 : 1,
        transition: "opacity 0.15s ease",
        cursor: canDrag() ? "grab" : undefined,
      }}
      use:floating={floatingUserMenus(
        (props.user ?? props.member?.user)!,
        props.member,
      )}
    >
      <MemberRow data-offline={isOnline(props.user ?? props.member?.user) ? undefined : ""}>
        <Nameplate userId={(props.user ?? props.member?.user)?.id} dim />
        <Avatar
          src={user().avatar}
          frame={frameFor((props.user ?? props.member?.user)?.id)}
          size={34}
          holepunch="bottom-right"
          overlay={<UserStatus.Graphic status={(props.user ?? props.member?.user)?.presence} userId={(props.user ?? props.member?.user)?.id} />}
        />
        <NameStatusStack>
          <div class="name-row">
            {/* styled name fonts are wide: shrink the name to fit next to the tags */}
            <FitText style={{ "font-size": "15px", "line-height": "1.25", "font-weight": 600 }}>
              <Username
                username={user().username}
                colour={user().colour!}
                userId={(props.user ?? props.member?.user)?.id}
              />
            </FitText>
            <Show when={kickLive()}>
              <Tooltip placement="top" content={t`Live on Kick`}>
                <img src="/kick.svg" width={15} height={15} alt={t`Live on Kick`}
                  style={{display:"block","min-width":"15px"}} />
              </Tooltip>
            </Show>
            <Show when={(props.user ?? props.member?.user)?.bot}>
              <BotTag userId={(props.user ?? props.member?.user)?.id} />
            </Show>
            <GenesisIcon userId={(props.user ?? props.member?.user)?.id} size={14} />
            <ServerTag userId={(props.user ?? props.member?.user)?.id} />
          </div>
          <Show when={status()}>
            <Tooltip
              content={() => (
                <span style={{ display: "flex", "align-items": "center", gap: "6px" }}>
                  {activityIcon()}
                  <TextWithEmoji content={status()!} />
                </span>
              )}
              placement="top-start"
              aria={status()!}
            >
              <OverflowingText class={typography({ class: "_status" })}>
                <div
                  ref={statusContainerRef}
                  class="status-container"
                  onPointerEnter={measureStatus}
                >
                  <div ref={statusContentRef} class="status-content">
                    {activityIcon()}
                    <TextWithEmoji content={status()!} />
                  </div>
                </div>
              </OverflowingText>
            </Tooltip>
          </Show>
        </NameStatusStack>
      </MemberRow>
    </div>
  );
}
