import { For, Match, Show, Switch, createMemo, createResource, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import type { User } from "stoat.js";
import { styled } from "styled-system/jsx";

import { UserContextMenu } from "@revolt/app";
import { useClient } from "@revolt/client";
import { useState } from "@revolt/state";
import { fetchFriendSuggestions, activityFor, elapsedSince, frameFor } from "@revolt/common/lib/gangio";
import { gameIconFor } from "@revolt/common/lib/gameIcons";
import { useModals } from "@revolt/modal";
import { useVoice } from "@revolt/rtc";
import { useNavigate, useSearchParams } from "@revolt/routing";
import { Avatar, Header, NameGlow, UserStatus, main } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { ActiveNow } from "./ActivityFeed";
import { HeaderIcon } from "./common/CommonHeader";

type Tab = "online" | "all" | "pending" | "suggestions" | "blocked" | "add";
const TABS: Tab[] = ["online", "all", "pending", "suggestions", "blocked", "add"];

/**
 * Friends hub: your people, requests, adding friends and who's active now
 */
export function Friends() {
  const { t } = useLingui();
  const client = useClient();
  const [params] = useSearchParams();
  const [tab, setTab] = createSignal<Tab>(TABS.includes(params.tab as Tab) ? (params.tab as Tab) : "online");
  const [query, setQuery] = createSignal("");

  const dismissalKey = () => "gangio:suggestions:" + client().user?.id;
  const [dismissed, setDismissed] = createSignal(new Set<string>());
  try {
    const ids = JSON.parse(localStorage.getItem(dismissalKey()) ?? "[]");
    if (Array.isArray(ids)) setDismissed(new Set<string>(ids));
  } catch { /* Storage may be disabled. */ }

  function dismiss(id: string) {
    const ids = new Set(dismissed()).add(id);
    setDismissed(ids);
    try { localStorage.setItem(dismissalKey(), JSON.stringify([...ids])); } catch { /* Session only. */ }
  }

  const state = useState();
  const [candidates] = createResource(
    () => tab() === "suggestions" && state.auth.getSession()?.token,
    async token => {
      const current = client();
      const { ids } = await fetchFriendSuggestions(token).catch(() => ({ ids: [] as string[] }));
      const users: User[] = [];
      for (let i = 0; i < ids.length; i += 4) {
        if (client() !== current || tab() !== "suggestions") break;
        const batch = await Promise.all(ids.slice(i, i + 4).map(id => current.users.fetch(id).catch(() => undefined)));
        for (const user of batch) if (user) users.push(user);
      }
      return users;
    },
  );
  const suggestions = createMemo(() => (candidates() ?? []).filter(u =>
    !u.self && !u.bot && u.relationship === "None" && !dismissed().has(u.id)
  ));

  const lists = createMemo(() => {
    const all = client().users.toList();
    const byName = (a: User, b: User) => a.displayName.localeCompare(b.displayName);
    const friends = all.filter((u) => u.relationship === "Friend").sort(byName);
    return {
      friends,
      online: friends.filter((u) => u.online),
      incoming: all.filter((u) => u.relationship === "Incoming").sort(byName),
      outgoing: all.filter((u) => u.relationship === "Outgoing").sort(byName),
      blocked: all.filter((u) => u.relationship === "Blocked").sort(byName),
    };
  });

  const match = (u: User) => {
    const q = query().trim().toLocaleLowerCase();
    return !q || `${u.displayName} ${u.username}#${u.discriminator}`.toLocaleLowerCase().includes(q);
  };

  const shown = createMemo(() => {
    const l = lists();
    switch (tab()) {
      case "all":
        return [{ title: t`All friends`, users: l.friends.filter(match) }];
      case "pending":
        return [
          { title: t`Incoming`, users: l.incoming.filter(match) },
          { title: t`Sent`, users: l.outgoing.filter(match) },
        ];
      case "suggestions":
        return [{ title: t`Friend suggestions`, users: suggestions().filter(match) }];
      case "blocked":
        return [{ title: t`Blocked`, users: l.blocked.filter(match) }];
      default:
        return [{ title: t`Online`, users: l.online.filter(match) }];
    }
  });

  const tabs = () => [
    { id: "online" as const, label: t`Online`, count: 0 },
    { id: "all" as const, label: t`All`, count: 0 },
    { id: "pending" as const, label: t`Pending`, count: lists().incoming.length },
    { id: "suggestions" as const, label: t`Suggestions`, count: suggestions().length },
    { id: "blocked" as const, label: t`Blocked`, count: 0 },
  ];

  const pendingEmpty = () => tab() === "pending" && !shown().some((g) => g.users.length);

  return (
    <Base>
      <MainCol>
        <Header placement="primary">
          <HeaderIcon>
            <Symbol>group</Symbol>
          </HeaderIcon>
          <Trans>Friends</Trans>
          <Tabs>
            <i class="sep" />
            <For each={tabs()}>
              {(item) => (
                <button type="button" data-on={tab() === item.id ? "" : undefined} onClick={() => { setTab(item.id); setQuery(""); }}>
                  {item.label}
                  <Show when={item.count}>
                    <b>{item.count}</b>
                  </Show>
                </button>
              )}
            </For>
            <button type="button" class="add" data-on={tab() === "add" ? "" : undefined} onClick={() => setTab("add")}>
              <Symbol size={18}>person_add</Symbol>
              <Trans>Add Friend</Trans>
            </button>
          </Tabs>
        </Header>

        <main class={main()}>
          <Body>
            <Column use:scrollable>
            <Show when={tab() !== "add"} fallback={<AddFriend />}>
              <Search>
                <Symbol size={18}>search</Symbol>
                <input value={query()} onInput={(e) => setQuery(e.currentTarget.value)} placeholder={t`Search`} />
              </Search>
              <Show
                when={!pendingEmpty()}
                fallback={<Empty tab="pending" onAdd={() => setTab("add")} searching={!!query()} />}
              >
                <For each={shown()}>
                  {(group) => (
                    <Show when={group.users.length || shown().length === 1}>
                      <h4>
                        {group.title} — {group.users.length}
                      </h4>
                      <Show
                        when={group.users.length}
                        fallback={<Empty tab={tab()} onAdd={() => setTab("add")} searching={!!query()} />}
                      >
                        <div class="list">
                          <For each={group.users}>{(user) => <Person user={user} dismiss={tab() === "suggestions" ? () => dismiss(user.id) : undefined} />}</For>
                        </div>
                      </Show>
                    </Show>
                  )}
                </For>
              </Show>
            </Show>
          </Column>
        </Body>
      </main>
      </MainCol>
      <Side data-activity-panel="">
        <ActiveNow />
      </Side>
    </Base>
  );
}

/** Row for one person, with actions that fit their relationship */
function Person(props: { user: User; dismiss?: () => void }) {
  const { t } = useLingui();
  const client = useClient();
  const voice = useVoice();
  const navigate = useNavigate();
  const { openModal, showError } = useModals();

  const room = createMemo(() => {
    if (props.dismiss) return;
    const id = props.user.id;
    const ch = client().channels.find((c) => !!c.voiceParticipants?.has(id));
    if (!ch) return;
    const sharing = !!ch.voiceParticipants.get(id)?.isScreensharing();
    if (ch.server) return { sharing, text: `${ch.name} · ${ch.server.name}` };
    return { sharing, text: voice.channel()?.id === ch.id ? t`In a call with you` : t`In a call` };
  });

  const playingIcon = () => {
    const a = activityFor(props.user.id);
    return a?.kind === "playing" ? gameIconFor(a.text) : undefined;
  };

  const line = () => {
    const r = room();
    if (r) return r.sharing ? `${t`Streaming`} · ${r.text}` : r.text;
    const activity = activityFor(props.user.id);
    if (activity?.text) return activity.kind === "playing" && activity.since ? `${activity.text} · ${elapsedSince(activity.since)}` : activity.text;
    if (props.user.relationship === "Incoming") return t`Wants to be your friend`;
    if (props.user.relationship === "Outgoing") return t`Request sent`;
    return props.user.status?.text ?? `${props.user.username}#${props.user.discriminator}`;
  };

  const run = (fn: () => Promise<unknown>) => () => {
    fn().catch(showError);
  };

  const message = async () => {
    const dm = await props.user.openDM();
    navigate(`/channel/${dm.id}`);
  };

  return (
    <div style={{ display: "contents" }} use:floating={{ contextMenu: () => <UserContextMenu user={props.user} /> }}>
    <Row
      onClick={() => openModal({ type: "user_profile", user: props.user })}
    >
      <Avatar
        size={40}
        src={props.user.animatedAvatarURL}
        frame={frameFor(props.user.id) ?? undefined}
        holepunch={props.user.relationship === "Friend" ? "bottom-right" : "none"}
        overlay={
          <Show when={props.user.relationship === "Friend"}>
            <UserStatus.Graphic status={props.user.presence} userId={props.user?.id} />
          </Show>
        }
      />
      <div class="who">
        <strong>
          <NameGlow userId={props.user.id}>{props.user.displayName}</NameGlow>
          <span class="tag">
            {props.user.username}#{props.user.discriminator}
          </span>
        </strong>
        <small data-live={room() ? "" : undefined}>
          <Show when={room()}>
            <Symbol size={13}>{room()!.sharing ? "screen_share" : "headset_mic"}</Symbol>
          </Show>
          <Show when={!room() && playingIcon()}>
            <img src={playingIcon()} alt="" width={14} height={14} style={{ "border-radius": "4px", "vertical-align": "-3px", "margin-right": "5px" }} />
          </Show>
          {line()}
        </small>
      </div>
      <div class="actions" onClick={(e) => e.stopPropagation()}>
        <Switch>
          <Match when={props.dismiss && props.user.relationship === "None"}>
            <IconAction data-tone="green" aria-label={t`Add friend`} title={t`Add friend`} onClick={run(() => props.user.addFriend())}>
              <Symbol size={20}>person_add</Symbol>
            </IconAction>
            <IconAction aria-label={t`Dismiss`} title={t`Dismiss`} onClick={() => props.dismiss?.()}>
              <Symbol size={20}>close</Symbol>
            </IconAction>
          </Match>
          <Match when={props.user.relationship === "Friend"}>
            <IconAction title={t`Message`} onClick={run(message)}>
              <Symbol size={20}>chat_bubble</Symbol>
            </IconAction>
            <span style={{ display: "inline-flex" }} use:floating={{ contextMenu: () => <UserContextMenu user={props.user} />, contextMenuHandler: "click" }}>
            <IconAction
              title={t`More`}
            >
              <Symbol size={20}>more_vert</Symbol>
            </IconAction>
            </span>
          </Match>
          <Match when={props.user.relationship === "Incoming"}>
            <IconAction data-tone="green" title={t`Accept`} onClick={run(() => props.user.addFriend())}>
              <Symbol size={20}>check</Symbol>
            </IconAction>
            <IconAction data-tone="red" title={t`Decline`} onClick={run(() => props.user.removeFriend())}>
              <Symbol size={20}>close</Symbol>
            </IconAction>
          </Match>
          <Match when={props.user.relationship === "Outgoing"}>
            <IconAction data-tone="red" title={t`Cancel request`} onClick={run(() => props.user.removeFriend())}>
              <Symbol size={20}>close</Symbol>
            </IconAction>
          </Match>
          <Match when={props.user.relationship === "Blocked"}>
            <TextAction onClick={run(() => props.user.unblockUser())}>
              <Trans>Unblock</Trans>
            </TextAction>
          </Match>
        </Switch>
      </div>
    </Row>
    </div>
  );
}

/** Add a friend by name#tag, right on the page */
function AddFriend() {
  const { t } = useLingui();
  const client = useClient();
  const navigate = useNavigate();
  const { openModal } = useModals();
  const [name, setName] = createSignal("");
  const [busy, setBusy] = createSignal(false);
  const [result, setResult] = createSignal<{ ok: boolean; text: string }>();
  const me = () => client().user!;

  async function send(e: Event) {
    e.preventDefault();
    const username = name().trim();
    if (!username || busy()) return;
    setBusy(true);
    setResult(undefined);
    try {
      await client().api.post("/users/friend", { username });
      setResult({ ok: true, text: t`Friend request sent to ${username}!` });
      setName("");
    } catch (err) {
      const raw = typeof err === "string" ? err : JSON.stringify(err ?? "");
      setResult({
        ok: false,
        text: raw.includes("AlreadyFriends")
          ? t`You're already friends.`
          : raw.includes("AlreadySentRequest")
            ? t`You already sent them a request.`
            : raw.includes("NotFound")
              ? t`Hmm, we couldn't find that person. Check the spelling and the #tag.`
              : t`Couldn't send the request. Try again.`,
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <AddBase>
      <h2>
        <Trans>Add a friend</Trans>
      </h2>
      <p>
        <Trans>Type their username and #tag. Capitals matter.</Trans>
      </p>
      <form onSubmit={send} data-state={result() ? (result()!.ok ? "ok" : "bad") : undefined}>
        <Symbol size={20}>alternate_email</Symbol>
        <input
          autofocus
          value={name()}
          onInput={(e) => {
            setName(e.currentTarget.value);
            setResult(undefined);
          }}
          placeholder={t`username#1234`}
          spellcheck={false}
          autocomplete="off"
        />
        <button type="submit" disabled={!name().trim() || busy()}>
          <Trans>Send request</Trans>
        </button>
      </form>
      <Show when={result()}>{(r) => <div class={r().ok ? "ok" : "bad"}>{r().text}</div>}</Show>
      <div class="tag">
        <Trans>Your tag:</Trans>
        <button
          type="button"
          title={t`Copy`}
          onClick={() => navigator.clipboard.writeText(`${me().username}#${me().discriminator}`)}
        >
          {me().username}#{me().discriminator}
          <Symbol size={14}>content_copy</Symbol>
        </button>
      </div>

      <h3>
        <Trans>Other ways to find your people</Trans>
      </h3>
      <div class="ways">
        <button type="button" onClick={() => navigate("/discover")}>
          <span class="ico" data-tone="green">
            <Symbol size={22}>explore</Symbol>
          </span>
          <span>
            <strong>
              <Trans>Discover servers</Trans>
            </strong>
            <small>
              <Trans>Gaming, music, anime and more</Trans>
            </small>
          </span>
          <Symbol size={20}>chevron_right</Symbol>
        </button>
        <button
          type="button"
          onClick={() => openModal({ type: "settings", config: "user", context: { page: "referrals" } })}
        >
          <span class="ico" data-tone="amber">
            <Symbol size={22}>redeem</Symbol>
          </span>
          <span>
            <strong>
              <Trans>Invite your friends</Trans>
            </strong>
            <small>
              <Trans>Earn Gang Coins when they join</Trans>
            </small>
          </span>
          <Symbol size={20}>chevron_right</Symbol>
        </button>
      </div>
    </AddBase>
  );
}

function Empty(props: { tab: Tab; searching: boolean; onAdd: () => void }) {
  const icon = () =>
    props.searching ? "search_off" : props.tab === "blocked" ? "shield" : props.tab === "pending" ? "mark_email_read" : "group";
  return (
    <EmptyBase>
      <Symbol size={40}>{icon()}</Symbol>
      <strong>
        <Switch fallback={<Trans>No one's around right now.</Trans>}>
          <Match when={props.searching}>
            <Trans>Nobody matches that search.</Trans>
          </Match>
          <Match when={props.tab === "pending"}>
            <Trans>No pending requests.</Trans>
          </Match>
          <Match when={props.tab === "suggestions"}>
            <Trans>No friend suggestions right now.</Trans>
          </Match>
          <Match when={props.tab === "blocked"}>
            <Trans>You haven't blocked anyone.</Trans>
          </Match>
          <Match when={props.tab === "all"}>
            <Trans>No friends yet.</Trans>
          </Match>
        </Switch>
      </strong>
      <Show when={props.tab !== "blocked" && !props.searching}>
        <button type="button" onClick={props.onAdd}>
          <Symbol size={18}>person_add</Symbol>
          <Trans>Add a friend</Trans>
        </button>
      </Show>
    </EmptyBase>
  );
}

const Base = styled("div", {
  base: { width: "100%", display: "flex", flexDirection: "row", minHeight: 0 },
});

const MainCol = styled("div", {
  base: { flex: 1, minWidth: 0, display: "flex", flexDirection: "column", minHeight: 0 },
});

const Tabs = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "4px",
    marginLeft: "8px",
    minWidth: 0,
    overflowX: "auto",
    scrollbarWidth: "none",
    "& .sep": { flexShrink: 0, width: "4px", height: "4px", margin: "0 8px", borderRadius: "50%", background: "var(--md-sys-color-outline)" },
    "& button": {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      height: "32px",
      padding: "0 12px",
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "14px",
      fontWeight: 700,
      whiteSpace: "nowrap",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "transparent",
      transition: "background 0.12s, color 0.12s",
      _hover: { color: "var(--md-sys-color-on-surface)", background: "color-mix(in srgb, var(--md-sys-color-on-surface) 7%, transparent)" },
    },
    "& button[data-on]": {
      color: "var(--md-sys-color-on-surface)",
      background: "color-mix(in srgb, var(--md-sys-color-on-surface) 11%, transparent)",
    },
    "& button b": {
      minWidth: "18px",
      height: "18px",
      padding: "0 5px",
      display: "grid",
      placeItems: "center",
      borderRadius: "999px",
      fontSize: "11px",
      fontWeight: 900,
      color: "#fff",
      background: "#ef4444",
    },
    "& button.add": {
      marginLeft: "6px",
      color: "#fff",
      background: "#10b981",
      _hover: { color: "#fff", filter: "brightness(1.08)", background: "#10b981" },
    },
    "& button.add[data-on]": { color: "#10b981", background: "color-mix(in srgb, #10b981 14%, transparent)" },
  },
});

const Body = styled("div", {
  base: { display: "flex", flex: 1, minHeight: 0 },
});

const Column = styled("div", {
  base: {
    flex: 1,
    minWidth: 0,
    minHeight: 0,
    overflowY: "auto",
    padding: "16px 20px 40px",
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    "& h4": {
      margin: "10px 6px 2px",
      fontSize: "11.5px",
      fontWeight: 800,
      letterSpacing: "0.06em",
      textTransform: "uppercase",
      color: "var(--md-sys-color-outline)",
    },
    "& .list": { display: "flex", flexDirection: "column" },
  },
});

const Side = styled("aside", {
  base: {
    width: "340px",
    flexShrink: 0,
    padding: "16px",
    overflowY: "auto",
    borderLeft: "1px solid var(--md-sys-color-outline-variant)",
    "@media (max-width: 1100px)": { display: "none" },
  },
});

const Search = styled("label", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    flexShrink: 0,
    height: "40px",
    padding: "0 12px",
    borderRadius: "12px",
    color: "var(--md-sys-color-on-surface-variant)",
    background: "var(--md-sys-color-surface-container-high)",
    "&:focus-within": { boxShadow: "inset 0 0 0 2px var(--md-sys-color-primary)" },
    "& input": {
      flex: 1,
      minWidth: 0,
      border: "none",
      outline: "none",
      background: "transparent",
      font: "inherit",
      fontSize: "14px",
      color: "var(--md-sys-color-on-surface)",
    },
  },
});

