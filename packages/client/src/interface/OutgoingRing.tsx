import { createEffect, createMemo, on, onCleanup } from "solid-js";

import { useClient } from "@revolt/client";
import { useVoice } from "@revolt/rtc";
import { loopRing, RING_TIME, setOutgoing } from "@revolt/rtc/ringing";

/**
 * The caller's side of a direct call: plays the calling sound until the other
 * person picks up, or for as long as their side rings. Renders nothing.
 */
export function OutgoingRing() {
  const voice = useVoice();
  const client = useClient();

  const call = createMemo(() => {
    const channel = voice.channel();
    return channel?.type === "DirectMessage" ? channel : undefined;
  });
  const answered = () => {
    const me = client().user?.id;
    return [...(call()?.voiceParticipants.keys() ?? [])].some((id) => id !== me);
  };
  // once they have been in the call it never rings again, even if they leave
  const waiting = createMemo<{ id?: string; open: boolean }>(
    (last) => {
      const id = call()?.id;
      const met = answered();
      return { id, open: !!id && !met && (last.id !== id || last.open) };
    },
    { open: false },
    { equals: (a, b) => a.id === b.id && a.open === b.open },
  );
  const ringing = createMemo(() =>
    waiting().open && voice.state() === "CONNECTED" ? waiting().id : undefined,
  );

  createEffect(
    on(ringing, (channelId) => {
      if (!channelId) return void setOutgoing(undefined);
      setOutgoing({ channelId, state: "ringing" });
      const stop = loopRing("outgoing_call", "/assets/web/sounds/call/ringback.mp3");
      const timer = setTimeout(() => {
        stop();
        setOutgoing({ channelId, state: "unanswered" });
      }, RING_TIME);
      onCleanup(() => {
        clearTimeout(timer);
        stop();
      });
    }),
  );
  onCleanup(() => setOutgoing(undefined));

  return null;
}
