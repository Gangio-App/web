import { Show, createEffect, createSignal, on, onCleanup } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { decodeTime } from "ulid";
import { Channel, Message } from "stoat.js";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

/** Show the recap when you've been away this long */
const AWAY_MS = 12 * 3600e3;

type Recap = {
  count: number;
  more: boolean;
  mentions: number;
  firstMention?: string;
  top?: { id: string; author: string; preview: string; reactions: number };
};

/** Plain-ish preview of a message for the recap */
const previewOf = (m: Message) =>
  (m.content ?? "")
    .replace(/[⁣​‌‍⁠⁢⁤]/g, "")
    .replace(/<@[A-Z0-9]{26}>/g, "@…")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 90) || (m.attachments?.length ? "📎" : "…");

/**
 * "While you were gone": after a long break, sum up what happened since your
 * last read message. Rule-based, all on this device.
 */
export function RecapCard(props: { channel: Channel; lastId: string; jump: (id: string) => void }) {
  const { t } = useLingui();
  const [hidden, setHidden] = createSignal(false);

  const away = () => {
    try {
      return Date.now() - decodeTime(props.lastId) > AWAY_MS;
    } catch {
      return false;
    }
  };

  const client = useClient();

  // loaded in the background: never holds up the channel while it loads
  const [recap, setRecap] = createSignal<Recap | null>(null);
  createEffect(
    on(
      () => props.lastId,
      (after) => {
        setRecap(null);
        if (!away()) return;
        let alive = true;
        build(after)
          .then((r) => alive && setRecap(r))
          .catch(() => undefined);
        onCleanup(() => (alive = false));
      },
    ),
  );

  async function build(after: string): Promise<Recap | null> {
    const messages = await props.channel.fetchMessages({ after, limit: 100, sort: "Oldest" });
    const me = client().user?.id;
    const others = messages.filter((m) => m.authorId !== me && !m.systemMessage);
    if (others.length < 5) return null; // not worth a recap

    const mentions = others.filter((m) => m.mentioned || (me && m.mentionIds?.includes(me)));
    let top: Recap["top"];
    for (const m of others) {
      let n = 0;
      for (const set of m.reactions.values()) n += set.size;
      if (n > 0 && (!top || n > top.reactions)) {
        top = {
          id: m.id,
          author: m.masquerade?.name ?? m.author?.displayName ?? m.author?.username ?? "",
          preview: previewOf(m),
          reactions: n,
        };
      }
    }
    return {
      count: others.length,
      more: messages.length >= 100,
      mentions: mentions.length,
      firstMention: mentions[0]?.id,
      top,
    };
  }

  return (
    <Show when={!hidden() && recap()}>
      {(r) => (
        <Card>
          <div class="head">
            <Symbol size={18} fill>
              history
            </Symbol>
            <strong>
              <Trans>While you were gone</Trans>
            </strong>
            <button class="close" aria-label={t`Dismiss`} onClick={() => setHidden(true)}>
              <Symbol size={16}>close</Symbol>
            </button>
          </div>
          <div class="stats">
            <button type="button" onClick={() => props.jump(props.lastId)}>
              <b>{r().more ? "100+" : r().count}</b>
              <span>
                <Trans>new messages</Trans>
              </span>
            </button>
            <button
              type="button"
              disabled={!r().firstMention}
              onClick={() => r().firstMention && props.jump(r().firstMention!)}
            >
              <b>{r().mentions}</b>
              <span>
                <Trans>mentions of you</Trans>
              </span>
            </button>
          </div>
          <Show when={r().top}>
            {(top) => (
              <button type="button" class="top" onClick={() => props.jump(top().id)}>
                <span class="label">
                  <Trans>Top reacted</Trans> · {top().reactions}
                </span>
                <span class="msg">
                  <strong>{top().author}</strong> {top().preview}
                </span>
              </button>
            )}
          </Show>
        </Card>
      )}
    </Show>
  );
}

const Card = styled("div", {
  base: {
    pointerEvents: "auto",
    margin: "8px 12px 0",
    padding: "10px 12px",
    borderRadius: "14px",
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container-high)",
    boxShadow: "0 10px 28px -10px rgba(0, 0, 0, 0.5), inset 0 0 0 1px rgba(255, 255, 255, 0.05)",
    animation: "gangioFadeUp 0.25s ease-out",
    "& .head": { display: "flex", alignItems: "center", gap: "8px", fontSize: "13.5px" },
    "& .head > :first-child": { color: "var(--md-sys-color-primary)" },
    "& .close": {
      all: "unset",
      cursor: "pointer",
      marginLeft: "auto",
      display: "grid",
      placeItems: "center",
      width: "24px",
      height: "24px",
      borderRadius: "8px",
      color: "var(--md-sys-color-on-surface-variant)",
      _hover: { background: "var(--md-sys-color-surface-container-highest)" },
    },
    "& .stats": { display: "flex", gap: "6px" },
    "& .stats button, & .top": {
      all: "unset",
      cursor: "pointer",
      boxSizing: "border-box",
      padding: "8px 10px",
      borderRadius: "10px",
      background: "var(--md-sys-color-surface-container)",
      _hover: { background: "var(--md-sys-color-surface-container-highest)" },
    },
    "& .stats button": { flex: 1, display: "flex", alignItems: "baseline", gap: "6px", fontSize: "12.5px" },
    "& .stats button:disabled": { cursor: "default", opacity: 0.6 },
    "& .stats b": { fontSize: "17px" },
    "& .stats span": { color: "var(--md-sys-color-on-surface-variant)" },
    "& .top": { display: "flex", flexDirection: "column", gap: "2px", minWidth: 0 },
    "& .top .label": {
      fontSize: "11px",
      fontWeight: 800,
      textTransform: "uppercase",
      letterSpacing: "0.05em",
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& .top .msg": { fontSize: "13px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" },
  },
});
