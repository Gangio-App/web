import { For, Show, createEffect, createMemo, createSignal, on, onCleanup, onMount, untrack } from "solid-js";

import { useLingui } from "@lingui-solid/solid/macro";
import { API } from "stoat.js";
import { styled } from "styled-system/jsx";

import { Emoji } from "@revolt/markdown";
import { useUsers } from "@revolt/markdown/users";
import { Ripple, Text } from "@revolt/ui/components/design";
import { Tooltip } from "@revolt/ui/components/floating";
import { Row } from "@revolt/ui/components/layout";

import MdAdd from "@material-design-icons/svg/outlined/add.svg?component-solid";

import { startsWithPackPUA } from "@revolt/markdown/emoji/UnicodeEmoji";
import { CompositionMediaPicker } from "../composition";

interface Props {
  /**
   * Reactions data
   */
  reactions?: Map<string, Set<string>>;

  /**
   * Interactions
   */
  interactions: API.Message["interactions"];

  /**
   * ID of current user
   */
  userId?: string;

  /**
   * Super reaction counts: { emoji: count }
   */
  supers?: Record<string, number>;

  /**
   * Latest super reaction burst on this message
   */
  burst?: { emoji: string; at: number };

  /**
   * Add a reaction
   * @param reaction ID
   */
  addReaction(reaction: string): void;

  /**
   * Super react (costs Gang Coins); hidden when not allowed
   */
  superReaction?(reaction: string): Promise<void>;

  /**
   * Send a GIF reaction
   * @param text Message
   */
  sendGIF(text: string): void;

  /**
   * Remove a reaction
   * @param reaction ID
   */
  removeReaction(reaction: string): void;
}

/**
 * Message reactions
 */
export function Reactions(props: Props) {
  const { t } = useLingui();
  /**
   * Determine two lists of 'required' and 'optional' reactions
   */
  const lists = createMemo(() => {
    const required = new Set<string>();
    const optional = new Set<string>();

    if (props.interactions?.reactions) {
      for (const reaction of props.interactions.reactions) {
        required.add(reaction);
      }
    }

    if (props.reactions) {
      for (const key of props.reactions.keys()) {
        if (!required.has(key)) {
          optional.add(key);
        }
      }
    }

    return {
      required: Array.from(required),
      optional: Array.from(optional),
    };
  });

  /**
   * Determine whether we are showing any reactions
   * @param both Whether to check if both are present
   * @returns Number of either required or optional if present
   */
  // reactions already there when the message renders don't animate in
  const [live, setLive] = createSignal(false);
  onMount(() => requestAnimationFrame(() => setLive(true)));

  const [superBusy, setSuperBusy] = createSignal(false);
  const [superError, setSuperError] = createSignal<string>();
  const superHint = () => t`Super react (50 Gang Coins)`;

  /** Normalise the picker's emoji, then react or super react */
  async function pick(raw: string, isSuper: boolean) {
    const emoji = raw.startsWith(":")
      ? raw.slice(1, raw.length - 1)
      : startsWithPackPUA(raw)
        ? raw.slice(1)
        : raw;
    if (!isSuper || !props.superReaction) return props.addReaction(emoji);
    setSuperBusy(true);
    setSuperError(undefined);
    try {
      await props.superReaction(emoji);
    } catch (e) {
      setSuperError(typeof e === "string" ? e : ((e as Error)?.message ?? t`Couldn't super react`));
      setTimeout(() => setSuperError(undefined), 4000);
    } finally {
      setSuperBusy(false);
    }
  }

  const hasReactions = (both?: boolean) => {
    const { required, optional } = lists();
    return both
      ? required.length && optional.length
      : required.length || optional.length;
  };

  return (
    <Show when={hasReactions()}>
      <List>
        <For each={lists().required}>
          {(entry) => (
            <Reaction
              reaction={entry}
              active={props.reactions?.get(entry)?.has(props.userId!)}
              users={props.reactions?.get(entry)}
              supers={props.supers?.[entry]}
              burst={props.burst?.emoji === entry ? props.burst.at : undefined}
              fresh={untrack(live)}
              addReaction={props.addReaction}
              removeReaction={props.removeReaction}
            />
          )}
        </For>
        <Show when={hasReactions(true)}>
          <Divider />
        </Show>
        <For each={lists().optional}>
          {(entry) => (
            <Reaction
              reaction={entry}
              active={props.reactions?.get(entry)?.has(props.userId!)}
              users={props.reactions?.get(entry)}
              supers={props.supers?.[entry]}
              burst={props.burst?.emoji === entry ? props.burst.at : undefined}
              fresh={untrack(live)}
              addReaction={props.addReaction}
              removeReaction={props.removeReaction}
            />
          )}
        </For>
        <CompositionMediaPicker
          onMessage={props.sendGIF}
          onTextReplacement={(emoji) => pick(emoji, false)}
        >
          {(triggerProps) => (
            <div ref={triggerProps.ref} onClick={triggerProps.onClickEmoji}>
              <AddReaction class="add">
                <Ripple />
                <MdAdd />
              </AddReaction>
            </div>
          )}
        </CompositionMediaPicker>
        <Show when={props.superReaction}>
          <CompositionMediaPicker
            onMessage={props.sendGIF}
            onTextReplacement={(emoji) => pick(emoji, true)}
          >
            {(triggerProps) => (
              <div ref={triggerProps.ref} onClick={triggerProps.onClickEmoji}>
                <Tooltip placement="top" content={superHint()}>
                  <AddReaction class="add super" data-busy={superBusy() ? "" : undefined}>
                    <Ripple />
                    <span class="spark">✦</span>
                  </AddReaction>
                </Tooltip>
              </div>
            )}
          </CompositionMediaPicker>
        </Show>
        <Show when={superError()}>
          <SuperError>{superError()}</SuperError>
        </Show>
      </List>
    </Show>
  );
}

