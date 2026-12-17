import { For, Show, createMemo, createResource, createSignal, onCleanup, onMount } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import type { Channel, Message } from "stoat.js";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { useState } from "@revolt/state";
import { Avatar, Dialog, Header } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

function parsePost(msg: Message) {
  const raw = (msg.content ?? "").trim();
  if (!raw) return { title: msg.attachments?.[0]?.filename ?? "", body: "" };
  const nl = raw.indexOf("\n");
  if (nl === -1) return { title: raw, body: "" };
  return { title: raw.slice(0, nl).trim(), body: raw.slice(nl + 1).trim() };
}

/**
 * Media gallery channel: post composer modal, searchable masonry/grid cards, and post detail view with replies
 */
export function MediaChannel(props: { channel: Channel }) {
  const { t } = useLingui();
  const client = useClient();
  const state = useState();

  const [query, setQuery] = createSignal("");
  const [sort, setSort] = createSignal<"newest" | "oldest">("newest");

  // Composer modal state
  const [composerOpen, setComposerOpen] = createSignal(false);
  const [title, setTitle] = createSignal("");
  const [caption, setCaption] = createSignal("");
  const [files, setFiles] = createSignal<File[]>([]);
  const [dragging, setDragging] = createSignal(false);
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal<string>();

  // Post detail modal state
  const [selectedId, setSelectedId] = createSignal<string | null>(null);
  const [mediaIdx, setMediaIdx] = createSignal(0);
  const [replyText, setReplyText] = createSignal("");
  const [replyBusy, setReplyBusy] = createSignal(false);

  let fileInput!: HTMLInputElement;

  const [messages, { refetch }] = createResource(
    () => props.channel.id,
    async () => {
      const res = await props.channel.fetchMessages({ limit: 80 });
      return res ?? [];
    },
  );

  onMount(() => {
    const onMsg = (msg: Message) => {
      if (msg.channelId === props.channel.id) void refetch();
    };
    client().on("messageCreate", onMsg);
    onCleanup(() => client().off("messageCreate", onMsg));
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
      await props.channel.sendMessage({
        content: parts.join("\n") || undefined,
        attachments: attachmentIds,
      });
      setTitle("");
      setCaption("");
      setFiles([]);
      setComposerOpen(false);
      await refetch();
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
      await props.channel.sendMessage({
        content: text,
        replies: [{ id: post.id, mention: false }],
      });
      setReplyText("");
      await refetch();
    } finally {
      setReplyBusy(false);
    }
  }

  return (
    <Wrap>
      <Header placement="primary">
        <Symbol size={22}>photo_library</Symbol>
        <span style={{ "margin-left": "8px", "font-weight": 700 }}>{props.channel.name}</span>
      </Header>

      <Toolbar>
        <SearchBox>
          <Symbol size={18}>search</Symbol>
          <input
            value={query()}
            placeholder={t`Search media posts…`}
            onInput={(e) => setQuery(e.currentTarget.value)}
          />
        </SearchBox>
        <SortBtn
          type="button"
          onClick={() => setSort((s) => (s === "newest" ? "oldest" : "newest"))}
        >
          <Symbol size={18}>swap_vert</Symbol>
          <span>{sort() === "newest" ? <Trans>Newest</Trans> : <Trans>Oldest</Trans>}</span>
        </SortBtn>
        <NewPostBtn
          type="button"
          onClick={() => {
            setError(undefined);
            setComposerOpen(true);
          }}
        >
          <Symbol size={18}>add_photo_alternate</Symbol>
          <span><Trans>New post</Trans></span>
        </NewPostBtn>
      </Toolbar>

      <GridScroll>
        <Grid>
          <Show
            when={mediaPosts().length > 0}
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
                      <Show when={parsed().title}>
                        <strong class="title">{parsed().title}</strong>
                      </Show>
                      <Show when={parsed().body}>
                        <p class="body">{parsed().body}</p>
                      </Show>
                      <div class="foot">
                        <Avatar size={20} src={author()?.animatedAvatarURL} fallback={author()?.displayName} />
                        <span class="author">{author()?.displayName || author()?.username || t`Member`}</span>
                        <span class="replies">
                          <Symbol size={14}>forum</Symbol>
                          {replyCount()}
                        </span>
                      </div>
                    </div>
                  </PostCard>
                );
              }}
            </For>
          </Show>
        </Grid>
      </GridScroll>

      {/* Create Media Post Modal */}
      <Dialog show={composerOpen()} onClose={() => !busy() && setComposerOpen(false)} padding={24}>
        <ComposerModal>
          <div class="head">
            <Symbol size={22}>add_photo_alternate</Symbol>
            <h3><Trans>Create media post</Trans></h3>
          </div>

          <input
            class="field"
            maxLength={100}
            value={title()}
            placeholder={t`Post title`}
            onInput={(e) => setTitle(e.currentTarget.value)}
          />

          <textarea
            class="field area"
            rows={3}
            maxLength={2000}
            value={caption()}
            placeholder={t`Write a caption or description…`}
            onInput={(e) => setCaption(e.currentTarget.value)}
          />

          <DropZone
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
            <Symbol size={28}>cloud_upload</Symbol>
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

          <div class="actions">
            <button type="button" class="cancel" disabled={busy()} onClick={() => setComposerOpen(false)}>
              <Trans>Cancel</Trans>
            </button>
            <button
              type="button"
              class="submit"
              disabled={busy() || !files().length}
              onClick={publishPost}
            >
              <Show when={!busy()} fallback={<Trans>Publishing…</Trans>}>
                <Trans>Publish post</Trans>
              </Show>
            </button>
          </div>
        </ComposerModal>
      </Dialog>

      {/* Post Detail + Replies Modal */}
      <Dialog show={!!selectedPost()} onClose={() => setSelectedId(null)} padding={0}>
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
              <DetailModal>
                <div class="viewer">
                  <Show when={active()}>
                    <Show
                      when={isVideo()}
                      fallback={<img src={url()} alt={parsed().title} />}
                    >
                      <video src={url()} controls autoplay />
                    </Show>
                  </Show>
                  <Show when={atts().length > 1}>
                    <button
                      type="button"
                      class="nav prev"
                      onClick={() => setMediaIdx((i) => (i - 1 + atts().length) % atts().length)}
                    >
                      <Symbol size={22}>chevron_left</Symbol>
                    </button>
                    <button
                      type="button"
                      class="nav next"
                      onClick={() => setMediaIdx((i) => (i + 1) % atts().length)}
                    >
                      <Symbol size={22}>chevron_right</Symbol>
                    </button>
                  </Show>
                </div>

                <div class="side">
                  <div class="side-head">
                    <Avatar size={32} src={author()?.animatedAvatarURL} fallback={author()?.displayName} />
                    <div class="who">
                      <strong>{author()?.displayName || author()?.username || t`Member`}</strong>
                      <span>{parsed().title}</span>
                    </div>
                    <button type="button" class="close" onClick={() => setSelectedId(null)}>
                      <Symbol size={20}>close</Symbol>
                    </button>
                  </div>

                  <Show when={parsed().body}>
                    <div class="caption">{parsed().body}</div>
                  </Show>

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
                              <Avatar size={26} src={rAuthor()?.animatedAvatarURL} fallback={rAuthor()?.displayName} />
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

                  <form
                    class="reply-bar"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void sendReply();
                    }}
                  >
                    <input
                      value={replyText()}
                      placeholder={t`Write a reply…`}
                      onInput={(e) => setReplyText(e.currentTarget.value)}
                    />
                    <button type="submit" disabled={replyBusy() || !replyText().trim()}>
                      <Symbol size={18}>send</Symbol>
                    </button>
                  </form>
                </div>
              </DetailModal>
            );
          }}
        </Show>
      </Dialog>
    </Wrap>
  );
}

