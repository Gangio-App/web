import {
  For,
  Match,
  Show,
  Switch,
  createEffect,
  createSignal,
  on,
  onCleanup,
} from "solid-js";
import { createStore } from "solid-js/store";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import type { Channel, Message } from "stoat.js";
import { styled } from "styled-system/jsx";

import { useGenesisTier } from "@revolt/app/interface/GenesisIcon";
import { useClient } from "@revolt/client";
import { CONFIGURATION } from "@revolt/common";
import { compressImage } from "@revolt/common/lib/compressImage";
import {
  GENESIS_UPLOAD_LIMIT,
  uploadLimitFor,
} from "@revolt/common/lib/gangio";
import { Dialog, humanFileSize } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

/** Most pictures and videos one message can carry */
export const MAX_FILES = CONFIGURATION.MAX_ATTACHMENTS;

interface Item {
  key: number;
  url: string;
  video: boolean;
  name: string;
  before: number;
  after?: number;
  progress: number;
  id?: string;
  error?: string;
}

let nextKey = 0;

/**
 * Create a post, or change the text of one. Files upload as soon as they are
 * added, so publishing is instant once they are through.
 */
export function PostDialog(props: {
  channel: Channel;
  show: boolean;
  onClose: () => void;
  tags: string[];
  /** Files dropped or pasted on the page */
  incoming?: File[];
  editing?: Message;
  onPublished?: (message: Message) => void;
}) {
  const { t } = useLingui();
  const client = useClient();
  const genesisTier = useGenesisTier();
  const [items, setItems] = createStore<Item[]>([]);
  const [picked, setPicked] = createSignal<number>();
  const [title, setTitle] = createSignal("");
  const [caption, setCaption] = createSignal("");
  const [tags, setTags] = createSignal<string[]>([]);
  const [over, setOver] = createSignal(false);
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal<string>();
  const uploads = new Map<number, XMLHttpRequest>();
  let input!: HTMLInputElement;

  const find = (key: number) => items.findIndex((item) => item.key === key);
  const patch = (key: number, change: Partial<Item>) => {
    const at = find(key);
    if (at >= 0) setItems(at, change);
  };
  const shown = () => items.find((item) => item.key === picked()) ?? items[0];
  const ready = () =>
    props.editing ? true : items.length > 0 && items.every((item) => item.id);

  function clear() {
    for (const xhr of uploads.values()) xhr.abort();
    uploads.clear();
    for (const item of items) URL.revokeObjectURL(item.url);
    setItems([]);
    setPicked();
    setTitle("");
    setCaption("");
    setTags([]);
    setError();
  }
  onCleanup(clear);

  // a post belongs to one channel, so is what was being written
  createEffect(on(() => props.channel.id, clear, { defer: true }));

  createEffect(
    on(
      () => props.editing,
      (message, before) => {
        if (message) {
          const [first, ...rest] = (message.content ?? "").split("\n");
          setTitle(first);
          // the tags stay in the caption here, so saving keeps them
          setCaption(rest.join("\n"));
          setError();
        } else if (before) {
          setTitle("");
          setCaption("");
        }
      },
    ),
  );

  createEffect(
    on(
      () => props.incoming,
      (files) => files?.length && add(files),
    ),
  );

  const sizeLimit = () =>
    Math.max(
      Number(CONFIGURATION.MAX_FILE_SIZE) || 0,
      uploadLimitFor(props.channel.serverId || undefined),
      genesisTier(client().user?.id) ? GENESIS_UPLOAD_LIMIT : 0,
    );

  function add(list: Iterable<File>) {
    setError();
    const media = [...list].filter((file) =>
      /^(image|video)\//.test(file.type),
    );
    const fits = media.slice(0, MAX_FILES - items.length);
    if (fits.length < media.length)
      setError(t`A post can have up to ${MAX_FILES} files.`);
    for (const file of fits) {
      const key = nextKey++;
      setItems(items.length, {
        key,
        url: URL.createObjectURL(file),
        video: file.type.startsWith("video/"),
        name: file.name,
        before: file.size,
        progress: 0,
      });
      void upload(key, file);
    }
  }

  async function upload(key: number, original: File) {
    const file = await compressImage(original);
    if (find(key) < 0) return;
    if (file.size > sizeLimit()) {
      return patch(key, {
        error: t`Too big. The limit is ${humanFileSize(sizeLimit())}.`,
      });
    }
    if (file !== original) patch(key, { after: file.size });
    const body = new FormData();
    body.set("file", file);
    const xhr = new XMLHttpRequest();
    uploads.set(key, xhr);
    xhr.upload.onprogress = (event) =>
      event.lengthComputable &&
      patch(key, { progress: event.loaded / event.total });
    xhr.onloadend = () => {
      uploads.delete(key);
      const id = xhr.status === 200 ? xhr.response?.id : undefined;
      patch(key, id ? { id, progress: 1 } : { error: t`Upload failed` });
    };
    xhr.open(
      "POST",
      `${client().configuration!.features.autumn.url}/attachments`,
    );
    const [header, value] = client().authenticationHeader;
    xhr.setRequestHeader(header, value);
    xhr.responseType = "json";
    xhr.send(body);
  }

  function remove(key: number) {
    uploads.get(key)?.abort();
    const at = find(key);
    if (at < 0) return;
    URL.revokeObjectURL(items[at].url);
    setItems((list) => list.filter((item) => item.key !== key));
    setError();
  }

  async function submit() {
    if (!ready() || busy()) return;
    setBusy(true);
    setError();
    const heading =
      title().trim() ||
      (caption().trim() || tags().length ? (items[0]?.name ?? "") : "");
    const content = [
      heading,
      caption().trim(),
      tags()
        .map((tag) => "#" + tag)
        .join(" "),
    ]
      .filter(Boolean)
      .join("\n");
    try {
      if (props.editing) {
        await props.editing.edit({ content });
      } else {
        const message = await props.channel.sendMessage({
          content: content || undefined,
          attachments: items.map((item) => item.id!),
        });
        clear();
        if (message) props.onPublished?.(message);
      }
      props.onClose();
    } catch {
      setError(t`Something went wrong, please try again later.`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog show={props.show} onClose={props.onClose} padding={0} wide>
      <Sheet
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
        onDragOver={(event) => {
          if (props.editing) return;
          event.preventDefault();
          setOver(true);
        }}
        onDragLeave={(event) =>
          !event.currentTarget.contains(event.relatedTarget as Node) &&
          setOver(false)
        }
        onDrop={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setOver(false);
          if (!props.editing) add(event.dataTransfer?.files ?? []);
        }}
      >
        <header>
          <Symbol size={20}>photo_library</Symbol>
          <strong>
            <Show when={props.editing} fallback={<Trans>New post</Trans>}>
              <Trans>Edit post</Trans>
            </Show>
          </strong>
          <button
            type="button"
            class="icon"
            aria-label={t`Close`}
            onClick={props.onClose}
          >
            <Symbol size={20}>close</Symbol>
          </button>
        </header>

        <div class="body">
          <Show when={!props.editing}>
            <input
              ref={input}
              type="file"
              accept="image/*,video/*"
              multiple
              hidden
              onChange={(event) => {
                add(event.currentTarget.files ?? []);
                event.currentTarget.value = "";
              }}
            />
            <Show
              when={shown()}
              fallback={
                <button
                  type="button"
                  class="drop"
                  data-over={over() ? "" : undefined}
                  onClick={() => input.click()}
                >
                  <span class="ico">
                    <Symbol size={28}>add_photo_alternate</Symbol>
                  </span>
                  <strong>
                    <Trans>Drop pictures or videos here</Trans>
                  </strong>
                  <span>
                    <Trans>
                      or click to choose. Up to {MAX_FILES} files per post.
                    </Trans>
                  </span>
                </button>
              }
            >
              {(item) => (
                <>
                  <div class="stage" data-over={over() ? "" : undefined}>
                    <Show
                      when={item().video}
                      fallback={<img src={item().url} alt={item().name} />}
                    >
                      <video src={item().url} controls muted />
                    </Show>
                    <span class="size" data-bad={item().error ? "" : undefined}>
                      <Show when={!item().error} fallback={item().error}>
                        {humanFileSize(item().before)}
                        <Show when={item().after}>
                          <Symbol size={14}>arrow_forward</Symbol>
                          <b>{humanFileSize(item().after!)} WebP</b>
                        </Show>
                      </Show>
                    </span>
                  </div>
                  <div class="strip">
                    <For each={items}>
                      {(entry) => (
                        <div
                          class="thumb"
                          data-on={entry.key === item().key ? "" : undefined}
                          data-bad={entry.error ? "" : undefined}
                        >
                          <button
                            type="button"
                            class="pick"
                            aria-label={entry.name}
                            onClick={() => setPicked(entry.key)}
                          >
                            <Show
                              when={entry.video}
                              fallback={<img src={entry.url} alt="" />}
                            >
                              <video src={entry.url} muted preload="metadata" />
                            </Show>
                          </button>
                          <Switch>
                            <Match when={entry.error}>
                              <span class="state">
                                <Symbol size={18}>error</Symbol>
                              </span>
                            </Match>
                            <Match when={!entry.id}>
                              <span class="bar">
                                <i
                                  style={{
                                    width: `${Math.max(6, entry.progress * 100)}%`,
                                  }}
                                />
                              </span>
                            </Match>
                          </Switch>
                          <button
                            type="button"
                            class="x"
                            aria-label={t`Remove`}
                            onClick={() => remove(entry.key)}
                          >
                            <Symbol size={14}>close</Symbol>
                          </button>
                        </div>
                      )}
                    </For>
                    <Show when={items.length < MAX_FILES}>
                      <button
                        type="button"
                        class="more"
                        aria-label={t`Add files`}
                        onClick={() => input.click()}
                      >
                        <Symbol size={22}>add</Symbol>
                      </button>
                    </Show>
                  </div>
                </>
              )}
            </Show>
          </Show>

          <label class="field">
            <span>
              <Trans>Title</Trans>
            </span>
            <input
              value={title()}
              maxLength={100}
              placeholder={t`Give your post a title`}
              onInput={(event) => setTitle(event.currentTarget.value)}
            />
          </label>
          <label class="field">
            <span>
              <Trans>Caption</Trans>
            </span>
            <textarea
              rows={3}
              value={caption()}
              maxLength={1800}
              placeholder={t`Say something about it`}
              onInput={(event) => setCaption(event.currentTarget.value)}
            />
          </label>
          <Show when={!props.editing && props.tags.length}>
            <div class="tags">
              <For each={props.tags}>
                {(tag) => (
                  <TagChip
                    type="button"
                    aria-pressed={tags().includes(tag)}
                    onClick={() =>
                      setTags((old) =>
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
            </div>
          </Show>
          <Show when={error()}>
            <span class="error" role="alert">
              {error()}
            </span>
          </Show>
        </div>

        <footer>
          <button type="button" class="ghost" onClick={props.onClose}>
            <Trans>Cancel</Trans>
          </button>
          <button type="submit" class="primary" disabled={!ready() || busy()}>
            <Switch fallback={<Trans>Publish post</Trans>}>
              <Match when={props.editing}>
                <Trans>Save</Trans>
              </Match>
              <Match when={busy()}>
                <Trans>Publishing…</Trans>
              </Match>
              <Match when={items.some((item) => !item.id && !item.error)}>
                <Trans>Uploading…</Trans>
              </Match>
            </Switch>
          </button>
        </footer>
      </Sheet>
    </Dialog>
  );
}

const line =
  "1px solid color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)";
const well =
  "var(--md-sys-color-surface-container-lowest, var(--md-sys-color-surface))";

/** Small tag that can be switched on; also used to filter the page */
export const TagChip = styled("button", {
  base: {
    height: "32px",
    padding: "0 12px",
    border: "none",
    borderRadius: "10px",
    cursor: "pointer",
    font: "inherit",
    fontSize: "13px",
    fontWeight: 700,
    color: "var(--md-sys-color-on-surface-variant)",
    background: "var(--md-sys-color-surface-container-high)",
    transition: "background 0.12s, color 0.12s",
    _hover: { color: "var(--md-sys-color-on-surface)" },
    "&[aria-pressed=true]": { color: "#fff", background: "#7C5CFF" },
  },
});

const Sheet = styled("form", {
  base: {
    display: "flex",
    flexDirection: "column",
    width: "min(520px, calc(100vw - 32px))",
    maxHeight: "min(760px, calc(100dvh - 48px))",
    overflow: "hidden",
    borderRadius: "20px",
    background: "var(--md-sys-color-surface-container-high)",
    color: "var(--md-sys-color-on-surface)",
    "& header": {
      display: "flex",
      alignItems: "center",
      gap: "10px",
      flexShrink: 0,
      padding: "14px 12px 14px 18px",
      borderBottom: line,
      color: "var(--md-sys-color-on-surface-variant)",
      "& strong": {
        flex: 1,
        fontSize: "17px",
        fontWeight: 800,
        color: "var(--md-sys-color-on-surface)",
      },
      "& .icon": {
        display: "grid",
        placeItems: "center",
        width: "34px",
        height: "34px",
        border: "none",
        borderRadius: "10px",
        cursor: "pointer",
        color: "inherit",
        background: "none",
        _hover: {
          color: "var(--md-sys-color-on-surface)",
          background: "var(--md-sys-color-surface-container-highest)",
        },
      },
    },
    "& .body": {
      display: "flex",
      flexDirection: "column",
      gap: "14px",
      minHeight: 0,
      overflowY: "auto",
      padding: "18px",
    },
    "& .drop": {
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      gap: "5px",
      padding: "34px 20px",
      border:
        "2px dashed color-mix(in srgb, var(--md-sys-color-on-surface) 16%, transparent)",
      borderRadius: "14px",
      cursor: "pointer",
      font: "inherit",
      color: "var(--md-sys-color-on-surface-variant)",
      background: well,
      transition: "border-color 0.15s, background 0.15s",
      _hover: { borderColor: "color-mix(in srgb, #7C5CFF 70%, transparent)" },
      "&[data-over]": {
        borderColor: "#7C5CFF",
        background: "color-mix(in srgb, #7C5CFF 12%, transparent)",
      },
      "& .ico": {
        display: "grid",
        placeItems: "center",
        width: "56px",
        height: "56px",
        marginBottom: "6px",
        borderRadius: "50%",
        color: "var(--md-sys-color-on-surface)",
        background: "var(--md-sys-color-surface-container-highest)",
      },
      "& strong": {
        fontSize: "15.5px",
        fontWeight: 700,
        color: "var(--md-sys-color-on-surface)",
      },
      "& span:not(.ico)": { fontSize: "13px" },
    },
    "& .stage": {
      position: "relative",
      display: "grid",
      placeItems: "center",
      flexShrink: 0,
      height: "min(260px, 34dvh)",
      overflow: "hidden",
      borderRadius: "14px",
      background: well,
      "&[data-over]": { boxShadow: "inset 0 0 0 2px #7C5CFF" },
      "& img, & video": { width: "100%", height: "100%", objectFit: "contain" },
      "& .size": {
        position: "absolute",
        top: "10px",
        left: "10px",
        display: "inline-flex",
        alignItems: "center",
        gap: "5px",
        padding: "4px 9px",
        borderRadius: "8px",
        fontSize: "12px",
        fontWeight: 600,
        color: "#fff",
        background: "rgba(0, 0, 0, 0.72)",
        "&[data-bad]": { background: "#e5484d" },
      },
    },
    "& .strip": {
      display: "flex",
      flexWrap: "wrap",
      gap: "8px",
      flexShrink: 0,
    },
    "& .thumb": {
      position: "relative",
      width: "64px",
      height: "64px",
      overflow: "hidden",
      borderRadius: "12px",
      background: well,
      "&[data-on]::after": {
        content: '""',
        position: "absolute",
        inset: 0,
        borderRadius: "12px",
        boxShadow: "inset 0 0 0 2px #7C5CFF",
        pointerEvents: "none",
      },
      "& .pick": {
        display: "block",
        width: "100%",
        height: "100%",
        padding: 0,
        border: "none",
        cursor: "pointer",
        background: "none",
      },
      "& img, & video": { width: "100%", height: "100%", objectFit: "cover" },
      "&[data-bad] img, &[data-bad] video": { opacity: 0.35 },
      "& .state": {
        position: "absolute",
        inset: 0,
        display: "grid",
        placeItems: "center",
        color: "#e5484d",
        pointerEvents: "none",
      },
      "& .bar": {
        position: "absolute",
        left: "6px",
        right: "6px",
        bottom: "6px",
        height: "4px",
        overflow: "hidden",
        borderRadius: "2px",
        background: "rgba(0, 0, 0, 0.6)",
      },
      "& .bar i": {
        display: "block",
        height: "100%",
        borderRadius: "2px",
        background: "#7C5CFF",
        transition: "width 0.2s",
      },
      "& .x": {
        position: "absolute",
        zIndex: 1,
        top: "4px",
        right: "4px",
        display: "grid",
        placeItems: "center",
        width: "20px",
        height: "20px",
        padding: 0,
        border: "none",
        borderRadius: "7px",
        cursor: "pointer",
        color: "#fff",
        background: "rgba(0, 0, 0, 0.72)",
        _hover: { background: "#e5484d" },
      },
    },
    "& .more": {
      display: "grid",
      placeItems: "center",
      width: "64px",
      height: "64px",
      border: "none",
      borderRadius: "12px",
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "var(--md-sys-color-surface-container-highest)",
      _hover: { color: "var(--md-sys-color-on-surface)" },
    },
    "& .field": {
      display: "flex",
      flexDirection: "column",
      gap: "6px",
      flexShrink: 0,
      "& > span": { fontSize: "14px", fontWeight: 700 },
      "& input, & textarea": {
        width: "100%",
        padding: "11px 12px",
        border: "none",
        borderRadius: "12px",
        outline: "none",
        resize: "none",
        font: "inherit",
        fontSize: "15px",
        color: "var(--md-sys-color-on-surface)",
        background: well,
        boxShadow:
          "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 10%, transparent)",
        "&:focus": { boxShadow: "inset 0 0 0 1.5px #7C5CFF" },
      },
    },
    "& .tags": {
      display: "flex",
      flexWrap: "wrap",
      gap: "6px",
      "& button[aria-pressed=false]": {
        background: "var(--md-sys-color-surface-container-highest)",
      },
    },
    "& .error": { fontSize: "13px", fontWeight: 600, color: "#e5484d" },
    "& footer": {
      display: "flex",
      justifyContent: "flex-end",
      gap: "8px",
      flexShrink: 0,
      padding: "12px 18px",
      borderTop: line,
      "& button": {
        height: "38px",
        padding: "0 16px",
        border: "none",
        borderRadius: "10px",
        cursor: "pointer",
        font: "inherit",
        fontSize: "14px",
        fontWeight: 700,
      },
      "& .ghost": {
        color: "var(--md-sys-color-on-surface)",
        background: "none",
        _hover: { background: "var(--md-sys-color-surface-container-highest)" },
      },
      "& .primary": {
        minWidth: "120px",
        color: "#fff",
        background: "#7C5CFF",
        _hover: { filter: "brightness(1.08)" },
        _disabled: { opacity: 0.5, cursor: "default", filter: "none" },
      },
    },
  },
});