/**
 * Render the reaction
 */
function Reaction(props: {
  reaction: string;
  active?: boolean;
  users?: Set<string>;
  supers?: number;
  burst?: number;
  fresh?: boolean;
  addReaction(id: string): void;
  removeReaction(id: string): void;
}) {
  const { t } = useLingui();

  // Play the burst when a super reaction lands (or landed just before the chip appeared)
  const [bursting, setBursting] = createSignal<number>();
  createEffect(
    on(
      () => props.burst,
      (at) => {
        if (!at || Date.now() - at > 2500) return;
        setBursting(at);
        const timer = setTimeout(() => setBursting((b) => (b === at ? undefined : b)), 1300);
        onCleanup(() => clearTimeout(timer));
      },
    ),
  );

  const superText = () => {
    const count = props.supers ?? 0;
    return count === 1 ? t`1 super reaction` : t`${count} super reactions`;
  };
  const users = useUsers(() => [...(props.users?.values() ?? [])]);
  const [pop, setPop] = createSignal(0);

  /**
   * Handle toggling reaction
   */
  function onClick() {
    if (props.active) {
      props.removeReaction(props.reaction);
    } else {
      // the emoji pops when you add yourself
      setPop((n) => n + 1);
      props.addReaction(props.reaction);
    }
  }

  /**
   * Generate list of users
   */
  const peopleList = () => {
    const all = users();
    const list = all.filter((user) => user);
    const unknown =
      all.filter((user) => !user).length + Math.max(0, list.length - 3);

    const usernames = list
      .slice(0, 2)
      .map((user) => user?.username)
      .join(", ");

    if (unknown) {
      if (usernames) {
        return t`${usernames} and ${unknown} others reacted`;
      } else if (unknown === 1) {
        return t`1 person reacted`;
      } else {
        return t`${unknown} reacted`;
      }
    } else {
      return t`${usernames} reacted`;
    }
  };

  return (
    <Tooltip
      placement="top"
      content={() => (
        <Row align gap="lg">
          <span style={{ "--emoji-size": "3em" }}>
            <Emoji emoji={props.reaction} />
          </span>
          <Text class="_messages">
            <PeopleList>{peopleList()}</PeopleList>
            <Show when={props.supers}>
              <SuperLine>✦ {superText()}</SuperLine>
            </Show>
          </Text>
        </Row>
      )}
      aria={peopleList()}
    >
      <ReactionWrap data-super={props.supers ? "" : undefined} data-fresh={props.fresh ? "" : undefined}>
        <ReactionBase
          active={props.active}
          onClick={onClick}
          role="button"
          aria-pressed={props.active ? "true" : "false"}
        >
          {/* keyed by the pop counter so each add replays the pop */}
          <For each={[pop()]}>
            {(n) => (
              <span class="emoji" data-pop={n ? "" : undefined}>
                <Emoji emoji={props.reaction} />
              </span>
            )}
          </For>
          <RollingCount value={props.users?.size || 0} fromZero={props.fresh} />
        </ReactionBase>
        {/* keyed by timestamp: each new burst mounts a fresh animation */}
        <For each={bursting() ? [bursting()!] : []}>
          {() => <SuperBurst emoji={props.reaction} />}
        </For>
      </ReactionWrap>
    </Tooltip>
  );
}

/**
 * A number that rolls up when it grows and down when it shrinks
 */