const Wrap = styled("div", {
  base: {
    flex: 1,
    minWidth: 0,
    minHeight: 0,
    display: "flex",
    flexDirection: "column",
    background: "var(--md-sys-color-background)",
  },
});

const Toolbar = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    padding: "12px 18px",
    borderBottom: "1px solid color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
    flexWrap: "wrap",
  },
});

const SearchBox = styled("label", {
  base: {
    flex: 1,
    minWidth: "200px",
    display: "flex",
    alignItems: "center",
    gap: "8px",
    height: "38px",
    padding: "0 12px",
    borderRadius: "10px",
    background: "var(--md-sys-color-surface-container-high)",
    color: "var(--md-sys-color-on-surface-variant)",
    "& input": {
      flex: 1,
      minWidth: 0,
      border: "none",
      outline: "none",
      background: "transparent",
      font: "inherit",
      fontSize: "13.5px",
      color: "var(--md-sys-color-on-surface)",
    },
  },
});

const SortBtn = styled("button", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    height: "38px",
    padding: "0 12px",
    border: "none",
    borderRadius: "10px",
    font: "inherit",
    fontSize: "13px",
    fontWeight: 700,
    cursor: "pointer",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container-high)",
    _hover: { background: "var(--md-sys-color-surface-container-highest)" },
  },
});

const NewPostBtn = styled("button", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "7px",
    height: "38px",
    padding: "0 16px",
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
});

const GridScroll = styled("div", {
  base: {
    flex: 1,
    minHeight: 0,
    overflowY: "auto",
  },
});

const Grid = styled("div", {
  base: {
    padding: "18px",
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(250px, 1fr))",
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
      boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-primary) 50%, transparent)",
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
      gap: "6px",
      padding: "12px",
      "& .title": {
        fontSize: "14px",
        fontWeight: 700,
        color: "var(--md-sys-color-on-surface)",
        overflow: "hidden",
        textOverflow: "ellipsis",
        whiteSpace: "nowrap",
      },
      "& .body": {
        margin: 0,
        fontSize: "12.5px",
        color: "var(--md-sys-color-on-surface-variant)",
        display: "-webkit-box",
        WebkitLineClamp: 2,
        WebkitBoxOrient: "vertical",
        overflow: "hidden",
      },
      "& .foot": {
        display: "flex",
        alignItems: "center",
        gap: "7px",
        marginTop: "2px",
        fontSize: "12px",
        color: "var(--md-sys-color-on-surface-variant)",
        "& .author": { flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
        "& .replies": { display: "inline-flex", alignItems: "center", gap: "4px", fontWeight: 700 },
      },
    },
  },
});

