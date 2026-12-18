import { For, Show, createEffect, createMemo, createSignal, onCleanup, onMount } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import type { Channel, Message } from "stoat.js";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { useState } from "@revolt/state";
import { Avatar } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { ChannelHeader } from "../ChannelHeader";

function parsePost(msg: Message) {
  const raw = (msg.content ?? "").trim();
  if (!raw) return { title: msg.attachments?.[0]?.filename ?? "", body: "" };
  const nl = raw.indexOf("\n");
  if (nl === -1) return { title: raw, body: "" };
  return { title: raw.slice(0, nl).trim(), body: raw.slice(nl + 1).trim() };
}

/**
 * Micup-style Media Channel: inline search/create bar, inline composer card,
 * responsive post grid, and a right-hand split thread/detail panel on click.
 */
export function MediaChannel(props: { channel: Channel }) {
  const { t } = useLingui();
  const client = useClient();
  const state = useState();

  const [query, setQuery] = createSignal("");
  const [sort, setSort] = createSignal<"newest" | "oldest">("newest");

  // Inline composer state
  const [composerOpen, setComposerOpen] = createSignal(false);
  const [title, setTitle] = createSignal("");
  const [caption, setCaption] = createSignal("");
  const [files, setFiles] = createSignal<File[]>([]);
  const [dragging, setDragging] = createSignal(false);
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal<string>();

  // Right-hand split panel state
  const [selectedId, setSelectedId] = createSignal<string | null>(null);
  const [mediaIdx, setMediaIdx] = createSignal(0);
  const [replyText, setReplyText] = createSignal("");
  const [replyBusy, setReplyBusy] = createSignal(false);

  let fileInput!: HTMLInputElement;

  const [messages, setMessages] = createSignal<Message[]>([]);
  const [loaded, setLoaded] = createSignal(false);

  createEffect(() => {
    const id = props.channel.id;
    setLoaded(false);
    setSelectedId(null);
    setComposerOpen(false);
    props.channel
      .fetchMessages({ limit: 80 })
      .then((res) => {
        if (props.channel.id === id) {
          setMessages(res ?? []);
          setLoaded(true);
        }
      })
      .catch(() => setLoaded(true));
  });

  const appendMessage = (msg: Message) => {
    setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [msg, ...prev]));
  };

  onMount(() => {
    const onMsg = (msg: Message) => {
      if (msg.channelId === props.channel.id) appendMessage(msg);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (composerOpen() && !busy()) setComposerOpen(false);
        else if (selectedId()) setSelectedId(null);
      }
    };
    client().on("messageCreate", onMsg);
    window.addEventListener("keydown", onKey);
    onCleanup(() => {
      client().off("messageCreate", onMsg);
      window.removeEventListener("keydown", onKey);
    });
  });

  const mediaPosts = createMemo(() => {
    const q = query().trim().toLowerCase();
    const list = (messages() ?? []).filter(
      (m) => (m.attachments?.length ?? 0) > 0 && !(m.replyIds?.length),
    );
    const filtered = q
      ? list.filter((m) => (m.content ?? "").toLowerCase().includes(q))
      : list;
    return sort() === "newest" ? filtered : [...filtered].reverse();
  });

  const repliesFor = (postId: string) =>
    (messages() ?? [])
      .filter((m) => m.replyIds?.includes(postId))
      .slice()
      .reverse();

  const selectedPost = createMemo(() =>
    (messages() ?? []).find((m) => m.id === selectedId()),
  );

  function addFiles(list: FileList | null) {
    if (!list?.length) return;
    const valid = Array.from(list).filter(
      (f) => f.type.startsWith("image/") || f.type.startsWith("video/"),
    );
    setFiles((prev) => [...prev, ...valid].slice(0, 6));
  }

  function openInlineComposer() {
    setError(undefined);
    if (!title().trim() && query().trim()) {
      setTitle(query().trim().slice(0, 100));
    }
    setComposerOpen(true);
  }

  async function publishPost() {
    if (!files().length || busy()) return;
    setBusy(true);
    setError(undefined);
    try {
      const attachmentIds: string[] = [];
      for (const file of files()) {
        const form = new FormData();
        form.append("file", file);
        const res = await fetch("/autumn/attachments", {
          method: "POST",
          headers: { "x-session-token": state.auth.getSession()?.token ?? "" },
          body: form,
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok || !body.id) throw new Error(t`Upload failed`);
        attachmentIds.push(body.id);
      }
      const parts = [title().trim(), caption().trim()].filter(Boolean);
      const created = await props.channel.sendMessage({
        content: parts.join("\n") || undefined,
        attachments: attachmentIds,
      });
      if (created) {
        appendMessage(created);
        setSelectedId(created.id);
        setMediaIdx(0);
      }
      setTitle("");
      setCaption("");
      setFiles([]);
      setComposerOpen(false);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function sendReply() {
    const post = selectedPost();
    const text = replyText().trim();
    if (!post || !text || replyBusy()) return;
    setReplyBusy(true);
    try {
      const created = await props.channel.sendMessage({
        content: text,
        replies: [{ id: post.id, mention: false }],
      });
      if (created) appendMessage(created);
      setReplyText("");
    } finally {
      setReplyBusy(false);
    }
  }

  return (
    <Shell>
      <TopBar>
        <ChannelHeader channel={props.channel} />
      </TopBar>

      <SplitBody>
        <FeedScroller>
          <FeedInner>
            <Show
              when={!composerOpen()}
              fallback={
                <ComposerCard>
                  <div class="top">
                    <input
                      class="title-in"
                      maxLength={100}
                      value={title()}
                      placeholder={t`Post title`}
                      onInput={(e) => setTitle(e.currentTarget.value)}
                    />
                    <button
                      type="button"
                      class="x-btn"
                      aria-label={t`Close`}
                      disabled={busy()}
                      onClick={() => setComposerOpen(false)}
                    >
                      <Symbol size={18}>close</Symbol>
                    </button>
                  </div>

                  <textarea
                    class="cap-in"
                    rows={3}
                    maxLength={2000}
                    value={caption()}
                    placeholder={t`Write a caption or description…`}
                    onInput={(e) => setCaption(e.currentTarget.value)}
                  />

                  <DropZone
                    type="button"
                    data-drag={dragging() ? "" : undefined}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragging(true);
                    }}
                    onDragLeave={() => setDragging(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragging(false);
                      addFiles(e.dataTransfer?.files ?? null);
                    }}
                    onClick={() => fileInput.click()}
                  >
                    <input
                      ref={fileInput}
                      type="file"
                      accept="image/*,video/*"
                      multiple
                      style={{ display: "none" }}
                      onChange={(e) => {
                        addFiles(e.currentTarget.files);
                        e.currentTarget.value = "";
                      }}
                    />
                    <Symbol size={24}>cloud_upload</Symbol>
                    <strong><Trans>Drop images or videos here, or click to browse</Trans></strong>
                    <span><Trans>Up to 6 files per post</Trans></span>
                  </DropZone>

                  <Show when={files().length > 0}>
                    <PreviewRow>
                      <For each={files()}>
                        {(f, idx) => {
                          const previewUrl = URL.createObjectURL(f);
                          onCleanup(() => URL.revokeObjectURL(previewUrl));
                          return (
                            <div class="thumb">
                              <Show
                                when={f.type.startsWith("video/")}
                                fallback={<img src={previewUrl} alt={f.name} />}
                              >
                                <video src={previewUrl} muted />
                              </Show>
                              <button
                                type="button"
                                aria-label={t`Remove`}
                                onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx()))}
                              >
                                <Symbol size={14}>close</Symbol>
                              </button>
                            </div>
                          );
                        }}
                      </For>
                    </PreviewRow>
                  </Show>

                  <Show when={error()}>
                    <p class="err">{error()}</p>
                  </Show>

                  <div class="foot">
                    <button type="button" class="cancel" disabled={busy()} onClick={() => setComposerOpen(false)}>
                      <Trans>Cancel</Trans>
                    </button>
                    <button type="button" class="publish" disabled={busy() || !files().length} onClick={publishPost}>
                      <Show when={!busy()} fallback={<Trans>Publishing…</Trans>}>
                        <Trans>Publish post</Trans>
                      </Show>
                    </button>
                  </div>
                </ComposerCard>
              }
            >
              <SearchCard>
                <Symbol size={18}>search</Symbol>
                <input
                  value={query()}
                  placeholder={t`Search or create a post…`}
                  onInput={(e) => setQuery(e.currentTarget.value)}
                />
                <button type="button" class="new-btn" onClick={openInlineComposer}>
                  <Symbol size={18}>add</Symbol>
                  <span><Trans>New post</Trans></span>
                </button>
              </SearchCard>

              <FilterRow>
                <button
                  type="button"
                  class="sort-pill"
                  onClick={() => setSort((s) => (s === "newest" ? "oldest" : "newest"))}
                >
                  <Symbol size={16}>sort</Symbol>
                  <span>{sort() === "newest" ? <Trans>Sort: Newest</Trans> : <Trans>Sort: Oldest</Trans>}</span>
                </button>
              </FilterRow>
            </Show>

            <Grid>
              <Show
                when={mediaPosts().length > 0 || !loaded()}
                fallback={
                  <Empty>
                    <Symbol size={42}>photo_library</Symbol>
                    <strong>
                      <Show when={!query()} fallback={<Trans>No matching posts</Trans>}>
                        <Trans>No media posts yet</Trans>
                      </Show>
                    </strong>
                    <span><Trans>Create a post with images or videos to start this channel.</Trans></span>
                  </Empty>
                }
              >
                <For each={mediaPosts()}>
                  {(msg) => {
                    const first = () => msg.attachments?.[0];
                    const isVideo = () => first()?.metadata?.type === "Video";
                    const url = () => first()?.url ?? `/autumn/attachments/${first()?.id}`;
                    const author = () => msg.author ?? client().users.get(msg.authorId);
                    const parsed = () => parsePost(msg);
                    const replyCount = () => repliesFor(msg.id).length;
                    return (
                      <PostCard
                        type="button"
                        data-active={selectedId() === msg.id ? "" : undefined}
                        onClick={() => {
                          setMediaIdx(0);
                          setSelectedId(msg.id);
                        }}
                      >
                        <div class="media">
                          <Show
                            when={isVideo()}
                            fallback={<img src={url()} alt={parsed().title} loading="lazy" />}
                          >
                            <video src={url()} preload="metadata" muted />
                          </Show>
                          <Show when={(msg.attachments?.length ?? 0) > 1}>
                            <span class="multi">+{msg.attachments!.length - 1}</span>
                          </Show>
                        </div>
                        <div class="info">
                          <strong class="title">{parsed().title || t`Untitled`}</strong>
                          <span class="sub">
                            {author()?.displayName || author()?.username || t`Member`}
                          </span>
                          <div class="foot">
                            <Avatar size={18} src={author()?.animatedAvatarURL} fallback={author()?.displayName} />
                            <span class="replies">
                              <Symbol size={14}>chat_bubble</Symbol>
                              {replyCount() === 1 ? t`1 message` : t`${replyCount()} messages`}
                            </span>
                          </div>
                        </div>
                      </PostCard>
                    );
                  }}
                </For>
              </Show>
            </Grid>
          </FeedInner>
        </FeedScroller>

        {/* Right-hand Split Post Panel (micup style) */}
        <Show when={selectedPost()}>
          {(post) => {
            const atts = () => post().attachments ?? [];
            const active = () => atts()[mediaIdx()] ?? atts()[0];
            const isVideo = () => active()?.metadata?.type === "Video";
            const url = () => active()?.url ?? `/autumn/attachments/${active()?.id}`;
            const author = () => post().author ?? client().users.get(post().authorId);
            const parsed = () => parsePost(post());
            const postReplies = () => repliesFor(post().id);

            return (
              <SidePanel>
                <div class="panel-head">
                  <strong>{parsed().title || t`Media post`}</strong>
                  <button type="button" class="close" onClick={() => setSelectedId(null)} aria-label={t`Close`}>
                    <Symbol size={18}>close</Symbol>
                  </button>
                </div>

                <div class="panel-scroll">
                  <div class="op-block">
                    <div class="op-meta">
                      <Avatar size={32} src={author()?.animatedAvatarURL} fallback={author()?.displayName} />
                      <span class="name">{author()?.displayName || author()?.username || t`Member`}</span>
                      <span class="op-tag">OP</span>
                    </div>
                    <Show when={parsed().body}>
                      <p class="op-body">{parsed().body}</p>
                    </Show>
                    <div class="viewer">
                      <Show when={active()}>
                        <Show
                          when={isVideo()}
                          fallback={<img src={url()} alt={parsed().title} />}
                        >
                          <video src={url()} controls />
                        </Show>
                      </Show>
                      <Show when={atts().length > 1}>
                        <button
                          type="button"
                          class="nav prev"
                          onClick={() => setMediaIdx((i) => (i - 1 + atts().length) % atts().length)}
                        >
                          <Symbol size={20}>chevron_left</Symbol>
                        </button>
                        <button
                          type="button"
                          class="nav next"
                          onClick={() => setMediaIdx((i) => (i + 1) % atts().length)}
                        >
                          <Symbol size={20}>chevron_right</Symbol>
                        </button>
                      </Show>
                    </div>
                  </div>

                  <div class="replies-list">
                    <Show
                      when={postReplies().length > 0}
                      fallback={<div class="no-rep"><Trans>No replies yet. Start the conversation!</Trans></div>}
                    >
                      <For each={postReplies()}>
                        {(rep) => {
                          const rAuthor = () => rep.author ?? client().users.get(rep.authorId);
                          return (
                            <div class="rep">
                              <Avatar size={28} src={rAuthor()?.animatedAvatarURL} fallback={rAuthor()?.displayName} />
                              <div class="rbody">
                                <strong>{rAuthor()?.displayName || rAuthor()?.username || t`Member`}</strong>
                                <span>{rep.content}</span>
                              </div>
                            </div>
                          );
                        }}
                      </For>
                    </Show>
                  </div>
                </div>

                <form
                  class="reply-bar"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void sendReply();
                  }}
                >
                  <input
                    value={replyText()}
                    placeholder={t`Send a message in "${parsed().title || props.channel.name}"`}
                    onInput={(e) => setReplyText(e.currentTarget.value)}
                  />
                  <button type="submit" disabled={replyBusy() || !replyText().trim()}>
                    <Symbol size={18}>send</Symbol>
                  </button>
                </form>
              </SidePanel>
            );
          }}
        </Show>
      </SplitBody>
    </Shell>
  );
}

