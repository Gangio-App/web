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
  const ChangelogPosts = () => remote() ?? [];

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

    // if (currentLog()) {
    //   actionList.push({
    //     text: <Trans>View older updates</Trans>,
    //     onClick: () => {
    //       setLog(undefined);
    //       return false;
    //     },
    //   });
    // }

    return actionList;
  };

  return (
    <Dialog
      show={props.show}
      onClose={props.onClose}
      title={
        <Switch fallback={<Trans>Changelog</Trans>}>
          <Match when={currentLog()}>{currentLog()!.title}</Match>
        </Switch>
      }
      actions={actions()}
    >
      <div class={scrollArea}>
      <Switch
        fallback={
          <Column>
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
                    {entry.title}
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

/**
 * Render a single changelog post
 */
function RenderLog(props: { post: ChangelogPost }) {
  return (
    <Column>
      <For each={props.post.content}>
        {(entry) => (
          <Switch>
            <Match when={typeof entry === "string"}>
              <Markdown content={entry as string} />
            </Match>
            <Match when={typeof entry === "object" && entry.type === "image"}>
              <Image src={(entry as { src: string }).src} loading="lazy" />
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

/**
 * Scrollable body that stays inside the dialog (never scrolls the page)
 */
const scrollArea = css({
  maxHeight: "min(60vh, 520px)",
  overflowY: "auto",
  overscrollBehavior: "contain",
  paddingInlineEnd: "8px",
  // thin accent scrollbar like the rest of the app, no grey track or arrows
  scrollbarWidth: "thin",
  scrollbarColor: "color-mix(in srgb, var(--md-sys-color-primary) 70%, transparent) transparent",
  wordBreak: "break-word",
  "& pre": { whiteSpace: "pre-wrap" },
  "& img": { maxWidth: "100%" },
});
