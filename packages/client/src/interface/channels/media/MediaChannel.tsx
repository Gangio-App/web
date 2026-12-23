import {
  For,
  Show,
  createEffect,
  createMemo,
  createResource,
  createSignal,
  on,
  onCleanup,
  onMount,
} from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import type { Channel, Message as MessageInterface } from "stoat.js";
import { css } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { DraftMessages, Message, useClearFailed } from "@revolt/app";
import { EmailGate } from "@revolt/app/interface/EmailConfirm";
import { MessageContextMenu } from "@revolt/app/menus/MessageContextMenu";
import { floatingUserMenusFromMessage } from "@revolt/app/menus/UserContextMenu";
import { useClient } from "@revolt/client";
import { emailConfirmed } from "@revolt/common/lib/emailConfirm";
import { previewAt } from "@revolt/common/lib/previewAt";
import { forumOptions } from "@revolt/common/lib/threads";
import { Markdown } from "@revolt/markdown";
import { useModals } from "@revolt/modal";
import { useSearchParams } from "@revolt/routing";
import { useState } from "@revolt/state";
import {
  Avatar,
  CompositionMediaPicker,
  FileDropAnywhereCollector,
  FilePasteCollector,
  Header,
  Reactions,
  Time,
  Username,
  main,
} from "@revolt/ui";
import { picturesOf } from "@revolt/ui/components/features/messaging/elements/pictures";
import { Symbol } from "@revolt/ui/components/utils/Symbol";
import { floating as attachFloating } from "@revolt/ui/directives";

import { ChannelHeader } from "../ChannelHeader";
import { MessageComposition } from "../text/Composition";

import { PostDialog, TagChip } from "./PostDialog";

const PAGE = 80;

const isMedia = (message: MessageInterface) =>
  message.attachments?.some(
    (file) =>
      file.metadata?.type === "Image" || file.metadata?.type === "Video",
  );