const Shell = styled("div", {
  base: {
    flex: 1,
    minWidth: 0,
    minHeight: 0,
    display: "flex",
    flexDirection: "column",
    background: "var(--md-sys-color-background)",
  },
});

const TopBar = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    height: "48px",
    padding: "0 16px",
    flexShrink: 0,
    borderBottom: "1px solid color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
    background: "var(--md-sys-color-surface)",
  },
});

const SplitBody = styled("div", {
  base: {
    flex: 1,
    minHeight: 0,
    display: "flex",
  },
});

const FeedScroller = styled("div", {
  base: {
    flex: 1,
    minWidth: 0,
    overflowY: "auto",
  },
});

const FeedInner = styled("div", {
  base: {
    maxWidth: "1080px",
    width: "100%",
    margin: "0 auto",
    padding: "20px 24px",
    display: "flex",
    flexDirection: "column",
    gap: "14px",
  },
});

const SearchCard = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    padding: "6px 6px 6px 14px",
    borderRadius: "14px",
    background: "var(--md-sys-color-surface-container)",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
    color: "var(--md-sys-color-on-surface-variant)",
    "& input": {
      flex: 1,
      minWidth: 0,
      height: "36px",
      border: "none",
      outline: "none",
      background: "transparent",
      font: "inherit",
      fontSize: "14px",
      color: "var(--md-sys-color-on-surface)",
    },
    "& .new-btn": {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      height: "36px",
      padding: "0 14px",
      border: "none",
      borderRadius: "10px",
      font: "inherit",
      fontSize: "13.5px",
      fontWeight: 700,
      cursor: "pointer",
      color: "var(--md-sys-color-on-primary)",
      background: "var(--md-sys-color-primary)",
      _hover: { filter: "brightness(1.06)" },
    },
  },
});

