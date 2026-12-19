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

import { API, Channel } from "stoat.js";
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
  const scope = createMemo(() =>
    selection().origin === props.channel.id
      ? (targets().find((c) => c.id === selection().id) ?? props.channel)
      : props.channel,
  );

  const client = useClient();
  const wholeServer = () =>
    !!props.channel.server &&
    selection().origin === props.channel.id &&
    selection().id === "*";
  const memberIds = (name?: string) => {
    if (!name) return undefined;
    if (/^[0-9a-z]{26}$/i.test(name)) return [name.toUpperCase()];
    const server = props.channel.server;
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
      throw new Error("Choose a more specific username or use a user ID.");
    return ids;
  };
  const query = useInfiniteQuery(() => {
    const { from, mentions, in: channelName, ...params } = props.query;
    const dest = channelName
      ? targets().find(
          (c) =>
            c.name?.toLowerCase() === channelName ||
            c.id.toLowerCase() === channelName,
        )
      : scope();
    const server = !channelName && wholeServer();
    const order = sort();
    return {
      queryKey: [
        "message-search",
        client().user?.id,
        dest?.id,
        server,
        props.query,
        order,
        server && targets().map((c) => c.id),
      ],
      initialPageParam: "",
      retry: false,
      gcTime: 0,
      refetchOnWindowFocus: false,
      queryFn: async ({ pageParam }) => {
        if (!dest) throw new Error("No accessible channel with that name.");
        if (
          dest.server &&
          [from, mentions].some((name) => name && !/^[0-9a-z]{26}$/i.test(name))
        ) {
          await dest.server.syncMembers();
        }
        const request = {
          ...params,
          limit: 50,
          sort: order,
          server_scope: server,
          authors: memberIds(from),
          mentions: memberIds(mentions),
          ...(pageParam
            ? order === "Oldest"
              ? { after: pageParam }
              : { before: pageParam }
            : {}),
        };
        return (await dest.searchWithUsers(request)).messages;
      },
      getNextPageParam: (page) =>
        page.length === 50 ? page[49].id : undefined,
    };
  });
  const results = createMemo(() => query.data?.pages.flat() ?? []);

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

      <Show when={targets().length > 1 && !props.query.in}>
        <label
          style={{
            display: "flex",
            "align-items": "center",
            gap: "10px",
            padding: "10px 16px 0",
            "font-size": "13px",
          }}
        >
          Search in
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
                origin: props.channel.id,
                id: e.currentTarget.value,
              })
            }
          >
            <option value="*" selected={wholeServer()}>
              This server
            </option>
            <For each={targets()}>
              {(c) => (
                <option
                  value={c.id}
                  selected={!wholeServer() && scope().id === c.id}
                >
                  #{c.name}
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
            {query.error?.message ?? "Search failed"}
            <button onClick={() => query.refetch()}>Retry</button>
          </Center>
        </Match>
        <Match when={query.isPending}>
          <Center>
            <CircularProgress />
          </Center>
        </Match>
        <Match when={query.data && !results().length}>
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
                  <Show when={wholeServer() || props.query.in}>
                    <small style={{ padding: "8px 12px" }}>
                      #{message.channel?.name}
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
                Load more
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
