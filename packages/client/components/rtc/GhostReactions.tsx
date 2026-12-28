import { createEffect, createSignal, For, onCleanup, Show } from "solid-js";
import { RoomEvent, type Participant, type Room } from "livekit-client";
import { useState } from "@revolt/state";
import { checkGhost, GhostPicker, ghostMessage, faces } from "@revolt/app/interface/GhostStickers";

export function GhostReactions(props: { room?: Room; stream?: string; hide?: boolean }) {
  const state = useState();
  const topic = () => props.stream ? "ghost:stream:" + props.stream : "ghost:room";
  const [flights, setFlights] = createSignal<{ index: number; left: number }[]>([]);
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const decoder = new TextDecoder();
  let last = 0;
  function show(index: number) {
    const item = { index, left: 18 + Math.random() * 58 };
    setFlights(prev => [...prev.slice(-5), item]);
    const timer = setTimeout(() => {
      timers.delete(timer);
      setFlights(prev => prev.filter(f => f !== item));
    }, 2250);
    timers.add(timer);
  }
  createEffect(() => {
    const room = props.room, channel = topic();
    if (!room) return;
    let disposed = false;
    const cooldown = new Map<string, number>();
    const receive = async (data: Uint8Array, sender?: Participant, _kind?: unknown, tag?: string) => {
      if (tag !== channel || !sender || sender.isLocal || data.length > 64 || document.hidden) return;
      const match = ghostMessage.exec(decoder.decode(data));
      if (!match || Date.now() - (cooldown.get(sender.identity) ?? 0) < 1200 || flights().length >= 6) return;
      if (cooldown.size >= 128) cooldown.delete(cooldown.keys().next().value!);
      cooldown.set(sender.identity, Date.now());
      const valid = await checkGhost(state.auth.getSession()?.token, sender.identity, match[2]);
      if (valid && !disposed && flights().length < 6) show(+match[1]);
    };
    room.on(RoomEvent.DataReceived, receive);
    onCleanup(() => {
      disposed = true;
      room.off(RoomEvent.DataReceived, receive);
      timers.forEach(timer => clearTimeout(timer));
      timers.clear();
      setFlights([]);
    });
  });
  return <>
    <Show when={!props.hide}>
      <div class="snow-actions" classList={{room: !props.stream}} onClick={e => e.stopPropagation()}
        onPointerDown={e => e.stopPropagation()} onDblClick={e => e.stopPropagation()}>
        <GhostPicker mascot send={(i, receipt) => {
          const room = props.room;
          if (!room || Date.now() - last < 1200) return;
          last = Date.now();
          show(i);
          const data = new TextEncoder().encode("[Snow Day:" + i + ":" + receipt + "]");
          void room.localParticipant.publishData(data, { reliable: false, topic: topic() }).catch(() => {});
        }} />
      </div>
    </Show>
    <For each={flights()}>{item => {
      const face = faces[item.index];
      const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
      return <img class="snow-flight" style={{left:item.left+"%"}} alt=""
        src={"/stickers/snow-day/" + face + (still ? "-still.webp" : ".webp")} />;
    }}</For>
  </>;
}