/** First line is the title, the rest is the caption */
function parsePost(message: MessageInterface) {
  // the line of tags at the end is shown on its own
  const content = (message.content ?? "").trim().replace(/\n(#\S+\s*)+$/, "");
  const [title, ...rest] = content.split("\n");
  return { title: title.trim(), body: rest.join("\n").trim() };
}

/** Emoji from the picker, in the form reactions are stored in */
const reactionId = (raw: string) =>
  raw.startsWith(":") ? raw.slice(1, -1) : raw;

/**
 * Media channel: a wall of picture and video posts. A post opens beside it,
 * with its own conversation.
 */
export function MediaChannel(props: { channel: Channel }) {
  const { t } = useLingui();
  const client = useClient();
  const state = useState();
  const { openModal } = useModals();

  const [query, setQuery] = createSignal("");
  const [options] = createResource(
    () => props.channel.id,
    (id) => forumOptions(state.auth.getSession()?.token, id).catch(() => null),
  );
  // .latest: reading the resource itself would blank the page while it loads
  const tags = () => options.latest?.tags ?? [];
  const [filterTags, setFilterTags] = createSignal<string[]>([]);
  const [sort, setSort] = createSignal<"newest" | "oldest">("newest");
  const [dialog, setDialog] = createSignal(false);
  const [incoming, setIncoming] = createSignal<File[]>();
  const [editing, setEditing] = createSignal<MessageInterface>();
  const [messages, setMessages] = createSignal<MessageInterface[]>([]);
  const [loaded, setLoaded] = createSignal(false);
  const [cursor, setCursor] = createSignal<string>();
  const [paging, setPaging] = createSignal(false);
  const [failed, setFailed] = createSignal(false);

  const [params, setParams] = useSearchParams();
  const selectedId = () =>
    typeof params.post === "string" && /^[A-Z0-9]{26}$/.test(params.post)
      ? params.post
      : undefined;
  const select = (id?: string) =>
    setParams({ post: id }, { scroll: false, replace: !id });

  const canPost = () =>
    emailConfirmed() &&
    props.channel.havePermission("SendMessage", "UploadFiles");
  const tagsOf = (message: MessageInterface) =>
    tags().filter((tag) => message.content?.split(/\s+/).includes("#" + tag));

  const insert = (list: MessageInterface[]) =>
    setMessages((old) => {
      const known = new Set(old.map((message) => message.id));
      return [...old, ...list.filter((message) => !known.has(message.id))].sort(
        (a, b) => b.id.localeCompare(a.id),
      );
    });

  let generation = 0;
  async function loadPage(channel: Channel, version: number, before?: string) {
    setPaging(true);
    setFailed(false);
    try {
      const page = await channel.fetchMessages({
        limit: PAGE,
        sort: "Latest",
        before,
      });
      if (version !== generation) return;
      insert(page);
      setCursor(page.length === PAGE ? page[page.length - 1].id : undefined);
    } catch {
      if (version === generation) setFailed(true);
    } finally {
      if (version === generation) {
        setLoaded(true);
        setPaging(false);
      }
    }
  }

  createEffect(
    on(
      () => props.channel.id,
      () => {
        setFilterTags([]);
        setQuery("");
        setCursor();
        setLoaded(false);
        setMessages([]);
        setEditing();
        setDialog(false);
        void loadPage(props.channel, ++generation);
      },
    ),
  );
  onCleanup(() => generation++);

  // Everything here is on screen, so new messages are read right away
  const read = () => {
    if (props.channel.unread && document.hasFocus()) void props.channel.ack();
  };
  createEffect(
    on(
      () => [
        props.channel.id,
        props.channel.unread,
        props.channel.lastMessageId,
      ],
      read,
    ),
  );
  window.addEventListener("focus", read);
  onCleanup(() => window.removeEventListener("focus", read));

  // A link can point at a post older than what is loaded
  createEffect(
    on([selectedId, loaded], ([id, ready]) => {
      if (!id || !ready || messages().some((message) => message.id === id))
        return;
      const channel = props.channel;
      let stale = false;
      onCleanup(() => (stale = true));
      channel
        .fetchMessage(id)
        .then((message) => {
          if (stale) return;
          if (message.channelId === channel.id && isMedia(message))
            insert([message]);
          else select();
        })
        .catch(() => !stale && select());
    }),
  );

  onMount(() => {
    const onCreate = (message: MessageInterface) => {
      if (message.channelId === props.channel.id) insert([message]);
    };
    const onDelete = (message: Pick<MessageInterface, "id" | "channelId">) => {
      if (message.channelId !== props.channel.id) return;
      setMessages((old) => old.filter((entry) => entry.id !== message.id));
      if (selectedId() === message.id) select();
    };
    const onKey = (event: KeyboardEvent) => {
      if (
        event.key !== "Escape" ||
        event.defaultPrevented ||
        dialog() ||
        editing()
      )
        return;
      if (selectedId() && !state.draft.editingMessageId) select();
    };
    client().on("messageCreate", onCreate);
    client().on("messageDelete", onDelete);
    window.addEventListener("keydown", onKey);
    onCleanup(() => {
      client().off("messageCreate", onCreate);
      client().off("messageDelete", onDelete);
      window.removeEventListener("keydown", onKey);
    });
  });

  const posts = createMemo(() => {
    const text = query().trim().toLowerCase();
    const list = messages().filter(
      (message) =>
        isMedia(message) &&
        !message.replyIds?.length &&
        (!text || (message.content ?? "").toLowerCase().includes(text)) &&
        filterTags().every((tag) => tagsOf(message).includes(tag)),
    );
    return sort() === "newest" ? list : list.reverse();
  });

  const replies = createMemo(() => {
    const byPost = new Map<string, MessageInterface[]>();
    for (const message of messages()) {
      for (const id of message.replyIds ?? [])
        byPost.set(id, [message, ...(byPost.get(id) ?? [])]);
    }
    return byPost;
  });

  const selected = createMemo(() =>
    messages().find((message) => message.id === selectedId()),
  );
  const filtering = () => !!query().trim() || filterTags().length > 0;

  const postUrl = (id: string) =>
    `${location.origin}/server/${props.channel.serverId}/channel/${props.channel.id}?post=${id}`;

  const postMenu = (message: MessageInterface, index = 0) => (
    <MessageContextMenu
      message={message}
      file={
        options.latest?.hideDownloads === false
          ? message.attachments?.[index]
          : undefined
      }
      postUrl={postUrl(message.id)}
      onReply={() => select(message.id)}
      onEdit={() => setEditing(message)}
    />
  );

  function newPost(files?: File[]) {
    if (files) setIncoming([...files]);
    setDialog(true);
  }

  return (
    <>
      <Header placement="primary">
        <ChannelHeader channel={props.channel} />
      </Header>
      <Split>
        <main
          class={main()}
          style={{ background: "var(--gangio-chat)", padding: 0 }}
        >
          <div
            use:scrollable={{
              direction: "y",
              showOnHover: true,
              class: scroller,
            }}
          >
            <Wall>
              <Bar>
                <label class="search">
                  <Symbol size={18}>search</Symbol>
                  <input
                    value={query()}
                    placeholder={t`Search posts`}
                    onInput={(event) => setQuery(event.currentTarget.value)}
                  />
                </label>
                <div class="tabs" data-at={sort()}>
                  <span class="pill" />
                  <button
                    type="button"
                    data-on={sort() === "newest" ? "" : undefined}
                    onClick={() => setSort("newest")}
                  >
                    <Trans>Newest</Trans>
                  </button>
                  <button
                    type="button"
                    data-on={sort() === "oldest" ? "" : undefined}
                    onClick={() => setSort("oldest")}
                  >
                    <Trans>Oldest</Trans>
                  </button>
                </div>
                <Show when={canPost()}>
                  <button
                    type="button"
                    class="primary"
                    onClick={() => newPost()}
                  >
                    <Symbol size={18}>add</Symbol>
                    <span>
                      <Trans>New post</Trans>
                    </span>
                  </button>
                </Show>
              </Bar>
              <Show when={tags().length}>
                <TagRow>
                  <For each={tags()}>
                    {(tag) => (
                      <TagChip
                        type="button"
                        aria-pressed={filterTags().includes(tag)}
                        onClick={() =>
                          setFilterTags((old) =>
                            old.includes(tag)
                              ? old.filter((x) => x !== tag)
                              : [...old, tag],
                          )
                        }
                      >
                        #{tag}
                      </TagChip>
                    )}
                  </For>
                </TagRow>
              </Show>
              <Show
                when={posts().length || !loaded() || failed()}
                fallback={
                  <Empty>
                    <span class="ico">
                      <Symbol size={28}>photo_library</Symbol>
                    </span>
                    <strong>
                      <Show
                        when={!filtering()}
                        fallback={<Trans>No matching posts</Trans>}
                      >
                        <Trans>No media posts yet</Trans>
                      </Show>
                    </strong>
                    <Show when={!filtering() && canPost()}>
                      <span>
                        <Trans>
                          Drop a picture or video anywhere here to make the
                          first one.
                        </Trans>
                      </span>
                    </Show>
                  </Empty>
                }
              >
                <Grid>
                  <Show when={!loaded()}>
                    <For each={Array.from({ length: 8 })}>
                      {() => <div class="ghost" />}
                    </For>
                  </Show>
                  <For each={posts()}>
                    {(message) => (
                      <PostCard
                        message={message}
                        tags={tagsOf(message)}
                        replies={replies().get(message.id)?.length ?? 0}
                        active={selectedId() === message.id}
                        menu={() => postMenu(message)}
                        onOpen={() => select(message.id)}
                      />
                    )}
                  </For>
                </Grid>
              </Show>
              <Show when={loaded() && (cursor() || failed())}>
                <More
                  type="button"
                  disabled={paging()}
                  onClick={() =>
                    void loadPage(props.channel, generation, cursor())
                  }
                >
                  {paging() ? t`Loading…` : failed() ? t`Retry` : t`Load more`}
                </More>
              </Show>
            </Wall>
          </div>
        </main>

        <Show when={selected()} keyed>
          {(post) => (
            <PostPanel
              channel={props.channel}
              post={post}
              replies={replies().get(post.id) ?? []}
              tags={tagsOf(post)}
              keepFiles={options.latest?.hideDownloads !== false}
              url={postUrl(post.id)}
              menu={(index) => postMenu(post, index)}
              onClose={() => select()}
              onDelete={() =>
                openModal({ type: "delete_message", message: post })
              }
              onEdit={() => setEditing(post)}
            />
          )}
        </Show>
      </Split>

      {/* with a post open, its message box takes dropped and pasted files */}
      <Show when={canPost() && !selected() && !editing()}>
        <FilePasteCollector onFiles={newPost} />
        <Show when={!dialog()}>
          <FileDropAnywhereCollector
            onFiles={newPost}
            targetName={"#" + props.channel.name}
          />
        </Show>
      </Show>
      <PostDialog
        channel={props.channel}
        show={dialog() || !!editing()}
        editing={editing()}
        incoming={incoming()}
        tags={tags()}
        onClose={() => (editing() ? setEditing() : setDialog(false))}
        onPublished={(message) => insert([message])}
      />
    </>
  );
}

function PostCard(props: {
  message: MessageInterface;
  tags: string[];
  replies: number;
  active: boolean;
  menu: () => any;
  onOpen: () => void;
}) {
  const { t } = useLingui();
  const file = () => props.message.attachments?.[0];
  const video = () => file()?.metadata?.type === "Video";
  const extra = () => (props.message.attachments?.length ?? 1) - 1;
  const likes = () =>
    [...props.message.reactions.values()].reduce(
      (sum, users) => sum + users.size,
      0,
    );
  const title = () => parsePost(props.message).title;

  return (
    <Card
      type="button"
      ref={(element: HTMLElement) =>
        attachFloating(element, () => ({ contextMenu: props.menu }))
      }
      data-on={props.active ? "" : undefined}
      onClick={(event: MouseEvent) => {
        // the picture and name of the person open their profile card
        if (!(event.target as Element).closest("[data-person]")) props.onOpen();
      }}
    >
      <span class="art">
        <Show
          when={video()}
          fallback={
            <img
              src={previewAt(file()?.createFileURL(), 512)}
              alt={title()}
              decoding="async"
              loading="lazy"
            />
          }
        >
          <video src={file()?.createFileURL()} preload="metadata" muted />
          <span class="chip play">
            <Symbol size={18}>play_arrow</Symbol>
          </span>
        </Show>
        <Show when={extra() > 0}>
          <span class="chip count">+{extra()}</span>
        </Show>
      </span>
      <span class="info">
        <strong>{title() || t`Untitled`}</strong>
        <Show when={props.tags.length}>
          <span class="tags">
            {props.tags.map((tag) => "#" + tag).join(" ")}
          </span>
        </Show>
        <span class="meta">
          <span class="who">
            <span
              class="person"
              data-person=""
              use:floating={floatingUserMenusFromMessage(props.message)}
            >
              <Avatar
                size={20}
                src={props.message.animatedAvatarURL}
                fallback={props.message.username}
              />
              <span>{props.message.username}</span>
            </span>
          </span>
          <Show when={likes()}>
            <span class="stat">
              <Symbol size={15}>favorite</Symbol>
              {likes()}
            </span>
          </Show>
          <Show when={props.replies}>
            <span class="stat">
              <Symbol size={15}>chat_bubble</Symbol>
              {props.replies}
            </span>
          </Show>
        </span>
      </span>
    </Card>
  );
}

function PostPanel(props: {
  channel: Channel;
  post: MessageInterface;
  replies: MessageInterface[];
  tags: string[];
  /** Downloads are off here */
  keepFiles: boolean;
  url: string;
  menu: (index: number) => any;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { t } = useLingui();
  const client = useClient();
  const state = useState();
  const { openModal } = useModals();
  const [index, setIndex] = createSignal(0);
  const [copied, setCopied] = createSignal(false);
  useClearFailed(() => props.channel.id);
  let list!: HTMLDivElement;

  const files = () => props.post.attachments ?? [];
  const file = () => files()[index()] ?? files()[0];
  const parsed = () => parsePost(props.post);
  const mine = () => props.post.authorId === client().user?.id;
  const step = (by: number) =>
    setIndex((at) => (at + by + files().length) % files().length);

  const toEnd = () =>
    requestAnimationFrame(() => list.scrollTo({ top: list.scrollHeight }));
  const nearEnd = () =>
    list.scrollHeight - list.scrollTop - list.clientHeight < 160;
  createEffect(
    on(
      () => props.replies.at(-1)?.id,
      () => {
        if (nearEnd() || props.replies.at(-1)?.author?.self) toEnd();
      },
      { defer: true },
    ),
  );

  /** Same person within five minutes: no second avatar and name */
  const tail = (at: number) => {
    const before = props.replies[at - 1];
    const now = props.replies[at];
    return (
      !!before &&
      before.authorId === now.authorId &&
      (now.replyIds?.length ?? 0) < 2 &&
      +now.createdAt - +before.createdAt < 5 * 60_000
    );
  };

  const Tip = (tip: {
    icon: string;
    label: string;
    danger?: boolean;
    onClick: () => void;
  }) => (
    <span
      style={{ display: "inline-flex" }}
      use:floating={{ tooltip: { placement: "bottom", content: tip.label } }}
    >
      <button
        type="button"
        class="btn"
        data-danger={tip.danger ? "" : undefined}
        aria-label={tip.label}
        onClick={() => tip.onClick()}
      >
        <Symbol size={20}>{tip.icon}</Symbol>
      </button>
    </span>
  );

  return (
    <Panel>
      <div class="top">
        <Symbol size={20}>photo_library</Symbol>
        <strong>{parsed().title || t`Media post`}</strong>
        <Show when={mine()}>
          <Tip icon="edit" label={t`Edit post`} onClick={props.onEdit} />
        </Show>
        <Show when={mine() || props.channel.havePermission("ManageMessages")}>
          <Tip
            icon="delete"
            label={t`Delete post`}
            danger
            onClick={props.onDelete}
          />
        </Show>
        <Tip
          icon={copied() ? "check" : "link"}
          label={copied() ? t`Copied` : t`Copy link`}
          onClick={() => {
            void navigator.clipboard.writeText(props.url);
            setCopied(true);
            setTimeout(() => setCopied(false), 1800);
          }}
        />
        <Tip icon="close" label={t`Close`} onClick={props.onClose} />
      </div>

      <div
        class="scroll"
        ref={list}
        use:scrollable={{ direction: "y", showOnHover: true }}
      >
        <article
          ref={(element) =>
            attachFloating(element, () => ({
              contextMenu: () => props.menu(index()),
            }))
          }
        >
          <div class="by">
            <div use:floating={floatingUserMenusFromMessage(props.post)}>
              <Avatar
                size={36}
                src={props.post.animatedAvatarURL}
                fallback={props.post.username}
              />
            </div>
            <span>
              <strong use:floating={floatingUserMenusFromMessage(props.post)}>
                <Username
                  username={props.post.username}
                  colour={props.post.roleColour!}
                  userId={
                    props.post.masquerade ? undefined : props.post.authorId
                  }
                />
              </strong>
              <small>
                <Time value={props.post.createdAt} format="calendar" />
              </small>
            </span>
          </div>
          <div class="view">
            <Show
              when={file()?.metadata?.type === "Video"}
              fallback={
                <img
                  src={file()?.createFileURL(true)}
                  alt={parsed().title}
                  data-zoom={props.keepFiles ? undefined : ""}
                  onClick={() =>
                    !props.keepFiles &&
                    file() &&
                    openModal({ type: "image_viewer", file: file()!, pictures: picturesOf(files()) })
                  }
                />
              }
            >
              <video
                src={file()?.createFileURL()}
                controls
                controlslist={props.keepFiles ? "nodownload" : undefined}
              />
            </Show>
            <Show when={!props.keepFiles}>
              <a
                class="over save"
                href={file()?.originalUrl}
                download={file()?.filename}
                aria-label={t`Save file`}
              >
                <Symbol size={20}>download</Symbol>
              </a>
            </Show>
            <Show when={files().length > 1}>
              <button
                type="button"
                class="over prev"
                aria-label={t`Previous`}
                onClick={() => step(-1)}
              >
                <Symbol size={22}>chevron_left</Symbol>
              </button>
              <button
                type="button"
                class="over next"
                aria-label={t`Next`}
                onClick={() => step(1)}
              >
                <Symbol size={22}>chevron_right</Symbol>
              </button>
              <span class="over at">
                {index() + 1}/{files().length}
              </span>
            </Show>
          </div>
          <Show when={props.tags.length}>
            <div class="tags">
              {props.tags.map((tag) => "#" + tag).join(" ")}
            </div>
          </Show>
          <Show when={parsed().body}>
            <div class="text">
              <Markdown content={parsed().body} />
            </div>
          </Show>
          <div class="react">
            <Show
              when={props.post.reactions.size}
              fallback={
                <Show when={props.channel.havePermission("React")}>
                  <CompositionMediaPicker
                    onMessage={(content) =>
                      props.channel.sendMessage({
                        content,
                        replies: [{ id: props.post.id, mention: false }],
                      })
                    }
                    onTextReplacement={(emoji) =>
                      props.post.react(reactionId(emoji))
                    }
                  >
                    {(trigger) => (
                      <button
                        type="button"
                        class="add"
                        ref={trigger.ref}
                        onClick={trigger.onClickEmoji}
                      >
                        <Symbol size={18}>add_reaction</Symbol>
                        <Trans>Add reaction</Trans>
                      </button>
                    )}
                  </CompositionMediaPicker>
                </Show>
              }
            >
              <Reactions
                reactions={
                  props.post.reactions as never as Map<string, Set<string>>
                }
                interactions={props.post.interactions}
                userId={client().user!.id}
                addReaction={(emoji) => props.post.react(emoji)}
                removeReaction={(emoji) => props.post.unreact(emoji)}
                sendGIF={(content) =>
                  props.channel.sendMessage({
                    content,
                    replies: [{ id: props.post.id, mention: false }],
                  })
                }
              />
            </Show>
          </div>
        </article>
        <Show when={!props.replies.length}>
          <p class="quiet">
            <Trans>No replies yet. Start the conversation!</Trans>
          </p>
        </Show>
        <For each={props.replies}>
          {(message, at) => (
            <Message
              message={message}
              tail={tail(at())}
              hideReplyTo={props.post.id}
              editing={state.draft.editingMessageId === message.id}
            />
          )}
        </For>
        <DraftMessages
          channel={props.channel}
          tail={false}
          sentIds={props.replies.map((message) => message.nonce!)}
        />
      </div>

      <Show
        when={emailConfirmed()}
        fallback={
          <EmailGate
            variant="bar"
            description={
              <Trans>Confirm your email to talk in this community.</Trans>
            }
          />
        }
      >
        <div class="say">
          <MessageComposition
            channel={props.channel}
            replyTo={props.post.id}
            onMessageSend={toEnd}
          />
        </div>
      </Show>
    </Panel>
  );
}

const quiet = "var(--md-sys-color-on-surface-variant)";
const text = "var(--md-sys-color-on-surface)";
const well =
  "var(--md-sys-color-surface-container-lowest, var(--md-sys-color-surface))";
const hairline =
  "color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)";

const Split = styled("div", {
  base: {
    position: "relative",
    display: "flex",
    flexGrow: 1,
    minWidth: 0,
    minHeight: 0,
  },
});

const scroller = css({ flex: 1, minHeight: 0, containerType: "inline-size" });

const Wall = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "14px",
    maxWidth: "1400px",
    margin: "0 auto",
    padding: "16px",
  },
});

