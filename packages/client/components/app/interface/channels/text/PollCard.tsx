import { For, Show, createMemo, createResource, createSignal, onCleanup } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { Poll, endPoll, livePoll, pollInfo, votePoll } from "@revolt/common/lib/gangio";
import { useState } from "@revolt/state";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

/**
 * A poll posted in a channel, with live vote bars
 */
export function PollCard(props: { id: string; channel: string }) {
  const { t } = useLingui();
  const state = useState();
  const client = useClient();
  const token = () => state.auth.getSession()?.token;

  const [poll, { mutate }] = createResource(
    () => props.id,
    (id) => pollInfo(token(), id, props.channel).catch(() => null),
  );
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal<string>();

  // tick so "ends in" stays fresh and the poll closes on time
  const [now, setNow] = createSignal(Date.now());
  const timer = setInterval(() => setNow(Date.now()), 30e3);
  onCleanup(() => clearInterval(timer));

  const live = () => livePoll(props.id);
  const counts = () => live()?.counts ?? poll()?.counts ?? {};
  const voters = () => live()?.voters ?? poll()?.voters ?? 0;
  const closed = () => {
    const p = poll();
    if (!p) return false;
    return p.closed || !!live()?.closed || (!!p.ends && new Date(p.ends).getTime() <= now());
  };
  const voted = () => (poll()?.mine.length ?? 0) > 0;
  const reveal = () => voted() || closed();
  const total = createMemo(() => Object.values(counts()).reduce((a, b) => a + b, 0));
  const top = createMemo(() => Math.max(0, ...Object.values(counts())));
  const pct = (id: string) => (total() ? Math.round(((counts()[id] ?? 0) / total()) * 100) : 0);

  async function vote(id: string) {
    const p = poll();
    if (!p || busy() || closed()) return;
    const mine = p.mine;
    const next = p.multi
      ? mine.includes(id) ? mine.filter((x) => x !== id) : [...mine, id]
      : mine.includes(id) ? [] : [id];
    setBusy(true);
    setError();
    try {
      mutate(await votePoll(token(), p.id, next));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function end() {
    setBusy(true);
    try {
      mutate(await endPoll(token(), props.id));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const votesText = () => {
    const n = voters();
    return n === 1 ? t`1 vote` : t`${n} votes`;
  };
  const endsText = (p: Poll) => {
    if (closed()) return t`Poll closed`;
    if (!p.ends) return p.multi ? t`Pick as many as you like` : t`Pick one`;
    const mins = Math.max(1, Math.round((new Date(p.ends).getTime() - now()) / 60e3));
    if (mins < 60) return t`${mins}m left`;
    const hours = Math.round(mins / 60);
    if (hours < 48) return t`${hours}h left`;
    const days = Math.round(hours / 24);
    return t`${days}d left`;
  };

  return (
    <Show
      when={poll()}
      fallback={
        <Card data-loading>
          <Show when={!poll.loading} fallback={<span class="muted"><Trans>Loading poll…</Trans></span>}>
            <span class="muted"><Trans>This poll isn't available</Trans></span>
          </Show>
        </Card>
      }
    >
      {(p) => (
        <Card data-closed={closed() ? "" : undefined}>
          <div class="head">
            <span class="eyebrow">
              <Symbol size={14}>ballot</Symbol>
              <Trans>Poll</Trans>
            </span>
            <h4>{p().question}</h4>
          </div>

          <div class="options">
            <For each={p().options}>
              {(o, i) => {
                const mine = () => p().mine.includes(o.id);
                const winner = () => closed() && total() > 0 && (counts()[o.id] ?? 0) === top();
                return (
                  <button
                    class="opt"
                    data-mine={mine() ? "" : undefined}
                    data-win={winner() ? "" : undefined}
                    data-reveal={reveal() ? "" : undefined}
                    disabled={busy() || closed()}
                    style={{ "animation-delay": `${i() * 35}ms` }}
                    onClick={() => vote(o.id)}
                  >
                    <span class="fill" style={{ width: reveal() ? `${pct(o.id)}%` : "0%" }} />
                    <span class={p().multi ? "mark sq" : "mark"}>
                      <Show when={mine()}>
                        <Symbol size={14} fill>check</Symbol>
                      </Show>
                    </span>
                    <span class="text">{o.text}</span>
                    <Show when={reveal()}>
                      <span class="pct">{pct(o.id)}%</span>
                    </Show>
                  </button>
                );
              }}
            </For>
          </div>

          <div class="foot">
            <span>
              {votesText()} · {endsText(p())}
            </span>
            <Show when={!closed() && p().author === client().user?.id}>
              <button class="end" disabled={busy()} onClick={end}>
                <Trans>End poll</Trans>
              </button>
            </Show>
          </div>
          <Show when={error()}>
            <span class="err">{error()}</span>
          </Show>
        </Card>
      )}
    </Show>
  );
}

const Card = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    width: "100%",
    maxWidth: "460px",
    marginBlock: "4px",
    padding: "14px",
    borderRadius: "16px",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container)",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 6%, transparent)",
    animation: "gangioFadeUp 0.3s ease-out both",

    "& .muted": { fontSize: "13px", color: "var(--md-sys-color-outline)" },
    "& .head": { display: "flex", flexDirection: "column", gap: "4px" },
    "& .eyebrow": {
      display: "inline-flex",
      alignItems: "center",
      gap: "4px",
      fontSize: "11px",
      fontWeight: 800,
      letterSpacing: "0.08em",
      textTransform: "uppercase",
      color: "var(--md-sys-color-primary)",
    },
    "& h4": { fontSize: "16px", fontWeight: 700, lineHeight: 1.35, wordBreak: "break-word" },

    "& .options": { display: "flex", flexDirection: "column", gap: "6px" },
    "& .opt": {
      position: "relative",
      overflow: "hidden",
      display: "flex",
      alignItems: "center",
      gap: "10px",
      minHeight: "42px",
      padding: "8px 12px",
      borderRadius: "12px",
      border: "none",
      cursor: "pointer",
      textAlign: "left",
      fontSize: "14px",
      fontWeight: 600,
      color: "inherit",
      background: "var(--md-sys-color-surface-container-high)",
      boxShadow: "inset 0 0 0 1px transparent",
      animation: "gangioFadeUp 0.3s ease-out both",
      transition: "box-shadow 0.15s, transform 0.12s, background 0.15s",
      _hover: { background: "var(--md-sys-color-surface-container-highest)" },
      _active: { transform: "scale(0.99)" },
      _disabled: { cursor: "default", transform: "none" },
    },
    "& .opt[data-mine]": { boxShadow: "inset 0 0 0 1.5px var(--md-sys-color-primary)" },
    "& .fill": {
      position: "absolute",
      inset: "0 auto 0 0",
      background: "color-mix(in srgb, var(--md-sys-color-primary) 18%, transparent)",
      transition: "width 0.7s cubic-bezier(.22,1,.36,1)",
      pointerEvents: "none",
    },
    "& .opt[data-mine] .fill": { background: "color-mix(in srgb, var(--md-sys-color-primary) 30%, transparent)" },
    "& .opt[data-win] .fill": { background: "color-mix(in srgb, #f59e0b 30%, transparent)" },
    "& .opt[data-win]": { boxShadow: "inset 0 0 0 1.5px #f59e0b" },
    "& .mark": {
      position: "relative",
      display: "grid",
      placeItems: "center",
      flexShrink: 0,
      width: "20px",
      height: "20px",
      borderRadius: "50%",
      boxShadow: "inset 0 0 0 2px var(--md-sys-color-outline)",
      color: "var(--md-sys-color-on-primary)",
      transition: "background 0.15s, box-shadow 0.15s",
    },
    "& .mark.sq": { borderRadius: "6px" },
    "& .opt[data-mine] .mark": { background: "var(--md-sys-color-primary)", boxShadow: "none" },
    "& .text": { position: "relative", flex: 1, minWidth: 0, wordBreak: "break-word" },
    "& .pct": { position: "relative", fontSize: "13px", fontWeight: 800, fontVariantNumeric: "tabular-nums", color: "var(--md-sys-color-outline)" },
    "& .opt[data-mine] .pct, & .opt[data-win] .pct": { color: "var(--md-sys-color-on-surface)" },

    "& .foot": { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px", fontSize: "12px", color: "var(--md-sys-color-outline)" },
    "& .end": {
      border: "none",
      background: "none",
      padding: 0,
      cursor: "pointer",
      fontSize: "12px",
      fontWeight: 700,
      color: "var(--md-sys-color-outline)",
      _hover: { color: "var(--md-sys-color-on-surface)", textDecoration: "underline" },
    },
    "& .err": { fontSize: "12px", fontWeight: 600, color: "var(--md-sys-color-error)" },
    "&[data-closed] h4": { opacity: 0.85 },
  },
});
