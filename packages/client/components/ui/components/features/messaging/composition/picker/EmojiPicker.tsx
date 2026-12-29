import {
  For,
  Match,
  Show,
  Switch,
  createMemo,
  createSignal,
  useContext,
} from "solid-js";

import { useLingui } from "@lingui-solid/solid/macro";

import { VirtualContainer } from "@minht11/solid-virtual-container";
import { Emoji, Server } from "stoat.js";
import { cva } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { UnicodeEmoji } from "@revolt/markdown/emoji";
import {
  UNICODE_EMOJI_PACK_PUA,
  unicodeEmojiUrl,
} from "@revolt/markdown/emoji/UnicodeEmoji";
import { useState } from "@revolt/state";
import { Avatar } from "@revolt/ui/components/design";
import { Row } from "@revolt/ui/components/layout";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import emojiMapping from "../../../../../emojiMapping.json";

import {
  CompositionMediaPickerContext,
  PickerSearch,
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
const UNICODE_ITEMS = Object.entries(emojiMapping).map(
  ([name, text]): Extract<Item, { t: 4 }> => ({ t: 4, name, text }),
);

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

/** The emoji under the pointer, shown in the strip at the bottom */
type Hovered = { name: string; source?: string; url?: string; text?: string };
const [hovered, setHovered] = createSignal<Hovered>();

export function EmojiPicker() {
  const { t } = useLingui();
  const client = useClient();
  const state = useState();

  const [filter, setFilter] = createSignal("");
  const [row, setRow] = createSignal(0);
  setHovered();

  let emojiScrollTargetElement!: HTMLDivElement;

  const pad = (items: Item[]) => {
    while (items.length % COLUMNS) items.push({ t: 1 });
  };

  const serverEmojis = createMemo(() => {
    const byServer = new Map<string, Emoji[]>();
    for (const emoji of client().emojis.toList()) {
      const parent = emoji.parent;
      if (parent.type !== "Server") continue;
      const emojis = byServer.get(parent.id);
      if (emojis) emojis.push(emoji);
      else byServer.set(parent.id, [emoji]);
    }
    return byServer;
  });

  const built = createMemo(() => {
    const filterText = filter().toLowerCase();
    const emojisByServer = serverEmojis();

    if (filterText) {
      return {
        sections: [] as Section[],
        items: [
          ...state.ordering
            .orderedServers(client())
            .flatMap((server) =>
              (emojisByServer.get(server.id) ?? [])
                .filter((emoji) => emoji.name.toLowerCase().includes(filterText))
                .map((emoji) => ({ t: 2, emoji })),
            ),
          ...UNICODE_ITEMS.filter(({ name }) =>
            name.toLowerCase().includes(filterText),
          ),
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
      sections.push({ key: "recent", row: 0, label: t`Recently used` });
      items.push({ t: 3, title: t`Recently used` });
      pad(items);
      items.push(...recent);
      pad(items);
    }

    for (const server of state.ordering.orderedServers(client())) {
      const emojis = emojisByServer.get(server.id);
      if (!emojis?.length) continue;

      sections.push({ key: server.id, row: items.length / COLUMNS, server, label: server.name });
      items.push({ t: 0, server });
      pad(items);
      for (const emoji of emojis) items.push({ t: 2, emoji });
      pad(items);
    }

    sections.push({ key: "default", row: items.length / COLUMNS, label: t`Emoji` });
    items.push({ t: 3, title: t`Emoji` });
    pad(items);

    items.push(...UNICODE_ITEMS);

    return { items, sections };
  });

  const jump = (row: number) =>
    emojiScrollTargetElement.scrollTo({ top: row * CELL, behavior: "smooth" });

  /** The section being scrolled through, lit up on the rail */
  const active = () => {
    let key = built().sections[0]?.key;
    for (const s of built().sections) if (s.row <= row() + 0.5) key = s.key;
    return key;
  };

  return (
    <Stack>
      <PickerSearch
        placeholder={t`Find the perfect emoji`}
        value={filter()}
        onInput={(v) => {
          setFilter(v);
          setRow(0);
          emojiScrollTargetElement?.scrollTo({ top: 0 });
        }}
      />
      <Row class={compositionContent()} gap="none">
        <Show when={!filter() && built().sections.length > 1}>
          <Rail use:invisibleScrollable>
            <For each={built().sections}>
              {(section) => (
                <button
                  type="button"
                  aria-label={section.label}
                  data-on={active() === section.key ? "" : undefined}
                  use:floating={{ tooltip: { placement: "right", content: section.label } }}
                  onClick={() => jump(section.row)}
                >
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
        <div class={body}>
          <div
            ref={emojiScrollTargetElement}
            onScroll={(e) => setRow(e.currentTarget.scrollTop / CELL)}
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
          <Show when={filter() && built().items.length === 0}>
            <Empty>
              <span class="face">🔍</span>
              <strong>{t`No emoji found`}</strong>
              <span>{t`Try another word.`}</span>
            </Empty>
          </Show>
        </div>
      </Row>
      {/* the emoji under the pointer, big, with its name and where it's from */}
      <Inspector>
        <Show
          when={hovered()}
          keyed
          fallback={
            <span class="hint">
              <Symbol size={18}>touch_app</Symbol>
              {t`Shift-click to pick more than one`}
            </span>
          }
        >
          {(h) => (
            <>
              <span class="big">
                <Show
                  when={h.url}
                  fallback={
                    <UnicodeEmoji emoji={h.text!} pack={state.settings.getValue("appearance:unicode_emoji")} />
                  }
                >
                  <img src={h.url} alt="" />
                </Show>
              </span>
              <span class="txt">
                <strong>:{h.name}:</strong>
                <Show when={h.source}>
                  <span>{h.source}</span>
                </Show>
              </span>
            </>
          )}
        </Show>
      </Inspector>
    </Stack>
  );
}

const body = cva({
  base: {
    position: "relative",
    flex: 1,
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    padding: "4px 0 0 6px",
  },
})();

const Empty = styled("div", {
  base: {
    position: "absolute",
    inset: 0,
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: "4px",
    pointerEvents: "none",
    fontSize: "13px",
    color: "var(--md-sys-color-on-surface-variant)",
    animation: "gangioPopIn 0.3s ease-out",
    "& .face": { fontSize: "40px", marginBottom: "4px", animation: "gangioFloat 3s ease-in-out infinite" },
    "& strong": { fontSize: "15px", color: "var(--md-sys-color-on-surface)" },
  },
});

const Inspector = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    flexShrink: 0,
    height: "52px",
    padding: "0 14px",
    borderTop: "1px solid var(--gangio-divider, color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent))",
    background: "var(--md-sys-color-surface-container-low)",
    "& .hint": { display: "inline-flex", alignItems: "center", gap: "8px", fontSize: "12.5px", fontWeight: 600, color: "var(--md-sys-color-outline)" },
    "& .big": {
      display: "grid",
      placeItems: "center",
      width: "34px",
      height: "34px",
      flexShrink: 0,
      "--emoji-size": "30px",
      animation: "gangioPopIn 0.22s ease-out",
    },
    "& .big img": { width: "32px", height: "32px", objectFit: "contain" },
    "& .txt": { display: "flex", flexDirection: "column", minWidth: 0, lineHeight: 1.25 },
    "& .txt strong": { fontSize: "14px", fontWeight: 800, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
    "& .txt span": { fontSize: "12px", color: "var(--md-sys-color-on-surface-variant)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
  },
});

const Rail = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4px",
    flexShrink: 0,
    width: "48px",
    padding: "6px 6px 8px",
    background: "var(--md-sys-color-surface-container-low)",
    borderInlineEnd: "1px solid var(--gangio-divider, transparent)",
    "& button": {
      display: "grid",
      placeItems: "center",
      flexShrink: 0,
      width: "34px",
      height: "34px",
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "transparent",
      filter: "grayscale(0.6)",
      opacity: 0.75,
      transition: "background 0.15s, color 0.15s, filter 0.2s, opacity 0.2s, transform 0.2s cubic-bezier(.34,1.56,.64,1)",
      "&:hover": {
        color: "var(--md-sys-color-on-surface)",
        background: "color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
        filter: "none",
        opacity: 1,
        transform: "scale(1.06)",
      },
      "&:active": { transform: "scale(0.94)" },
    },
    "& button[data-on]": {
      color: "var(--md-sys-color-primary)",
      background: "color-mix(in srgb, var(--md-sys-color-primary) 16%, transparent)",
      filter: "none",
      opacity: 1,
    },
  },
});

const Stack = styled("div", {
  base: {
    // fill the picker so the grid keeps its height when a search finds nothing
    flex: 1,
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
  const client = useClient();
  const { onTextReplacement, close } = useContext(CompositionMediaPickerContext);

  const hover = () => {
    const item = props.item;
    if (item.t === 2) {
      const parent = item.emoji.parent as { type?: string; id?: string } | undefined;
      setHovered({
        name: item.emoji.name,
        url: item.emoji.url,
        source: parent?.type === "Server" || parent?.type === "server" ? client().servers.get(parent.id!)?.name : undefined,
      });
    } else if (item.t === 4) {
      setHovered({ name: item.name, text: item.text });
    }
  };

  return (
    <EmojiOption
      style={props.style as never}
      type={props.item.t}
      tabIndex={props.tabIndex}
      role="listitem"
      onMouseEnter={hover}
      onFocus={hover}
      onClick={(e) => {
        // shift keeps the picker open to add a few in a row
        if ((props.item.t === 2 || props.item.t === 4) && !e.shiftKey) setTimeout(close, 60);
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
          <Show keyed when={(props.item as Item & { t: 2 }).emoji.id}>
            <img src={(props.item as Item & { t: 2 }).emoji.url} />
          </Show>
        </Match>
        <Match when={props.item.t === 3}>
          <span>{(props.item as Item & { t: 3 }).title}</span>
        </Match>
        <Match when={props.item.t === 4}>
          <PickerUnicodeEmoji text={(props.item as Item & { t: 4 }).text} />
        </Match>
      </Switch>
    </EmojiOption>
  );
};

function PickerUnicodeEmoji(props: { text: string }) {
  const state = useState();
  const pack = () => state.settings.getValue("appearance:unicode_emoji");

  return (
    <Show keyed when={unicodeEmojiUrl(pack(), props.text)}>
      {(url) => {
        const [loaded, setLoaded] = createSignal(false);

        return (
          <EmojiPreview>
            <Show when={!loaded()}>
              <span>{props.text}</span>
            </Show>
            <img
              src={url}
              alt={props.text}
              draggable={false}
              loading="eager"
              decoding="async"
              onLoad={() => setLoaded(true)}
              style={{ visibility: loaded() ? "visible" : "hidden" }}
            />
          </EmojiPreview>
        );
      }}
    </Show>
  );
}

const EmojiPreview = styled("span", {
  base: {
    display: "grid",
    placeItems: "center",
    width: "100%",
    height: "100%",
    fontSize: "24px",
    lineHeight: 1,
    "& > *": { gridArea: "1 / 1" },
  },
});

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
        padding: "6px",
        borderRadius: "10px",
        transition: "background 0.12s",
        "& > *": { transition: "transform 0.22s cubic-bezier(.34,1.56,.64,1)" },
        "&:hover, &:focus-visible": {
          outline: "none",
          background: "color-mix(in srgb, var(--md-sys-color-primary) 16%, transparent)",
        },
        "&:hover > *": { transform: "scale(1.16) rotate(-4deg)" },
        "&:active > *": { transform: "scale(0.86)" },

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