const Bar = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    "& .search": {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      flex: 1,
      minWidth: 0,
      height: "44px",
      padding: "0 12px",
      borderRadius: "12px",
      color: quiet,
      background: well,
      boxShadow:
        "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 10%, transparent)",
      "& input": {
        flex: 1,
        minWidth: 0,
        border: "none",
        outline: "none",
        font: "inherit",
        fontSize: "15px",
        color: text,
        background: "none",
      },
      "&:focus-within": { boxShadow: "inset 0 0 0 1.5px #7C5CFF" },
    },
    "& .tabs": {
      position: "relative",
      display: "grid",
      gridTemplateColumns: "1fr 1fr",
      flexShrink: 0,
      padding: "4px",
      borderRadius: "12px",
      background: "var(--md-sys-color-surface-container-high)",
      "& .pill": {
        position: "absolute",
        top: "4px",
        bottom: "4px",
        left: "4px",
        width: "calc(50% - 4px)",
        borderRadius: "9px",
        background: well,
        transition: "transform 0.25s cubic-bezier(.22,1,.36,1)",
      },
      "&[data-at=oldest] .pill": { transform: "translateX(100%)" },
      "& button": {
        position: "relative",
        height: "36px",
        padding: "0 14px",
        border: "none",
        cursor: "pointer",
        font: "inherit",
        fontSize: "14px",
        fontWeight: 700,
        color: quiet,
        background: "none",
      },
      "& button[data-on]": { color: text },
    },
    "& .primary": {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      flexShrink: 0,
      height: "44px",
      padding: "0 16px 0 12px",
      border: "none",
      borderRadius: "12px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "14px",
      fontWeight: 700,
      color: "#fff",
      background: "#7C5CFF",
      transition: "filter 0.15s",
      _hover: { filter: "brightness(1.08)" },
    },
    "@container (max-width: 560px)": {
      flexWrap: "wrap",
      "& .search": { flexBasis: "100%" },
      "& .tabs": { flex: 1 },
    },
  },
});