const FilterRow = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    "& .sort-pill": {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      height: "32px",
      padding: "0 12px",
      border: "none",
      borderRadius: "10px",
      font: "inherit",
      fontSize: "12.5px",
      fontWeight: 700,
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-high)",
      _hover: { background: "var(--md-sys-color-surface-container-highest)" },
    },
  },
});

const ComposerCard = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    padding: "16px",
    borderRadius: "16px",
    background: "var(--md-sys-color-surface-container)",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-primary) 35%, transparent)",
    "& .top": {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      "& .title-in": {
        flex: 1,
        height: "38px",
        padding: "0 12px",
        border: "none",
        borderRadius: "10px",
        outline: "none",
        font: "inherit",
        fontSize: "15px",
        fontWeight: 700,
        color: "var(--md-sys-color-on-surface)",
        background: "var(--md-sys-color-surface-container-highest)",
      },
      "& .x-btn": {
        display: "grid",
        placeItems: "center",
        width: "34px",
        height: "34px",
        border: "none",
        borderRadius: "10px",
        cursor: "pointer",
        color: "var(--md-sys-color-on-surface-variant)",
        background: "var(--md-sys-color-surface-container-high)",
        _hover: { color: "var(--md-sys-color-on-surface)" },
      },
    },
    "& .cap-in": {
      width: "100%",
      minHeight: "72px",
      padding: "10px 12px",
      border: "none",
      borderRadius: "10px",
      outline: "none",
      resize: "vertical",
      font: "inherit",
      fontSize: "13.5px",
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-highest)",
    },
    "& .err": { margin: 0, fontSize: "13px", color: "var(--md-sys-color-error)" },
    "& .foot": {
      display: "flex",
      justifyContent: "flex-end",
      gap: "8px",
      "& button": {
        height: "36px",
        padding: "0 16px",
        border: "none",
        borderRadius: "10px",
        font: "inherit",
        fontSize: "13.5px",
        fontWeight: 700,
        cursor: "pointer",
      },
      "& .cancel": {
        color: "var(--md-sys-color-on-surface)",
        background: "var(--md-sys-color-surface-container-high)",
      },
      "& .publish": {
        color: "var(--md-sys-color-on-primary)",
        background: "var(--md-sys-color-primary)",
        _disabled: { opacity: 0.45, cursor: "not-allowed" },
      },
    },
  },
});

