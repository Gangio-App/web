import { createSignal } from "solid-js";
import { RoomEvent, type Room, type Participant } from "livekit-client";

const path = "/api/shop/public/stream-badges";
const [totals, setTotals] = createSignal<Record<string, number>>({});
const pending = new Set<string>();
const requested = new Map<string, number>();

export function streamSeconds(id: string) {
  if ((requested.get(id) ?? 0) < Date.now() && /^[0-9A-HJKMNP-TV-Z]{26}$/.test(id)) {
    requested.set(id, Date.now()+120000);
    pending.add(id);
    if (pending.size === 1) setTimeout(async () => {
      const ids = [...pending];
      pending.clear();
      while (ids.length) {
        const batch = ids.splice(0,50);
        try {
          const res = await fetch(path+"?ids="+batch.join(","));
          if (!res.ok) continue;
          const values = await res.json();
          setTotals(prev => {
            const next = {...prev};
            for (const id of batch) next[id] = Math.max(prev[id] || 0, values[id] || 0);
            return next;
          });
        } catch { /* optional profile data */ }
      }
    }, 40);
  }
  return totals()[id] || 0;
}

export async function reportStream(id:string, token:string | undefined, seconds:number) {
  if (!token) return;
  try {
    const res = await fetch(path,{method:"POST", headers:{"Content-Type":"application/json"},
      body:JSON.stringify({token,seconds}), keepalive:true});
    if (res.ok) {
      const data = await res.json();
      setTotals(prev => ({...prev,[id]:Math.max(prev[id] || 0,data.seconds)}));
    }
  } catch { /* don't interrupt a call */ }
}

// Listen independently of the visible call card so navigation doesn't pause a stream.
export function trackStream(room:Room, id:string, token:string | undefined) {
  const viewers = new Set<string>();
  const decoder = new TextDecoder();
  let elapsed = 0, last = performance.now();
  function sample() {
    const now = performance.now();
    if (viewers.size) elapsed += now-last;
    last = now;
  }
  function flush() {
    sample();
    const seconds = Math.floor(elapsed/1000);
    elapsed %= 1000;
    if (seconds) void reportStream(id,token,Math.min(seconds,60));
  }
  function receive(data:Uint8Array,p?:Participant,_kind?:unknown,topic?:string) {
    if (!p || p.isLocal || topic !== "gangio.watch") return;
    try {
      const msg = JSON.parse(decoder.decode(data));
      if (msg.streamer !== room.localParticipant.identity || typeof msg.watching !== "boolean") return;
      sample();
      if (msg.watching) viewers.add(p.identity);
      else viewers.delete(p.identity);
    } catch { /* unrelated packet */ }
  }
  function leave(p:Participant) { sample(); viewers.delete(p.identity); }
  function clear() { sample(); viewers.clear(); }
  function hello() {
    void room.localParticipant.publishData(new TextEncoder().encode('{"hello":true}'),
      { reliable:true, topic:"gangio.watch" }).catch(()=>{});
  }
  room.on(RoomEvent.DataReceived,receive).on(RoomEvent.ParticipantDisconnected,leave)
    .on(RoomEvent.Disconnected,clear).on(RoomEvent.Reconnecting,clear).on(RoomEvent.Reconnected,hello);
  hello();
  const timer = setInterval(flush,60000);
  return () => {
    clearInterval(timer);
    flush();
    room.off(RoomEvent.DataReceived,receive).off(RoomEvent.ParticipantDisconnected,leave)
      .off(RoomEvent.Disconnected,clear).off(RoomEvent.Reconnecting,clear).off(RoomEvent.Reconnected,hello);
  };
}
