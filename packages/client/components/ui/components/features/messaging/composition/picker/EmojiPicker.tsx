import {
  For,
  Match,
  Show,
  Switch,
  createMemo,
  createSignal,
  useContext,
} from "solid-js";

import { VirtualContainer } from "@minht11/solid-virtual-container";
import { Emoji, Server } from "stoat.js";
import { cva } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { UnicodeEmoji } from "@revolt/markdown/emoji";
import { UNICODE_EMOJI_PACK_PUA } from "@revolt/markdown/emoji/UnicodeEmoji";
import { useState } from "@revolt/state";
import { Avatar, Ripple, TextField } from "@revolt/ui/components/design";
import { Row } from "@revolt/ui/components/layout";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import emojiMapping from "../../../../../emojiMapping.json";

import {
  CompositionMediaPickerContext,
  compositionContent,
} from "./CompositionMediaPicker";

type Item =
  | {
      /**
       * Server header
       */
      t: 0;
      server: Server;
    }
  | {
      /**
       * Spacing element
       */
      t: 1;
    }
  | {
      /**
       * Custom emoji
       */
      t: 2;
      emoji: Emoji;
    }
  | {
      /**
       * Title header
       */
      t: 3;
      title: string;
    }
  | {
      /**
       * Unicode emoji
       */
      t: 4;
      name: string;
      text: string;
    };

const COLUMNS = 9;
const CELL = 40;
const RECENT_KEY = "gangio:recent-emoji";

type Recent = { id: string } | { name: string; text: string };

function readRecent(): Recent[] {
  try {
    const list = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
    return Array.isArray(list) ? list.slice(0, COLUMNS * 2) : [];
  } catch {
    return [];
  }
}

/** Remember an emoji someone picked, newest first */
function rememberEmoji(entry: Recent) {
  const key = (e: Recent) => ("id" in e ? e.id : e.text);
  const next = [entry, ...readRecent().filter((e) => key(e) !== key(entry))].slice(0, COLUMNS * 2);
  localStorage.setItem(RECENT_KEY, JSON.stringify(next));
}

type Section = { key: string; row: number; server?: Server; label: string };

export function EmojiPicker() {
  const client = useClient();
  const state = useState();

  const [filter, setFilter] = createSignal("");

  let emojiScrollTargetElement!: HTMLDivElement;

  const pad = (items: Item[]) => {
    while (items.length % COLUMNS) items.push({ t: 1 });
  };

  const built = createMemo(() => {
    const filterText = filter().toLowerCase();

    if (filterText) {
      return {
        sections: [] as Section[],
        items: [
          ...state.ordering
            .orderedServers(client())
            .flatMap((server) =>
              server.emojis
                .filter((emoji) => emoji.name.toLowerCase().includes(filterText))
                .map((emoji) => ({ t: 2, emoji })),
            ),
          ...Object.entries(emojiMapping)
            .filter(([name]) => name.toLowerCase().includes(filterText))
            .map(([name, text]) => ({ t: 4, name, text })),
        ] as Item[],
      };
    }

    const items: Item[] = [];
    const sections: Section[] = [];

    // recently used, so the usual ones are one click away
    const recent = readRecent()
      .map((r): Item | undefined => {
        if ("id" in r) {
          const emoji = client().emojis.get(r.id);
          return emoji ? { t: 2, emoji } : undefined;
        }
        return { t: 4, name: r.name, text: r.text };
      })
      .filter((x): x is Item => !!x);
    if (recent.length) {
      sections.push({ key: "recent", row: 0, label: "Recent" });
      items.push({ t: 3, title: "Recent" });
      pad(items);
      items.push(...recent);
      pad(items);
    }

    for (const server of state.ordering.orderedServers(client())) {
      const emojis = server.emojis;
      if (emojis.length === 0) continue;

      sections.push({ key: server.id, row: items.length / COLUMNS, server, label: server.name });
      items.push({ t: 0, server });
      pad(items);
      for (const emoji of emojis) items.push({ t: 2, emoji });
      pad(items);
    }

    sections.push({ key: "default", row: items.length / COLUMNS, label: "Emoji" });
    items.push({ t: 3, title: "Emoji" });
    pad(items);

    for (const emoji of Object.entries(emojiMapping)) {
      items.push({ t: 4, name: emoji[0], text: emoji[1] as string });
    }

    return { items, sections };
  });

  const jump = (row: number) =>
    emojiScrollTargetElement.scrollTo({ top: row * CELL, behavior: "smooth" });

  return (
    <Stack>
      <TextField
        autoFocus
        variant="filled"
        placeholder="Search for emojis..."
        value={filter()}
        onMouseDown={(e) => {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
        }}
        onInput={(e) => setFilter(e.currentTarget.value)}
      />
      <Row class={compositionContent()}>
        <Show when={built().sections.length > 1}>
          <Rail use:invisibleScrollable>
            <For each={built().sections}>
              {(section) => (
                <button type="button" title={section.label} aria-label={section.label} onClick={() => jump(section.row)}>
                  <Switch>
                    <Match when={section.server}>
                      <Avatar
                        size={26}
                        shape="rounded-square"
                        src={section.server!.animatedIconURL}
                        fallback={section.server!.name}
                      />
                    </Match>
                    <Match when={section.key === "recent"}>
                      <Symbol size={20}>schedule</Symbol>
                    </Match>
                    <Match when={section.key === "default"}>
                      <Symbol size={20}>mood</Symbol>
                    </Match>
                  </Switch>
                </button>
              )}
            </For>
          </Rail>
        </Show>
        <div
          ref={emojiScrollTargetElement}
          use:invisibleScrollable={{
            class: scrollContainer({ component: "emoji" }),
          }}
        >
          <VirtualContainer
            items={built().items}
            scrollTarget={emojiScrollTargetElement}
            itemSize={{ height: CELL, width: CELL }}
            crossAxisCount={() => COLUMNS}
          >
            {EmojiItem}
          </VirtualContainer>
        </div>
      </Row>
    </Stack>
  );
}