const DropZone = styled("button", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: "4px",
    padding: "18px 14px",
    borderRadius: "12px",
    border: "2px dashed color-mix(in srgb, var(--md-sys-color-on-surface) 18%, transparent)",
    background: "var(--md-sys-color-surface-container-high)",
    color: "var(--md-sys-color-on-surface-variant)",
    font: "inherit",
    cursor: "pointer",
    "& strong": { fontSize: "13.5px", color: "var(--md-sys-color-on-surface)" },
    "& span": { fontSize: "12px" },
    "&[data-drag]": {
      borderColor: "var(--md-sys-color-primary)",
      background: "color-mix(in srgb, var(--md-sys-color-primary) 10%, transparent)",
    },
  },
});

const PreviewRow = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    gap: "8px",
    "& .thumb": {
      position: "relative",
      width: "72px",
      height: "72px",
      borderRadius: "10px",
      overflow: "hidden",
      background: "#0d0d10",
      "& img, & video": { width: "100%", height: "100%", objectFit: "cover" },
      "& button": {
        position: "absolute",
        top: "4px",
        right: "4px",
        width: "20px",
        height: "20px",
        display: "grid",
        placeItems: "center",
        border: "none",
        borderRadius: "50%",
        cursor: "pointer",
        color: "#fff",
        background: "rgba(0,0,0,0.72)",
      },
    },
  },
});

