import { For, createEffect, on, onCleanup } from "solid-js";

import { Channel } from "stoat.js";

import { useState } from "@revolt/state";

import { DraftMessage } from "./DraftMessage";

interface Props {
  channel: Channel;
  tail: boolean;
  sentIds: string[];
}

/**
 * Forget messages the server turned down once you leave their channel
 * @param channelId The channel on screen
 */
export function useClearFailed(channelId: () => string) {
  const state = useState();
  createEffect(
    on(channelId, (id) => onCleanup(() => state.draft.clearFailed(id))),
  );
}

/**
 * Messages that are on their way, wait for a connection or failed
 */
export function DraftMessages(props: Props) {
  const state = useState();

  const unsent = () =>
    state.draft
      .getPendingMessages(props.channel.id)
      .filter((draft) => draft.status !== "failed")
      .filter((draft) => !props.sentIds.includes(draft.idempotencyKey));

  const failed = () =>
    state.draft
      .getPendingMessages(props.channel.id)
      .filter((draft) => draft.status === "failed");

  return (
    <>
      <For each={unsent()}>
        {(draft, index) => (
          <DraftMessage
            draft={draft}
            channel={props.channel}
            tail={index() !== 0 || props.tail}
          />
        )}
      </For>
      <For each={failed()}>
        {(draft) => <DraftMessage draft={draft} channel={props.channel} />}
      </For>
    </>
  );
}