const Rail = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4px",
    flexShrink: 0,
    width: "42px",
    padding: "6px 4px",
    borderInlineEnd: "1px solid var(--gangio-divider)",
    "& button": {
      display: "grid",
      placeItems: "center",
      flexShrink: 0,
      width: "34px",
      height: "34px",
      border: "none",
      borderRadius: "8px",
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "transparent",
      transition: "background var(--transitions-fast), color var(--transitions-fast)",
      "&:hover": {
        color: "var(--md-sys-color-on-surface)",
        background: "color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
      },
    },
  },
});

const Stack = styled("div", {
  base: {
    minHeight: 0,
    display: "flex",
    flexDirection: "column",
  },
});

const scrollContainer = cva({
  base: {},
  variants: {
    component: {
      emoji: {
        flexGrow: 1,
      },
    },
  },
});

const EmojiItem = (props: { style: unknown; tabIndex: number; item: Item }) => {
  const state = useState();
  const { onTextReplacement } = useContext(CompositionMediaPickerContext);

  return (
    <EmojiOption
      style={props.style as never}
      type={props.item.t}
      tabIndex={props.tabIndex}
      role="listitem"
      onClick={() => {
        if (props.item.t === 2) {
          rememberEmoji({ id: props.item.emoji.id });
          onTextReplacement(`:${props.item.emoji.id}:`);
        }

        if (props.item.t === 4) {
          rememberEmoji({ name: props.item.name, text: props.item.text });
          onTextReplacement(
            `${UNICODE_EMOJI_PACK_PUA[state.settings.getValue("appearance:unicode_emoji")!] ?? ""}${props.item.text}`,
          );
        }
      }}
    >
      <Switch>
        <Match when={props.item.t === 0}>
          <ServerHeader server={(props.item as Item & { t: 0 }).server} />
        </Match>
        <Match when={props.item.t === 2}>
          <Ripple />
          <Show keyed when={(props.item as Item & { t: 2 }).emoji.id}>
            <img src={(props.item as Item & { t: 2 }).emoji.url} />
          </Show>
        </Match>
        <Match when={props.item.t === 3}>
          <span>{(props.item as Item & { t: 3 }).title}</span>
        </Match>
        <Match when={props.item.t === 4}>
          <Ripple />
          <Show keyed when={(props.item as Item & { t: 4 }).text}>
            <UnicodeEmoji
              emoji={(props.item as Item & { t: 4 }).text}
              pack={state.settings.getValue("appearance:unicode_emoji")}
            />
          </Show>
        </Match>
      </Switch>
    </EmojiOption>
  );
};

const EmojiOption = styled("div", {
  base: {},
  variants: {
    type: {
      0: {},
      1: {},
      2: {},
      3: {},
      4: {},
    },
  },
  compoundVariants: [
    {
      type: [0, 3],
      css: {
        display: "flex",
        alignItems: "center",
        gap: "8px",
        paddingInline: "var(--gap-md)",
        width: `calc(${CELL}px * ${COLUMNS}) !important`,
        fontSize: "11px",
        fontWeight: 700,
        letterSpacing: "0.04em",
        textTransform: "uppercase",
        color: "var(--md-sys-color-on-surface-variant)",
      },
    },
    {
      type: [2, 4],
      css: {
        width: "100%",
        cursor: "pointer",
        position: "relative",
        padding: "5px",
        borderRadius: "8px",
        transition: "background var(--transitions-fast), transform var(--transitions-fast)",
        "&:hover": {
          background: "color-mix(in srgb, var(--md-sys-color-on-surface) 9%, transparent)",
          transform: "scale(1.08)",
        },

        "--emoji-size": "100%",

        "& img": {
          width: "100%",
          height: "100%",
          objectFit: "contain",
        },
      },
    },
  ],
});

function ServerHeader(props: { server: Server }) {
  return (
    <Row align>
      <Avatar
        size={24}
        src={props.server.animatedIconURL}
        fallback={props.server.name}
      />
      <span>{props.server.name}</span>
    </Row>
  );
}
