import {
  For,
  Match,
  Show,
  Switch,
  createEffect,
  createMemo,
  createSignal,
  on,
  onCleanup,
} from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { useClient } from "@revolt/client";
import { useInfiniteQuery } from "@tanstack/solid-query";

import { API, Channel, type Message as ChatMessage } from "stoat.js";
import { css } from "styled-system/css";
import { styled } from "styled-system/jsx";
import type { SearchQuery } from "./searchFilters";

import { Message } from "@revolt/app";
import { useNavigate } from "@revolt/routing";
import { CircularProgress } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import {
  ActionButton,
  Actions,
  Body,
  Card,
  Center,
  CloseButton,
  Empty,
  EmptyIcon,
  EmptyText,
  EmptyTitle,
  Header,
  HeaderIcon,
  List,
  Panel,
  Sub,
  Title,
} from "./SidebarParts";

type Sort = NonNullable<API.DataMessageSearch["sort"]>;

/**
 * Message search sidebar
 */
export function TextSearchSidebar(props: {
  channel: Channel;
  query: SearchQuery;
  onClose: () => void;
}) {
  const { t } = useLingui();
  const navigate = useNavigate();
  const [sort, setSort] = createSignal<Sort>(props.query.sort ?? "Latest");

  const [selection, selectChannel] = createSignal({ origin: "", id: "" });
  const targets = createMemo(() => [
    props.channel,
    ...(props.channel.server?.channels ?? []).filter(
      (c) =>
        c.id !== props.channel.id &&
        c.type === "TextChannel" &&
        c.havePermission("ViewChannel", "ReadMessageHistory"),
    ),
  ]);
  const origin = () => props.channel.id + ":" + (props.query.scope ?? "current");
  const scope = createMemo(() =>
    selection().origin === origin()
      ? (targets().find((c) => c.id === selection().id) ?? props.channel)
      : props.channel,
  );

  const client = useClient();
  const selected = () => selection().origin === origin() ? selection().id : "";
  const mode = () => selected() || props.query.scope || "current";
  const wide = () => ["servers","open","dms","all","mixed","notes"].includes(mode());
  const wholeServer = () => !!props.channel.server && mode() === "server";
  const sources = createMemo(() => {
    const list: Channel[] = [];
    if (!wide()) return targets();
    const seen = new Set<string>();
    for (const c of client().channels.toList()) {
      if (mode() === "notes") {
        if (c.type === "SavedMessages") list.push(c);
      } else if (c.type === "TextChannel" && c.serverId && ["all","servers","mixed"].includes(mode())) {
        if (!c.havePermission("ViewChannel","ReadMessageHistory")) continue;
        if (!props.query.in && seen.has(c.serverId)) continue;
        seen.add(c.serverId);
        list.push(c);
      } else if ((c.type === "DirectMessage" || c.type === "Group") &&
        (["all","dms"].includes(mode()) || (["open","mixed"].includes(mode()) && (c.active || c.type === "Group")))) list.push(c);
    }
    return list;
  });
  const memberIds = (name?: string) => {
    if (!name) return undefined;
    if (/^[0-9a-z]{26}$/i.test(name)) return [name.toUpperCase()];
    const server = wide() ? undefined : props.channel.server;
    const matches = (n?: string | null) => n?.toLowerCase().startsWith(name);
    const ids = server
      ? client()
          .serverMembers.filter(
            (m) =>
              m.id.server === server.id &&
              [m.user?.username, m.user?.displayName, m.nickname].some(matches),
          )
          .map((m) => m.id.user)
      : client()
          .users.filter((user) =>
            [user.username, user.displayName].some(matches),
          )
          .map((u) => u.id);
    if (!ids.length || ids.length > 100)
      throw new Error(t`Choose a more specific username or use a user ID.`);
    return ids;
  };
  const query = useInfiniteQuery(() => {
    const { from, mentions, in: channelName, scope: _scope, exclude, hostname, kind, ...params } = props.query;
    const broad = wide();
    const list = channelName ? sources().filter(c => c.name?.toLowerCase() === channelName || c.id.toLowerCase() === channelName)
      : broad ? sources() : [scope()];
    const server = !channelName && (wholeServer() || broad);
    const order = sort();
    const matches = (message: ChatMessage) => {
      const body = message.content ?? "";
      if (exclude?.some(term => body.toLowerCase().includes(term))) return false;
      if (hostname && !body.match(/https?:\/\/[^\s<>]+/gi)?.some(link => {
        try {
          const host = new URL(link).hostname;
          return host === hostname || host.endsWith("." + hostname);
        } catch { return false; }
      })) return false;
      if (kind === "poll") return body.startsWith("gangio:poll/");
      if (kind === "forward") return body.startsWith("gangio:fwd/");
      if (kind === "sticker") return body.startsWith("gangio:sticker/") ||
        !!message.attachments?.some(file => /^sticker[._-]/i.test(file.filename ?? ""));
      return true;
    };
    return {
      queryKey: ["message-search", client().user?.id, mode(), list.map(c => c.id), props.query, order],
      initialPageParam: list.map(c => ({ id: c.id, cursor: "" })),
      retry: false, gcTime: 0, refetchOnWindowFocus: false,
      queryFn: async ({ pageParam, signal }) => {
        if (!list.length) throw new Error(t`No accessible conversations in this scope.`);
        if (!broad && list[0].server && [from,mentions].some(n => n && !/^[0-9a-z]{26}$/i.test(n)))
          await list[0].server!.syncMembers();
        const authors = memberIds(from), mentioned = memberIds(mentions);
        // Page across sources in small batches. Each request uses the normal permission-checked search endpoint.
        const next = pageParam.slice(4);
        const pages = await Promise.all(pageParam.slice(0,4).map(async ({id,cursor}) => {
          const dest = client().channels.get(id);
          if (!dest || signal.aborted || (dest.server && !dest.havePermission("ViewChannel","ReadMessageHistory"))) return [];
          const request = {
            ...params, limit: 50, sort: order, server_scope: server && !!dest.server,
            authors, mentions: mentioned,
            ...(cursor ? order === "Oldest" ? {after: cursor} : {before: cursor} : {}),
          };
          const {messages} = await dest.searchWithUsers(request);
          const last = messages.at(-1)?.id;
          if (messages.length === 50 && last && last !== cursor) next.push({id,cursor:last});
          return messages.filter(matches);
        }));
        return { messages: pages.flat(), next };
      },
      getNextPageParam: page => page.next.length ? page.next : undefined,
    };
  });

  const results = createMemo(() => {
    const messages = query.data?.pages.flatMap(p => p.messages) ?? [];
    const unique = [...new Map(messages.map(m => [m.id,m])).values()];
    return sort() === "Relevance" ? unique : unique.sort((a,b) => sort() === "Latest" ? b.id.localeCompare(a.id) : a.id.localeCompare(b.id));
  });

  const resultsLabel = () => {
    const count = results().length;
    const text =
      props.query.query ??
      props.query.from ??
      props.query.mentions ??
      props.query.filename ??
      props.query.has ??
      "";
    if (!text) return t`${count} messages`;
    return t`${count} for “${text}”`;
  };

  // Highlight the typed words inside the results (CSS Custom Highlight API:
  // paints the matches without touching the rendered messages)
  let list: HTMLDivElement | undefined;
  const supported = typeof CSS !== "undefined" && "highlights" in CSS;

  function paint() {
    if (!supported || !list) return;
    const words = (props.query.query ?? "")
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length > 0);
    const ranges: Range[] = [];
    if (words.length) {
      const walker = document.createTreeWalker(list, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const text = node.textContent?.toLowerCase() ?? "";
        for (const word of words) {
          let at = text.indexOf(word);
          while (at !== -1) {
            const range = new Range();
            range.setStart(node, at);
            range.setEnd(node, at + word.length);
            ranges.push(range);
            at = text.indexOf(word, at + word.length);
          }
        }
      }
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const registry = (CSS as any).highlights as Map<string, unknown>;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    registry.set("gangio-search", new (window as any).Highlight(...ranges));
  }

  createEffect(
    on([() => query.data, () => props.query.query], () =>
      requestAnimationFrame(() => requestAnimationFrame(paint)),
    ),
  );

  // messages render markdown/embeds lazily: repaint when the list changes
  let observer: MutationObserver | undefined;
  function attachList(el: HTMLDivElement) {
    list = el;
    observer?.disconnect();
    observer = new MutationObserver(() => requestAnimationFrame(paint));
    observer.observe(el, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    requestAnimationFrame(paint);
  }
  onCleanup(() => observer?.disconnect());

  onCleanup(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    if (supported) (CSS as any).highlights.delete("gangio-search");
  });

  const SORTS: { value: Sort; label: () => string }[] = [
    { value: "Relevance", label: () => t`Best match` },
    { value: "Latest", label: () => t`Newest` },
    { value: "Oldest", label: () => t`Oldest` },
  ];

  return (
    <Panel>
      <Header>
        <HeaderIcon>
          <Symbol size={20}>search</Symbol>
        </HeaderIcon>
        <div class={css({ flexGrow: 1, minWidth: 0 })}>
          <Title>
            <Trans>Search results</Trans>
          </Title>
          <Sub
            class={css({
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            })}
          >
            <Show when={query.data} fallback={<Trans>Searching…</Trans>}>
              {resultsLabel()}
            </Show>
          </Sub>
        </div>
        <CloseButton onClick={props.onClose} aria-label={t`Close`}>
          <Symbol size={18}>close</Symbol>
        </CloseButton>
      </Header>

      <Progress data-active={query.isFetching ? "" : undefined} />

      <Show when={!props.query.in}>
        <label
          style={{
            display: "flex",
            "align-items": "center",
            gap: "10px",
            padding: "10px 16px 0",
            "font-size": "13px",
          }}
        >
          <Trans>Search in</Trans>
          <select
            style={{
              flex: 1,
              "min-width": "0",
              padding: "7px",
              background: "var(--md-sys-color-surface-container-high)",
              color: "inherit",
              "border-radius": "8px",
            }}
            onChange={(e) =>
              selectChannel({
                origin: origin(),
                id: e.currentTarget.value,
              })
            }
          >
            <Show when={props.channel.server}><option value="server" selected={wholeServer()}>{t`This server`}</option></Show>
            <option value="servers" selected={mode()==="servers"}>{t`All servers`}</option>
            <option value="dms" selected={mode()==="dms"}>{t`All direct messages`}</option>
            <option value="open" selected={mode()==="open"}>{t`Open direct messages`}</option>
            <option value="mixed" selected={mode()==="mixed"}>{t`Servers and open DMs`}</option>
            <option value="all" selected={mode()==="all"}>{t`Servers and all DMs`}</option>
            <option value="notes" selected={mode()==="notes"}>{t`Saved Notes`}</option>
            <For each={targets()}>
              {(c) => (
                <option
                  value={c.id}
                  selected={!wide() && !wholeServer() && scope().id === c.id}
                >
                  {c.name ?? c.recipient?.displayName ?? t`This conversation`}
                </option>
              )}
            </For>
          </select>
        </label>
      </Show>
      <Chips>
        <For each={SORTS}>
          {(item) => (
            <Chip
              data-active={sort() === item.value ? "" : undefined}
              onClick={() => setSort(item.value)}
            >
              {item.label()}
            </Chip>
          )}
        </For>
      </Chips>

      <Switch>
        <Match when={query.isError}>
          <Center>
            {query.error?.message ?? t`Search failed`}
            <button onClick={() => query.refetch()}><Trans>Retry</Trans></button>
          </Center>
        </Match>
        <Match when={query.isPending}>
          <Center>
            <CircularProgress />
          </Center>
        </Match>
        <Match when={query.data && !results().length && !query.hasNextPage}>
          <Empty>
            <EmptyIcon>
              <Symbol size={26}>search_off</Symbol>
            </EmptyIcon>
            <EmptyTitle>
              <Trans>No messages found</Trans>
            </EmptyTitle>
            <EmptyText>
              <Trans>Try a different word, or check the spelling.</Trans>
            </EmptyText>
          </Empty>
        </Match>
        <Match when={query.data}>
          <List ref={attachList} class={highlightStyle}>
            <For each={results()}>
              {(message) => (
                <Card>
                  <Show when={wide() || wholeServer() || props.query.in}>
                    <small style={{ padding: "8px 12px" }}>
                      {message.channel?.server?.name} · {message.channel?.name ?? message.channel?.recipient?.displayName ?? t`Saved Notes`}
                    </small>
                  </Show>
                  <Body>
                    <Message message={message} isLink />
                  </Body>
                  <Actions>
                    <ActionButton onClick={() => navigate(message.path)}>
                      <Symbol size={16}>arrow_outward</Symbol>
                      <Trans>Jump</Trans>
                    </ActionButton>
                  </Actions>
                </Card>
              )}
            </For>
            <Show when={query.hasNextPage}>
              <ActionButton
                disabled={query.isFetchingNextPage}
                onClick={() => void query.fetchNextPage()}
              >
                {wide() ? t`Search more conversations` : t`Load more`}
              </ActionButton>
            </Show>
          </List>
        </Match>
      </Switch>
    </Panel>
  );
}