const Grid = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))",
    gap: "14px",
    alignContent: "start",
  },
});

const Empty = styled("div", {
  base: {
    gridColumn: "1 / -1",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: "8px",
    padding: "64px 20px",
    color: "var(--md-sys-color-on-surface-variant)",
    textAlign: "center",
    "& strong": { fontSize: "16px", color: "var(--md-sys-color-on-surface)" },
    "& span": { fontSize: "13.5px" },
  },
});

const PostCard = styled("button", {
  base: {
    display: "flex",
    flexDirection: "column",
    padding: 0,
    border: "none",
    textAlign: "left",
    font: "inherit",
    cursor: "pointer",
    borderRadius: "14px",
    overflow: "hidden",
    background: "var(--md-sys-color-surface-container)",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
    transition: "transform 0.14s, box-shadow 0.14s",
    _hover: {
      transform: "translateY(-2px)",
      boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-primary) 55%, transparent)",
    },
    "&[data-active]": {
      boxShadow: "inset 0 0 0 2px var(--md-sys-color-primary)",
    },
    "& .media": {
      position: "relative",
      width: "100%",
      aspectRatio: "16 / 10",
      background: "#0d0d10",
      "& img, & video": { width: "100%", height: "100%", objectFit: "cover", display: "block" },
      "& .multi": {
        position: "absolute",
        right: "8px",
        bottom: "8px",
        padding: "2px 8px",
        borderRadius: "999px",
        fontSize: "11.5px",
        fontWeight: 800,
        color: "#fff",
        background: "rgba(0,0,0,0.7)",
      },
    },
    "& .info": {
      display: "flex",
      flexDirection: "column",
      gap: "4px",
      padding: "12px",
      "& .title": {
        fontSize: "14px",
        fontWeight: 700,
        color: "var(--md-sys-color-on-surface)",
        overflow: "hidden",
        textOverflow: "ellipsis",
        whiteSpace: "nowrap",
      },
      "& .sub": {
        fontSize: "12px",
        color: "var(--md-sys-color-on-surface-variant)",
      },
      "& .foot": {
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "8px",
        marginTop: "6px",
        fontSize: "12px",
        color: "var(--md-sys-color-on-surface-variant)",
        "& .replies": { display: "inline-flex", alignItems: "center", gap: "4px", fontWeight: 600 },
      },
    },
  },
});