const TagRow = styled("div", {
  base: { display: "flex", flexWrap: "wrap", gap: "6px" },
});

const Grid = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 230px), 1fr))",
    gap: "12px",
    alignItems: "start",
    "& .ghost": {
      aspectRatio: "1 / 1.1",
      borderRadius: "14px",
      background: "var(--md-sys-color-surface-container)",
      animation: "gangioFade 0.8s ease-in-out infinite alternate",
    },
    "@container (max-width: 560px)": {
      gridTemplateColumns: "1fr 1fr",
      gap: "8px",
    },
  },
});

const Card = styled("button", {
  base: {
    display: "flex",
    flexDirection: "column",
    minWidth: 0,
    padding: "6px",
    border: "none",
    borderRadius: "14px",
    cursor: "pointer",
    font: "inherit",
    textAlign: "left",
    color: text,
    background: "var(--md-sys-color-surface-container)",
    transition: "background 0.12s",
    _hover: { background: "var(--md-sys-color-surface-container-high)" },
    _focusVisible: { outline: "2px solid #7C5CFF" },
    "&[data-on]": {
      background: "var(--md-sys-color-surface-container-high)",
      boxShadow: "inset 0 0 0 2px #7C5CFF",
    },
    "& .art": {
      position: "relative",
      display: "block",
      width: "100%",
      aspectRatio: "4 / 3",
      overflow: "hidden",
      borderRadius: "10px",
      background: well,
      "& img, & video": {
        display: "block",
        width: "100%",
        height: "100%",
        objectFit: "cover",
      },
    },
    "& .chip": {
      position: "absolute",
      display: "grid",
      placeItems: "center",
      height: "26px",
      padding: "0 7px",
      borderRadius: "8px",
      fontSize: "12.5px",
      fontWeight: 700,
      color: "#fff",
      background: "rgba(0, 0, 0, 0.7)",
      "&.play": { left: "8px", bottom: "8px", padding: "0 4px" },
      "&.count": { right: "8px", bottom: "8px" },
    },
    "& .info": {
      display: "flex",
      flexDirection: "column",
      gap: "5px",
      minWidth: 0,
      padding: "9px 6px 6px",
    },
    "& .info strong": {
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
      fontSize: "15px",
      fontWeight: 700,
    },
    "& .tags": {
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
      fontSize: "12.5px",
      fontWeight: 600,
      color: quiet,
    },
    "& .meta": {
      display: "flex",
      alignItems: "center",
      gap: "7px",
      minWidth: 0,
      fontSize: "12.5px",
      color: quiet,
    },
    "& .who": { display: "flex", flex: 1, minWidth: 0, fontWeight: 600 },
    "& .person": {
      display: "flex",
      alignItems: "center",
      gap: "6px",
      minWidth: 0,
      "& > span": {
        overflow: "hidden",
        textOverflow: "ellipsis",
        whiteSpace: "nowrap",
      },
      "&:hover > span": { textDecoration: "underline" },
    },
    "& .stat": {
      display: "inline-flex",
      alignItems: "center",
      gap: "3px",
      flexShrink: 0,
      fontWeight: 700,
    },
  },
});

