import { For, Match, Show, Switch, createResource, createSignal } from "solid-js";

import { type RemoteChangelogPost, fetchChangelogPosts } from "@revolt/common/lib/gangio";

import { Trans } from "@lingui-solid/solid/macro";
import { css } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { CategoryButton, Column, Dialog, DialogProps } from "@revolt/ui";
import type { DialogAction } from "@revolt/ui/components/design/Dialog";

import { Markdown } from "@revolt/markdown";
import { Symbol } from "@revolt/ui/components/utils/Symbol";
import { Modals } from "../types";

/**
 * Changelog element
 */
type Element =
  | string
  | {
    type: "image";
    src: string;
  };

/**
 * Changelog post
 */
export interface ChangelogPost {
  icon: string;
  date: Date;
  link: string;
  title: string;
  content: Element[];
}

/**
 * Convert a post published from the admin panel
 * @param post Remote post
 * @returns Changelog post
 */
export function toChangelogPost(post: RemoteChangelogPost): ChangelogPost {
  return {
    icon: post.icon || "new_releases",
    date: new Date(post.date),
    link: post.link || "",
    title: post.title,
    content: [
      ...(post.image ? [{ type: "image" as const, src: post.image }] : []),
      ...splitImages(post.body),
    ],
  };
}

/**
 * Pull markdown images (![alt](https://...)) out of the text so they
 * render as real images (GIFs too) wherever they are placed
 * @param body Post text
 * @returns Text and image elements in order
 */
function splitImages(body: string): Element[] {
  const out: Element[] = [];
  const re = /!\[[^\]]*\]\((https?:\/\/[^\s)]+)\)/g;
  let last = 0;
  for (const m of body.matchAll(re)) {
    const text = body.slice(last, m.index).trim();
    if (text) out.push(text);
    out.push({ type: "image", src: m[1] });
    last = m.index! + m[0].length;
  }
  const rest = body.slice(last).trim();
  if (rest) out.push(rest);
  return out;
}

export const CHANGELOG_MODAL_CONST = {
  index: 0,
  until: new Date("2027-01-01T00:00:00.000Z"),
};

/**
 * Modal to display changelog
 */
export function ChangelogModal(
  props: DialogProps & Modals & { type: "changelog" },
) {
  const [log, setLog] = createSignal(props.initial);
  const [remote] = createResource(async () =>
    props.posts ?? (await fetchChangelogPosts()).map(toChangelogPost),
  );
  const ChangelogPosts = () => remote.error ? [] : remote() ?? [];

  /**
   * Get the currently selected log
   * @returns Log
   */
  const currentLog = () =>
    typeof log() !== "undefined" ? ChangelogPosts()[log()!] : undefined;

  const actions = () => {
    const actionList: DialogAction[] = [];
    if (currentLog()?.link) {
      actionList.push({
        text: <Trans>Read More</Trans>,
        onClick() {
          window.open(currentLog()?.link, "_blank");
        },
      });
    }
    actionList.push({ text: <Trans>Close</Trans> });

    if (currentLog() && ChangelogPosts().length > 1) {
      actionList.unshift({
        text: <Trans>All updates</Trans>,
        onClick() { setLog(undefined); return false; },
      });
    }
    return actionList;
  };

  return (
    <Dialog
      show={props.show}
      onClose={props.onClose}
      title={
        <div>
          <Trans>What's New</Trans>
          <Show when={currentLog()}>{post => (
            <div class={dateStyle}>{post().date.toLocaleDateString(undefined, { dateStyle: "long" })}</div>
          )}</Show>
        </div>
      }
      actions={actions()}
    >
      <div class={scrollArea}>
      <Switch
        fallback={
          <Column>
            <Show when={remote.loading}><Trans>Loading…</Trans></Show>
            <Show when={!!remote.error}><Trans>Could not load updates.</Trans></Show>
            <Show when={remote.state === "ready" && ChangelogPosts().length === 0}>
              <Trans>No updates yet.</Trans>
            </Show>
            <For each={ChangelogPosts()}>
              {(entry, index) => {
                /**
                 * Handle changing post
                 */
                const onClick = () => setLog(index());

                return (
                  <CategoryButton
                    icon={<Symbol>{entry.icon}</Symbol>}
                    onClick={onClick}
                  >
                    {entry.title} · {entry.date.toLocaleDateString()}
                  </CategoryButton>
                );
              }}
            </For>
          </Column>
        }
      >
        <Match when={currentLog()}>
          <RenderLog post={currentLog()!} />
        </Match>
      </Switch>
      </div>
    </Dialog>
  );
}

// Older posts sometimes use a bold line or an uppercase label instead of a heading.
function formatSections(text: string) {
  let fenced = false;
  return text.split("\n").map(line => {
    if (/^\s*(?:`{3}|~~~)/.test(line)) fenced = !fenced;
    if (fenced) return line;
    const bold = /^\*\*([^*]{1,100})\*\*\s*$/.exec(line);
    if (bold) return "### " + bold[1];
    if (/^\p{Lu}[\p{Lu}\d ’'!?-]{4,80}$/u.test(line)) return "### " + line;
    return line;
  }).join("\n");
}

/**
 * Render a single changelog post
 */
function RenderLog(props: { post: ChangelogPost }) {
  return (
    <Column gap="sm">
      <h2>{props.post.title}</h2>
      <For each={props.post.content}>
        {(entry) => (
          <Switch>
            <Match when={typeof entry === "string"}>
              <Markdown content={formatSections(entry as string)} />
            </Match>
            <Match when={typeof entry === "object" && entry.type === "image"}>
              <Show
                when={/\.(webm|mp4)(\?|$)/i.test((entry as { src: string }).src)}
                fallback={<Image src={(entry as { src: string }).src} loading="lazy" />}
              >
                <Video src={(entry as { src: string }).src} autoplay loop muted playsinline />
              </Show>
            </Match>
          </Switch>
        )}
      </For>
    </Column>
  );
}

/**
 * Image wrapper
 */
const Image = styled("img", {
  base: {
    display: "block",
    width: "100%",
    borderRadius: "var(--borderRadius-md)",
  },
});

const Video = styled("video", {
  base: {
    display: "block",
    width: "100%",
    borderRadius: "var(--borderRadius-md)",
  },
});

/**
 * Scrollable body that stays inside the dialog (never scrolls the page)
 */
const dateStyle = css({
  fontSize: "14px", fontWeight: 500, marginTop: "4px",
  color: "var(--md-sys-color-on-surface-variant)",
});

const scrollArea = css({
  width: "min(510px, 72vw)",
  paddingBlock: "14px",
  borderBlock: "1px solid var(--gangio-divider)",
  lineHeight: "1.55",
  "& :is(h1,h2,h3,h4,h5,h6)": {
    display: "flex", alignItems: "center", gap: "12px",
    fontSize: "16px", fontWeight: 800, lineHeight: "1.35",
    color: "var(--md-sys-color-primary)", marginBlock: "10px 4px",
    "&::after": { content: '""', height: "1px", flex: 1, minWidth: "20px", background: "currentColor", opacity: 0.35 },
  },
  "& p": { marginBlock: "4px 8px" },
  maxHeight: "min(60vh, 520px)",
  overflowY: "auto",
  overscrollBehavior: "contain",
  paddingInlineEnd: "8px",
  // thin accent scrollbar like the rest of the app, no grey track or arrows
  scrollbarColor: "color-mix(in srgb, var(--md-sys-color-primary) 70%, transparent) transparent",
  wordBreak: "break-word",
  "& pre": { whiteSpace: "pre-wrap" },
  "& img": { maxWidth: "100%" },
});