function RollingCount(props: { value: number; fromZero?: boolean }) {
  type Digit = { value: number; id: number; dir: "up" | "down"; leaving?: boolean };
  let id = 0;
  // a chip that just appeared counts up from 0
  let last = props.fromZero ? 0 : props.value;
  const [shown, setShown] = createSignal<Digit[]>([{ value: last, id: id++, dir: "up" }]);

  const roll = (value: number) => {
    if (value === last) return;
    const dir: Digit["dir"] = value > last ? "up" : "down";
    last = value;
    setShown((list) => [
      ...list.filter((d) => !d.leaving).map((d) => ({ ...d, dir, leaving: true })),
      { value, id: id++, dir },
    ]);
    const timer = setTimeout(() => setShown((list) => list.filter((d) => !d.leaving)), 260);
    onCleanup(() => clearTimeout(timer));
  };

  // track the previous value ourselves: on(..., { defer: true }) hands the
  // first change an undefined "previous", which skipped the first roll
  createEffect(() => roll(props.value));

  return (
    <Count>
      <For each={shown()}>
        {(d) => (
          <span class="digit" data-dir={d.dir} data-leaving={d.leaving ? "" : undefined}>
            {d.value}
          </span>
        )}
      </For>
    </Count>
  );
}

const Count = styled("span", {
  base: {
    position: "relative",
    display: "inline-grid",
    overflow: "hidden",
    minWidth: "0.75em",
    height: "1.25em",
    lineHeight: "1.25em",
    textAlign: "center",
    "& .digit": {
      gridArea: "1 / 1",
      animation: "gangioCountIn 0.26s cubic-bezier(.23, 1, .32, 1) both",
    },
    "& .digit[data-dir=down]": { animationName: "gangioCountInDown" },
    "& .digit[data-leaving]": { animationName: "gangioCountOut" },
    "& .digit[data-leaving][data-dir=down]": { animationName: "gangioCountOutDown" },
  },
});

/** Particle layout for a burst: evenly spread with a little jitter */
const PARTICLES = Array.from({ length: 12 }, (_, i) => {
  const angle = (i / 12) * Math.PI * 2 + (i % 2 ? 0.2 : -0.15);
  const dist = 34 + (i % 3) * 14;
  return {
    dx: `${Math.round(Math.cos(angle) * dist)}px`,
    dy: `${Math.round(Math.sin(angle) * dist - 10)}px`,
    s: [0.7, 1, 0.85][i % 3],
    r: `${(i % 2 ? 1 : -1) * (20 + i * 9)}deg`,
    delay: `${(i % 4) * 25}ms`,
  };
});

/**
 * Burst of emoji particles played on a super reaction
 */
function SuperBurst(props: { emoji: string }) {
  return (
    <BurstLayer aria-hidden="true">
      <span class="flash" />
      <For each={PARTICLES}>
        {(p) => (
          <span
            class="particle"
            style={{
              "--dx": p.dx,
              "--dy": p.dy,
              "--s": String(p.s),
              "--r": p.r,
              "animation-delay": p.delay,
            }}
          >
            <Emoji emoji={props.emoji} />
          </span>
        )}
      </For>
    </BurstLayer>
  );
}

const ReactionWrap = styled("div", {
  base: {
    position: "relative",
    display: "flex",
    borderRadius: "8px",
    // a reaction added while you watch springs in
    "&[data-fresh]": { animation: "gangioReactIn 0.32s cubic-bezier(.34, 1.56, .64, 1) both" },
    // super reacted: a thin animated gradient border drawn on the chip's own edge
    "&[data-super]": {
      boxShadow: "0 0 10px -4px rgba(255, 110, 150, 0.7)",
    },
    "&[data-super]::after": {
      content: '""',
      position: "absolute",
      inset: 0,
      zIndex: 1,
      pointerEvents: "none",
      borderRadius: "inherit",
      padding: "1.5px",
      backgroundImage: "linear-gradient(90deg, #ffb400, #ff5ca8, #8b5cf6, #ffb400)",
      backgroundSize: "200% 100%",
      animation: "gangioSuperSheen 3s linear infinite",
      WebkitMask: "linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)",
      WebkitMaskComposite: "xor",
      mask: "linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0)",
    },
    "&[data-super] > div:first-child": {
      backgroundImage: "linear-gradient(135deg, rgba(255, 180, 0, 0.10), rgba(255, 92, 168, 0.10))",
    },
  },
});

const BurstLayer = styled("div", {
  base: {
    position: "absolute",
    inset: 0,
    pointerEvents: "none",
    zIndex: 2,
    "& .flash": {
      position: "absolute",
      left: "50%",
      top: "50%",
      width: "34px",
      height: "34px",
      borderRadius: "50%",
      background: "radial-gradient(circle, rgba(255, 196, 0, 0.55), rgba(255, 92, 170, 0.25) 55%, transparent 70%)",
      animation: "gangioSuperFlash 0.6s ease-out both",
    },
    "& .particle": {
      position: "absolute",
      left: "50%",
      top: "50%",
      "--emoji-size": "18px",
      fontSize: "18px",
      lineHeight: 1,
      animation: "gangioSuperParticle 1.1s cubic-bezier(0.2, 0.7, 0.3, 1) both",
    },
    "& .particle img": { width: "18px", height: "18px", objectFit: "contain" },
  },
});

