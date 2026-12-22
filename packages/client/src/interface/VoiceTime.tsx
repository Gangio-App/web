import { Show, createMemo, createSignal, onCleanup, onMount } from "solid-js";
import type { Channel } from "stoat.js";
import { useLingui } from "@lingui-solid/solid/macro";
import { SolidIcon } from "@revolt/ui/components/utils/SolidIcon";

const [now, setNow] = createSignal(Date.now());
let viewers = 0;
let tick: ReturnType<typeof setInterval>;
const starts = new WeakMap<Channel, { start: number; members: Set<number> }>();

function joined(date?: Date) {
  const value = date?.getTime();
  if (!value || value < 0) return;
  return value < 1e11 ? value * 1000 : value;
}

// Retain the first known start while participant sessions overlap.
function roomStart(channel: Channel) {
  const members = new Set<number>();
  for (const person of channel.voiceParticipants.values()) {
    const time = joined(person.joinedAt);
    if (time) members.add(time);
  }
  if (!members.size) {
    starts.delete(channel);
    return;
  }
  const previous = starts.get(channel);
  let start = Math.min(...members);
  if (previous && [...members].some(time => previous.members.has(time)))
    start = Math.min(start, previous.start);
  starts.set(channel, { start, members });
  return start;
}

function duration(ms: number) {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  const pad = (n: number) => String(n).padStart(2, "0");
  const hours = Math.floor(seconds / 3600);
  return (hours ? hours + ":" : "") + pad(Math.floor(seconds / 60) % 60) + ":" + pad(seconds % 60);
}

export function VoiceTime(props: { channel: Channel; userId?: string; icon?: boolean }) {
  const { t } = useLingui();
  const start = createMemo(() => props.userId
    ? joined(props.channel.voiceParticipants.get(props.userId)?.joinedAt)
    : roomStart(props.channel));
  onMount(() => {
    if (!viewers++) {
      setNow(Date.now());
      tick = setInterval(() => setNow(Date.now()), 1000);
    }
    onCleanup(() => { if (!--viewers) clearInterval(tick); });
  });
  const label = createMemo(() => {
    const time = new Date(start() ?? 0).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    return props.userId ? t`Joined at ${time}` : t`Call started around ${time}`;
  });
  return <Show when={start()} keyed>{time => (
    <time use:floating={{ tooltip: { placement: "top", content: label() } }} dateTime={new Date(time).toISOString()}
      style={{ display: "inline-flex", "align-items": "center", gap: "5px", "font-variant-numeric": "tabular-nums", "font-size": "12px", "font-weight": 600,
        "white-space": "nowrap", "flex-shrink": 0, color: "var(--gangio-voice-ok, #10b981)" }}>
      <Show when={props.icon}><SolidIcon name="clock" size={14} /></Show>
      {duration(now() - time)}
    </time>
  )}</Show>;
}