const Empty = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "6px",
    padding: "72px 20px",
    textAlign: "center",
    color: quiet,
    "& .ico": {
      display: "grid",
      placeItems: "center",
      width: "56px",
      height: "56px",
      marginBottom: "4px",
      borderRadius: "50%",
      background: "var(--md-sys-color-surface-container-high)",
    },
    "& strong": { fontSize: "16px", color: text },
    "& span:not(.ico)": { maxWidth: "320px", fontSize: "13.5px" },
  },
});

const More = styled("button", {
  base: {
    alignSelf: "center",
    height: "38px",
    padding: "0 18px",
    border: "none",
    borderRadius: "10px",
    cursor: "pointer",
    font: "inherit",
    fontSize: "14px",
    fontWeight: 700,
    color: text,
    background: "var(--md-sys-color-surface-container-high)",
    _hover: { background: "var(--md-sys-color-surface-container-highest)" },
    _disabled: { opacity: 0.6, cursor: "default" },
  },
});

const Panel = styled("aside", {
  base: {
    display: "flex",
    flexDirection: "column",
    flexShrink: 0,
    width: "440px",
    minWidth: 0,
    minHeight: 0,
    borderInlineStart: `1px solid var(--gangio-divider, ${hairline})`,
    background: well,
    "@media (max-width: 1100px)": {
      position: "absolute",
      top: 0,
      right: 0,
      bottom: 0,
      zIndex: 20,
      width: "min(440px, 100%)",
    },
    "& .top": {
      display: "flex",
      alignItems: "center",
      gap: "2px",
      height: "56px",
      flexShrink: 0,
      padding: "0 8px 0 14px",
      borderBottom: `1px solid ${hairline}`,
      color: quiet,
      "& strong": {
        flex: 1,
        minWidth: 0,
        marginLeft: "6px",
        overflow: "hidden",
        textOverflow: "ellipsis",
        whiteSpace: "nowrap",
        fontSize: "15.5px",
        fontWeight: 800,
        color: text,
      },
      "& .btn": {
        display: "grid",
        placeItems: "center",
        width: "36px",
        height: "36px",
        border: "none",
        borderRadius: "10px",
        cursor: "pointer",
        color: quiet,
        background: "none",
        transition: "background 0.12s, color 0.12s",
        _hover: {
          color: text,
          background: "var(--md-sys-color-surface-container-high)",
        },
        "&[data-danger]:hover": { color: "#e5484d" },
      },
    },
    "& .scroll": {
      flex: 1,
      minHeight: 0,
      overflowY: "auto",
      paddingBottom: "12px",
    },
    "& article": {
      display: "flex",
      flexDirection: "column",
      gap: "12px",
      marginBottom: "8px",
      padding: "14px",
      borderBottom: `1px solid ${hairline}`,
    },
    "& .by": {
      display: "flex",
      alignItems: "center",
      gap: "10px",
      "& > span": {
        display: "flex",
        flexDirection: "column",
        alignItems: "flex-start",
        minWidth: 0,
      },
      "& strong": {
        fontSize: "15px",
        fontWeight: 700,
        color: text,
        "&:hover": { textDecoration: "underline" },
      },
      "& small": { fontSize: "12.5px", color: quiet },
    },
    "& .view": {
      position: "relative",
      display: "grid",
      placeItems: "center",
      minHeight: "160px",
      overflow: "hidden",
      borderRadius: "14px",
      background: "var(--md-sys-color-surface-container)",
      "& img, & video": {
        display: "block",
        maxWidth: "100%",
        maxHeight: "min(460px, 50dvh)",
        objectFit: "contain",
      },
      "& [data-zoom]": { cursor: "zoom-in" },
      "& .over": {
        position: "absolute",
        display: "grid",
        placeItems: "center",
        width: "34px",
        height: "34px",
        border: "none",
        borderRadius: "10px",
        color: "#fff",
        background: "rgba(0, 0, 0, 0.66)",
        cursor: "pointer",
        _hover: { background: "rgba(0, 0, 0, 0.85)" },
      },
      "& .save": { top: "8px", right: "8px" },
      "& .prev": { left: "8px", top: "calc(50% - 17px)" },
      "& .next": { right: "8px", top: "calc(50% - 17px)" },
      "& .at": {
        top: "8px",
        left: "8px",
        width: "auto",
        height: "26px",
        padding: "0 8px",
        borderRadius: "8px",
        fontSize: "12.5px",
        fontWeight: 700,
        pointerEvents: "none",
      },
    },
    "& .tags": { fontSize: "13px", fontWeight: 600, color: quiet },
    "& .text": { fontSize: "15px", color: text, overflowWrap: "anywhere" },
    "& .add": {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      height: "34px",
      padding: "0 12px",
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "13.5px",
      fontWeight: 700,
      color: quiet,
      background: "var(--md-sys-color-surface-container-high)",
      _hover: { color: text },
    },
    "& .react:empty": { display: "none" },
    "& .say": {
      display: "flex",
      flexDirection: "column",
      flexShrink: 0,
      padding: "0 8px",
    },
    "& .quiet": {
      margin: 0,
      padding: "18px 14px",
      textAlign: "center",
      fontSize: "13.5px",
      color: quiet,
    },
  },
});
