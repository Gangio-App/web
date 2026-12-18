import {
  For,
  Match,
  Show,
  Switch,
  createEffect,
  createSignal,
  createMemo,
  on,
  onCleanup,
} from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { useQuery } from "@tanstack/solid-query";
import type { Message as StoatMessage } from "stoat.js";

import type { SearchQuery } from "./searchFilters";
import { API, Channel } from "stoat.js";
import { css } from "styled-system/css";
import { styled } from "styled-system/jsx";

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

/** Filters the server can't do, applied to the results */
function matchesExtra(message: StoatMessage, from?: string, has?: SearchQuery["has"]) {
  if (from) {
    const names = [message.author?.username, message.author?.displayName, message.username]
      .filter(Boolean)
      .map((n) => n!.toLowerCase());
    if (!names.some((n) => n === from || n.startsWith(from))) return false;
  }
  if (has) {
    const files = message.attachments ?? [];
    const type = (f: { contentType?: string; metadata?: { type?: string } }) =>
      (f.metadata?.type ?? f.contentType ?? "").toLowerCase();
    switch (has) {
      case "image":
        if (!files.some((f) => type(f).includes("image"))) return false;
        break;
      case "video":
        if (!files.some((f) => type(f).includes("video"))) return false;
        break;
      case "file":
        if (!files.length) return false;
        break;
      case "link":
        if (!/https?:\/\//.test(message.content ?? "")) return false;
        break;
      case "embed":
        if (!message.embeds?.length) return false;
        break;
    }
  }
  return true;
}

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
    ...(props.channel.server?.channels ?? []).filter(c =>
      c.id !== props.channel.id && c.type === "TextChannel" &&
      c.havePermission("ViewChannel", "ReadMessageHistory")),
  ]);
  const scope = createMemo(() => selection().origin === props.channel.id
    ? targets().find(c => c.id === selection().id) ?? props.channel
    : props.channel);

  const query = useQuery(() => ({
    queryKey: ["search", scope().id, props.query, sort()],
    queryFn: () => {
      const { from, has, ...api } = props.query;
      return scope()
        .searchWithUsers({ ...api, sort: sort() })
        .then((result) => result.messages.filter((m) => matchesExtra(m, from, has)));
    },

    staleTime: 30_000,
  }));

  const resultsLabel = () => {
    const count = query.data?.length ?? 0;
    const text = props.query.query ?? props.query.from ?? props.query.has ?? "";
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
    observer.observe(el, { childList: true, subtree: true, characterData: true });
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
          <Sub class={css({ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" })}>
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

      <Show when={targets().length > 1}>
        <label style={{ display: "flex", "align-items": "center", gap: "10px", padding: "10px 16px 0", "font-size": "13px" }}>
          Search in
          <select
            style={{ flex: 1, "min-width": "0", padding: "7px", background: "var(--md-sys-color-surface-container-high)", color: "inherit", "border-radius": "8px" }}
            onChange={e => selectChannel({ origin: props.channel.id, id: e.currentTarget.value })}
          >
            <For each={targets()}>{c =>
              <option value={c.id} selected={scope().id === c.id}>#{c.name}</option>
            }</For>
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
          <Center><button onClick={() => query.refetch()}>Search failed. Retry</button></Center>
        </Match>
        <Match when={query.isPending}>
          <Center>
            <CircularProgress />
          </Center>
        </Match>
        <Match when={query.data && query.data.length === 0}>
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
            <For each={query.data}>
              {(message) => (
                <Card>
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