const SidePanel = styled("aside", {
  base: {
    width: "400px",
    maxWidth: "46vw",
    flexShrink: 0,
    display: "flex",
    flexDirection: "column",
    minHeight: 0,
    borderLeft: "1px solid color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
    background: "var(--md-sys-color-surface-container-low)",
    "& .panel-head": {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: "10px",
      height: "48px",
      padding: "0 14px",
      flexShrink: 0,
      borderBottom: "1px solid color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
      "& strong": {
        fontSize: "14.5px",
        fontWeight: 700,
        overflow: "hidden",
        textOverflow: "ellipsis",
        whiteSpace: "nowrap",
      },
      "& .close": {
        display: "grid",
        placeItems: "center",
        width: "30px",
        height: "30px",
        border: "none",
        borderRadius: "8px",
        cursor: "pointer",
        color: "var(--md-sys-color-on-surface-variant)",
        background: "transparent",
        _hover: { background: "var(--md-sys-color-surface-container-highest)", color: "var(--md-sys-color-on-surface)" },
      },
    },
    "& .panel-scroll": {
      flex: 1,
      minHeight: 0,
      overflowY: "auto",
      padding: "14px",
      display: "flex",
      flexDirection: "column",
      gap: "14px",
    },
    "& .op-block": {
      display: "flex",
      flexDirection: "column",
      gap: "10px",
      paddingBottom: "14px",
      borderBottom: "1px solid color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
      "& .op-meta": {
        display: "flex",
        alignItems: "center",
        gap: "8px",
        "& .name": { fontSize: "14px", fontWeight: 700 },
        "& .op-tag": {
          padding: "1px 6px",
          borderRadius: "6px",
          fontSize: "10.5px",
          fontWeight: 800,
          color: "var(--md-sys-color-on-primary)",
          background: "var(--md-sys-color-primary)",
        },
      },
      "& .op-body": {
        margin: 0,
        fontSize: "13.5px",
        color: "var(--md-sys-color-on-surface)",
        whiteSpace: "pre-wrap",
      },
      "& .viewer": {
        position: "relative",
        borderRadius: "12px",
        overflow: "hidden",
        background: "#09090b",
        "& img, & video": { width: "100%", maxHeight: "360px", objectFit: "contain", display: "block" },
        "& .nav": {
          position: "absolute",
          top: "50%",
          transform: "translateY(-50%)",
          width: "32px",
          height: "32px",
          display: "grid",
          placeItems: "center",
          border: "none",
          borderRadius: "50%",
          cursor: "pointer",
          color: "#fff",
          background: "rgba(0,0,0,0.65)",
          "&.prev": { left: "8px" },
          "&.next": { right: "8px" },
        },
      },
    },
    "& .replies-list": {
      display: "flex",
      flexDirection: "column",
      gap: "12px",
      "& .no-rep": { fontSize: "13px", color: "var(--md-sys-color-on-surface-variant)", textAlign: "center", padding: "16px 0" },
      "& .rep": {
        display: "flex",
        gap: "10px",
        alignItems: "flex-start",
        "& .rbody": {
          display: "flex",
          flexDirection: "column",
          gap: "2px",
          fontSize: "13.5px",
          "& strong": { fontWeight: 700 },
          "& span": { color: "var(--md-sys-color-on-surface-variant)", wordBreak: "break-word" },
        },
      },
    },
    "& .reply-bar": {
      display: "flex",
      gap: "8px",
      padding: "12px",
      flexShrink: 0,
      borderTop: "1px solid color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
      "& input": {
        flex: 1,
        height: "38px",
        padding: "0 12px",
        border: "none",
        borderRadius: "10px",
        outline: "none",
        font: "inherit",
        fontSize: "13.5px",
        color: "var(--md-sys-color-on-surface)",
        background: "var(--md-sys-color-surface-container-highest)",
      },
      "& button": {
        width: "38px",
        height: "38px",
        display: "grid",
        placeItems: "center",
        border: "none",
        borderRadius: "10px",
        cursor: "pointer",
        color: "var(--md-sys-color-on-primary)",
        background: "var(--md-sys-color-primary)",
        _disabled: { opacity: 0.4, cursor: "not-allowed" },
      },
    },
  },
});