const Chips = styled("div", {
  base: {
    display: "flex",
    gap: "6px",
    padding: "0 4px 2px var(--gap-md)",
  },
});

const Chip = styled("button", {
  base: {
    padding: "5px 12px",
    borderRadius: "999px",
    border: "none",
    cursor: "pointer",
    fontSize: "12.5px",
    fontWeight: 700,
    color: "var(--md-sys-color-on-surface-variant)",
    background:
      "color-mix(in srgb, var(--md-sys-color-on-surface) 6%, transparent)",
    "&:hover": {
      color: "var(--md-sys-color-on-surface)",
      background:
        "color-mix(in srgb, var(--md-sys-color-on-surface) 12%, transparent)",
    },
    "&[data-active]": {
      color: "var(--md-sys-color-on-primary-container)",
      background: "var(--md-sys-color-primary-container)",
    },
  },
});

/** Thin bar under the header while a search is in flight */
const Progress = styled("div", {
  base: {
    height: "2px",
    margin: "0 4px 0 var(--gap-md)",
    borderRadius: "2px",
    opacity: 0,
    background: "var(--md-sys-color-primary)",
    transition: "opacity 200ms",
    "&[data-active]": { opacity: 0.7 },
  },
});

/** Colour for the highlighted matches */
const highlightStyle = css({
  "& ::highlight(gangio-search)": {
    backgroundColor:
      "color-mix(in srgb, var(--md-sys-color-primary) 38%, transparent)",
    color: "var(--md-sys-color-on-surface)",
  },
});