const ComposerModal = styled("div", {
  base: {
    width: "min(520px, 90vw)",
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    "& .head": {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      color: "var(--md-sys-color-on-surface)",
      "& h3": { margin: 0, fontSize: "18px", fontWeight: 800 },
    },
    "& .field": {
      width: "100%",
      padding: "10px 12px",
      border: "none",
      borderRadius: "10px",
      outline: "none",
      font: "inherit",
      fontSize: "14px",
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-highest)",
      "&.area": { resize: "vertical", minHeight: "72px" },
    },
    "& .err": { margin: 0, fontSize: "13px", color: "var(--md-sys-color-error)" },
    "& .actions": {
      display: "flex",
      justifyContent: "flex-end",
      gap: "8px",
      marginTop: "4px",
      "& button": {
        height: "38px",
        padding: "0 16px",
        border: "none",
        borderRadius: "10px",
        font: "inherit",
        fontSize: "13.5px",
        fontWeight: 700,
        cursor: "pointer",
      },
      "& .cancel": {
        background: "var(--md-sys-color-surface-container-high)",
        color: "var(--md-sys-color-on-surface)",
      },
      "& .submit": {
        background: "var(--md-sys-color-primary)",
        color: "var(--md-sys-color-on-primary)",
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
    gap: "6px",
    padding: "22px 16px",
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
      width: "74px",
      height: "74px",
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

const DetailModal = styled("div", {
  base: {
    width: "min(960px, 92vw)",
    height: "min(640px, 85vh)",
    display: "grid",
    gridTemplateColumns: "1.35fr 1fr",
    overflow: "hidden",
    borderRadius: "16px",
    background: "var(--md-sys-color-surface-container)",
    "& .viewer": {
      position: "relative",
      display: "grid",
      placeItems: "center",
      background: "#09090b",
      overflow: "hidden",
      "& img, & video": { maxWidth: "100%", maxHeight: "100%", objectFit: "contain" },
      "& .nav": {
        position: "absolute",
        top: "50%",
        transform: "translateY(-50%)",
        width: "36px",
        height: "36px",
        display: "grid",
        placeItems: "center",
        border: "none",
        borderRadius: "50%",
        cursor: "pointer",
        color: "#fff",
        background: "rgba(0,0,0,0.6)",
        "&.prev": { left: "12px" },
        "&.next": { right: "12px" },
      },
    },
    "& .side": {
      display: "flex",
      flexDirection: "column",
      minHeight: 0,
      borderLeft: "1px solid color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
      "& .side-head": {
        display: "flex",
        alignItems: "center",
        gap: "10px",
        padding: "14px 16px",
        borderBottom: "1px solid color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
        "& .who": {
          flex: 1,
          minWidth: 0,
          display: "flex",
          flexDirection: "column",
          "& strong": { fontSize: "14px", fontWeight: 700 },
          "& span": { fontSize: "12.5px", color: "var(--md-sys-color-on-surface-variant)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
        },
        "& .close": {
          display: "grid",
          placeItems: "center",
          width: "32px",
          height: "32px",
          border: "none",
          borderRadius: "8px",
          cursor: "pointer",
          color: "var(--md-sys-color-on-surface-variant)",
          background: "transparent",
          _hover: { background: "var(--md-sys-color-surface-container-highest)" },
        },
      },
      "& .caption": {
        padding: "12px 16px",
        fontSize: "13.5px",
        color: "var(--md-sys-color-on-surface)",
        borderBottom: "1px solid color-mix(in srgb, var(--md-sys-color-on-surface) 6%, transparent)",
      },
      "& .replies-list": {
        flex: 1,
        overflowY: "auto",
        padding: "14px 16px",
        display: "flex",
        flexDirection: "column",
        gap: "12px",
        "& .no-rep": { fontSize: "13px", color: "var(--md-sys-color-on-surface-variant)", textAlign: "center", marginTop: "24px" },
        "& .rep": {
          display: "flex",
          gap: "10px",
          alignItems: "flex-start",
          "& .rbody": {
            display: "flex",
            flexDirection: "column",
            gap: "2px",
            fontSize: "13px",
            "& strong": { fontWeight: 700 },
            "& span": { color: "var(--md-sys-color-on-surface-variant)", wordBreak: "break-word" },
          },
        },
      },
      "& .reply-bar": {
        display: "flex",
        gap: "8px",
        padding: "12px",
        borderTop: "1px solid color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
        "& input": {
          flex: 1,
          height: "36px",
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
          width: "36px",
          height: "36px",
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
  },
});