const SuperLine = styled("span", {
  base: {
    display: "block",
    marginTop: "2px",
    fontWeight: 700,
    color: "#ffc247",
  },
});

/**
 * Reaction styling
 */
const ReactionBase = styled("div", {
  base: {
    // for <Ripple />
    position: "relative",

    display: "flex",
    alignItems: "center",
    flexDirection: "row",
    gap: "6px",
    cursor: "pointer",
    userSelect: "none",
    verticalAlign: "middle",
    height: "30px",
    padding: "0 8px 0 6px",
    borderRadius: "8px",
    border: "1px solid transparent",

    fontSize: "14px",
    fontWeight: 600,
    fontFeatureSettings: "'tnum' 1",
    transition:
      "background-color var(--transitions-fast), border-color var(--transitions-fast), color var(--transitions-fast), transform 0.12s cubic-bezier(.23, 1, .32, 1)",
    // a small squish while pressed
    "&:active": { transform: "scale(0.94)" },

    "& .emoji": {
      display: "grid",
      placeItems: "center",
      width: "20px",
      height: "20px",
      "--emoji-size": "20px",
    },
    "& .emoji[data-pop]": {
      animation: "gangioEmojiPop 0.42s cubic-bezier(.34, 1.56, .64, 1)",
    },
    "& img": {
      width: "20px",
      height: "20px",
      objectFit: "contain",
    },
  },
  variants: {
    active: {
      true: {
        color: "var(--md-sys-color-on-surface)",
        background: "color-mix(in srgb, var(--md-sys-color-primary) 14%, transparent)",
        borderColor: "color-mix(in srgb, var(--md-sys-color-primary) 50%, transparent)",
        "&:hover": {
          background: "color-mix(in srgb, var(--md-sys-color-primary) 20%, transparent)",
          borderColor: "var(--md-sys-color-primary)",
        },
      },
      false: {
        color: "var(--md-sys-color-on-surface-variant)",
        background: "var(--md-sys-color-surface-container-high)",
        "&:hover": {
          color: "var(--md-sys-color-on-surface)",
          background: "var(--md-sys-color-surface-container-highest)",
          borderColor: "color-mix(in srgb, var(--md-sys-color-on-surface) 14%, transparent)",
        },
      },
    },
  },
  defaultVariants: {
    active: false,
  },
});

/**
 * Add reaction button styling
 */
const SuperError = styled("span", {
  base: {
    fontSize: "12px",
    fontWeight: 600,
    color: "#ef4444",
  },
});

const AddReaction = styled(ReactionBase, {
  base: {
    // for <Ripple />
    position: "relative",

    opacity: 0,
    justifyContent: "center",
    color: "var(--md-sys-color-on-surface-variant)",
    background: "var(--md-sys-color-surface-container-high)",
    height: "30px",
    width: "34px",
    padding: 0,
    transform: "scale(0.9)",
    transition:
      "opacity var(--transitions-fast), transform var(--transitions-fast), background-color var(--transitions-fast), color var(--transitions-fast)",
    "&:hover": {
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-highest)",
    },
    "& svg": { width: "18px", height: "18px", fill: "currentColor" },
    "&.super .spark": {
      fontSize: "16px",
      fontWeight: 900,
      backgroundImage: "linear-gradient(135deg, #ffb400, #ff5ca8, #8b5cf6)",
      backgroundClip: "text",
      color: "transparent",
    },
    "&[data-busy]": { opacity: "0.5 !important", pointerEvents: "none" },
  },
});

/**
 * List divider
 */
const Divider = styled("div", {
  base: {
    width: "1px",
    height: "14px",
    background: "var(--md-sys-color-outline-variant)",
  },
});

/**
 * Base component for the reactions list
 */
const List = styled("div", {
  base: {
    width: "100%",
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "4px",
    paddingTop: "4px",
    "&:hover .add": {
      opacity: 1,
      transform: "scale(1)",
    },
  },
});

/**
 * List of people who have reacted
 */
const PeopleList = styled("span", {
  base: {
    lineClamp: 2,
    // display: "-webkit-box",
    // WebkitLineClamp: 2,
    // WebkitBoxOrient: "vertical",
    maxWidth: "200px",
    overflow: "hidden",
    whiteSpace: "pre-wrap",
    textOverflow: "ellipsis",
  },
});