const Row = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    padding: "10px",
    borderRadius: "14px",
    cursor: "pointer",
    transition: "background 0.12s",
    _hover: { background: "color-mix(in srgb, var(--md-sys-color-on-surface) 6%, transparent)" },
    "& .who": { flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "2px" },
    "& .who strong": {
      display: "flex",
      alignItems: "baseline",
      gap: "6px",
      minWidth: 0,
      fontSize: "15px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface)",
      overflow: "hidden",
      whiteSpace: "nowrap",
      textOverflow: "ellipsis",
    },
    "& .who strong .tag": {
      fontSize: "12.5px",
      fontWeight: 500,
      color: "var(--md-sys-color-on-surface-variant)",
      opacity: 0,
      transition: "opacity 0.12s",
    },
    "&:hover .who strong .tag": { opacity: 1 },
    "& .who small": {
      display: "flex",
      alignItems: "center",
      gap: "4px",
      fontSize: "12.5px",
      color: "var(--md-sys-color-on-surface-variant)",
      overflow: "hidden",
      whiteSpace: "nowrap",
      textOverflow: "ellipsis",
    },
    "& .who small[data-live]": { color: "var(--md-sys-color-primary)", fontWeight: 600 },
    "& .actions": { display: "flex", gap: "8px", flexShrink: 0 },
  },
});

