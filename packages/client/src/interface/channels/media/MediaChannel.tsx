import { For, Show, createResource, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import type { Channel } from "stoat.js";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { useState } from "@revolt/state";
import { Avatar, Header } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

/**
 * Media gallery channel: posts built around images and videos
 */
export function MediaChannel(props: { channel: Channel }) {
  const { t } = useLingui();
  const client = useClient();
  const state = useState();

  const [caption, setCaption] = createSignal("");
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal<string>();
  let fileInput!: HTMLInputElement;

  const [messages, { refetch }] = createResource(
    () => props.channel.id,
    async () => {
      const res = await props.channel.fetchMessages({ limit: 50 });
      return res ?? [];
    },
  );

  const mediaPosts = () =>
    (messages() ?? []).filter((m) => (m.attachments?.length ?? 0) > 0);

  async function uploadFiles(files: FileList | null) {
    if (!files?.length || busy()) return;
    setBusy(true);
    setError(undefined);
    try {
      const attachmentIds: string[] = [];
      for (const file of Array.from(files).slice(0, 5)) {
        const form = new FormData();
        form.append("file", file);
        const res = await fetch("/autumn/attachments", {
          method: "POST",
          headers: { "x-session-token": state.auth.getSession()?.token ?? "" },
          body: form,
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok || !body.id) throw new Error("Upload failed");
        attachmentIds.push(body.id);
      }
      await props.channel.sendMessage({
        content: caption().trim() || undefined,
        attachments: attachmentIds,
      });
      setCaption("");
      await refetch();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Wrap>
      <Header placement="primary">
        <Symbol size={22}>photo_library</Symbol>
        <span style={{ "margin-left": "8px" }}>{props.channel.name}</span>
      </Header>

      <Toolbar>
        <input
          ref={fileInput}
          type="file"
          accept="image/*,video/*"
          multiple
          style={{ display: "none" }}
          onChange={(e) => {
            void uploadFiles(e.currentTarget.files);
            e.currentTarget.value = "";
          }}
        />
        <input
          class="cap"
          value={caption()}
          placeholder={t`Add a caption for your media post…`}
          onInput={(e) => setCaption(e.currentTarget.value)}
        />
        <button type="button" class="post-btn" disabled={busy()} onClick={() => fileInput.click()}>
          <Symbol size={18}>add_photo_alternate</Symbol>
          <span>
            <Show when={!busy()} fallback={<Trans>Posting…</Trans>}>
              <Trans>New media post</Trans>
            </Show>
          </span>
        </button>
      </Toolbar>

      <Show when={error()}>
        <p class="err">{error()}</p>
      </Show>

      <Grid>
        <Show
          when={mediaPosts().length > 0}
          fallback={
            <Empty>
              <Symbol size={40}>photo_library</Symbol>
              <strong><Trans>No media posts yet</Trans></strong>
              <span><Trans>Share images or videos to start this media gallery.</Trans></span>
            </Empty>
          }
        >
          <For each={mediaPosts()}>
            {(msg) => {
              const first = () => msg.attachments?.[0];
              const isVideo = () => first()?.metadata?.type === "Video";
              const url = () => first()?.url ?? `/autumn/attachments/${first()?.id}`;
              const author = () => msg.author ?? client().users.get(msg.authorId);
              return (
                <PostCard>
                  <div class="media">
                    <Show
                      when={isVideo()}
                      fallback={<img src={url()} alt={msg.content || ""} loading="lazy" />}
                    >
                      <video src={url()} controls preload="metadata" />
                    </Show>
                  </div>
                  <div class="meta">
                    <Avatar size={24} src={author()?.animatedAvatarURL} fallback={author()?.displayName} />
                    <div class="txt">
                      <strong>{author()?.displayName || author()?.username || t`Member`}</strong>
                      <Show when={msg.content}>
                        <span>{msg.content}</span>
                      </Show>
                    </div>
                  </div>
                </PostCard>
              );
            }}
          </For>
        </Show>
      </Grid>
    </Wrap>
  );
}

const Wrap = styled("div", {
  base: {
    flex: 1,
    minHeight: 0,
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
    "& .err": { margin: "0 20px 8px", color: "var(--md-sys-color-error)", fontSize: "13px" },
  },
});

const Toolbar = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    padding: "12px 20px",
    borderBottom: "1px solid var(--gangio-divider)",
    "& .cap": {
      flex: 1,
      minWidth: 0,
      height: "38px",
      padding: "0 14px",
      border: "none",
      borderRadius: "10px",
      outline: "none",
      font: "inherit",
      fontSize: "14px",
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-high)",
    },
    "& .post-btn": {
      display: "inline-flex",
      alignItems: "center",
      gap: "8px",
      height: "38px",
      padding: "0 16px",
      border: "none",
      borderRadius: "10px",
      font: "inherit",
      fontSize: "13.5px",
      fontWeight: 800,
      cursor: "pointer",
      color: "var(--md-sys-color-on-primary)",
      background: "var(--md-sys-color-primary)",
      _hover: { filter: "brightness(1.08)" },
      _disabled: { opacity: 0.5, cursor: "default" },
    },
  },
});

const Grid = styled("div", {
  base: {
    flex: 1,
    overflowY: "auto",
    padding: "20px",
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))",
    alignContent: "start",
    gap: "16px",
  },
});

const PostCard = styled("div", {
  base: {
    borderRadius: "16px",
    overflow: "hidden",
    background: "var(--md-sys-color-surface-container)",
    boxShadow: "0 10px 30px -12px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.06)",
    display: "flex",
    flexDirection: "column",
    "& .media": {
      aspectRatio: "16 / 10",
      background: "var(--md-sys-color-surface-container-high)",
      overflow: "hidden",
      "& img, & video": { width: "100%", height: "100%", objectFit: "cover", display: "block" },
    },
    "& .meta": {
      display: "flex",
      alignItems: "center",
      gap: "10px",
      padding: "12px",
      "& .txt": { minWidth: 0, display: "flex", flexDirection: "column", gap: "2px" },
      "& strong": { fontSize: "13.5px", fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
      "& span": { fontSize: "12.5px", color: "var(--md-sys-color-on-surface-variant)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
    },
  },
});

const Empty = styled("div", {
  base: {
    gridColumn: "1 / -1",
    padding: "56px 20px",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    textAlign: "center",
    gap: "8px",
    color: "var(--md-sys-color-on-surface-variant)",
    "& strong": { fontSize: "16px", color: "var(--md-sys-color-on-surface)" },
    "& span": { fontSize: "13.5px" },
  },
});