const IconAction = styled("button", {
  base: {
    display: "grid",
    placeItems: "center",
    width: "36px",
    height: "36px",
    border: "none",
    borderRadius: "50%",
    cursor: "pointer",
    color: "var(--md-sys-color-on-surface-variant)",
    background: "var(--md-sys-color-surface-container-high)",
    transition: "color 0.12s, background 0.12s",
    _hover: { color: "var(--md-sys-color-on-surface)", background: "var(--md-sys-color-surface-container-highest)" },
    "&[data-tone=green]:hover": { color: "#10b981" },
    "&[data-tone=red]:hover": { color: "#ef4444" },
  },
});

const TextAction = styled("button", {
  base: {
    height: "32px",
    padding: "0 14px",
    border: "none",
    borderRadius: "10px",
    cursor: "pointer",
    font: "inherit",
    fontSize: "13px",
    fontWeight: 800,
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container-high)",
    _hover: { background: "var(--md-sys-color-surface-container-highest)" },
  },
});

const AddBase = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    maxWidth: "640px",
    paddingTop: "8px",
    animation: "gangioFadeUp 0.25s ease-out both",
    "& h2": { margin: 0, fontSize: "20px", fontWeight: 900 },
    "& > p": { margin: 0, fontSize: "13.5px", color: "var(--md-sys-color-on-surface-variant)" },
    "& form": {
      display: "flex",
      alignItems: "center",
      gap: "10px",
      height: "54px",
      padding: "0 8px 0 14px",
      borderRadius: "14px",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "var(--md-sys-color-surface-container-high)",
      boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
      "&:focus-within": { boxShadow: "inset 0 0 0 2px var(--md-sys-color-primary)" },
      "&[data-state=ok]": { boxShadow: "inset 0 0 0 2px #10b981" },
      "&[data-state=bad]": { boxShadow: "inset 0 0 0 2px #ef4444" },
    },
    "& form input": {
      flex: 1,
      minWidth: 0,
      border: "none",
      outline: "none",
      background: "transparent",
      font: "inherit",
      fontSize: "15px",
      fontWeight: 600,
      color: "var(--md-sys-color-on-surface)",
    },
    "& form button": {
      height: "38px",
      padding: "0 16px",
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "13.5px",
      fontWeight: 800,
      color: "var(--md-sys-color-on-primary)",
      background: "var(--md-sys-color-primary)",
      _disabled: { opacity: 0.45, cursor: "default" },
    },
    "& .ok": { fontSize: "13px", fontWeight: 600, color: "#10b981" },
    "& .bad": { fontSize: "13px", fontWeight: 600, color: "#ef4444" },
    "& .tag": { display: "flex", alignItems: "center", gap: "8px", fontSize: "12.5px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .tag button": {
      display: "inline-flex",
      alignItems: "center",
      gap: "4px",
      padding: "3px 8px",
      border: "none",
      borderRadius: "8px",
      cursor: "pointer",
      font: "inherit",
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-high)",
    },
    "& h3": {
      margin: "26px 0 0",
      paddingTop: "22px",
      borderTop: "1px solid var(--md-sys-color-outline-variant)",
      fontSize: "16px",
      fontWeight: 900,
    },
    "& .ways": { display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" },
    "& .ways button": {
      display: "flex",
      alignItems: "center",
      gap: "12px",
      padding: "14px",
      border: "none",
      borderRadius: "16px",
      cursor: "pointer",
      font: "inherit",
      textAlign: "left",
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container)",
      transition: "transform 0.15s",
      _hover: { transform: "translateY(-2px)" },
    },
    "& .ways button > span:nth-child(2)": { flex: 1, display: "flex", flexDirection: "column", gap: "2px" },
    "& .ways strong": { fontSize: "14px" },
    "& .ways small": { fontSize: "12px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .ico": { display: "grid", placeItems: "center", width: "42px", height: "42px", borderRadius: "12px" },
    "& span.ico": { color: "var(--md-sys-color-primary)", background: "color-mix(in srgb, var(--md-sys-color-primary) 14%, transparent)" },
    "@media (max-width: 700px)": { "& .ways": { gridTemplateColumns: "1fr" } },
  },
});

const EmptyBase = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "10px",
    padding: "56px 16px",
    textAlign: "center",
    color: "var(--md-sys-color-on-surface-variant)",
    "& strong": { fontSize: "15px", color: "var(--md-sys-color-on-surface)" },
    "& button": {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      height: "36px",
      padding: "0 14px",
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "13px",
      fontWeight: 800,
      color: "var(--md-sys-color-on-primary)",
      background: "var(--md-sys-color-primary)",
    },
  },
});
