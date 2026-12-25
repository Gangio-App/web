import { For, Show, createEffect, createResource, createSignal, on, onCleanup } from "solid-js";

import { useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { type ShopItem, roomOutfits } from "@revolt/common/lib/gangio";
import { loadChibi } from "@revolt/rtc/room/chibi";
import { RoomIcon } from "@revolt/rtc/room/icons";
import { Mirror } from "@revolt/rtc/room/mirror";
import { cleanOutfit, dress, starterOutfit } from "@revolt/rtc/room/outfit";
import type { Anim } from "@revolt/rtc/room/types";
import { Puff, Tray } from "@revolt/rtc/room/ui";
import { useState } from "@revolt/state";
import { CircularProgress } from "@revolt/ui";

import { RoomItemArt } from "../../../src/interface/ShopRoomItems";

const MOVES: { anim: Anim; icon: "wave" | "cheer" | "dance"; seconds: number }[] = [
  { anim: "wave", icon: "wave", seconds: 2.2 },
  { anim: "cheer", icon: "cheer", seconds: 2.2 },
  { anim: "dance", icon: "dance", seconds: 7 },
];

const SPECIAL_MOVES: Record<string, { anim: Anim; icon: "samurai_slash" | "ninja_vanish" | "ottoman_salute"; seconds: number }> = {
  "room-top-samurai": { anim: "samurai_slash", icon: "samurai_slash", seconds: 1.6 },
  "room-top-ninja": { anim: "ninja_vanish", icon: "ninja_vanish", seconds: 1.5 },
  "room-top-ottoman": { anim: "ottoman_salute", icon: "ottoman_salute", seconds: 1.6 },
};

/**
 * Your own voice room character wearing something from the shop. Loaded on
 * demand: it brings the 3D code with it.
 */
export default function RoomItemStage(props: {
  item: ShopItem;
  /** More pieces to wear with it, by item id */
  also: string[];
}) {
  const { t } = useLingui();
  const client = useClient();
  const state = useState();
  const [ready, setReady] = createSignal(false);
  const [failed, setFailed] = createSignal(false);
  let host!: HTMLDivElement;
  let mirror: Mirror | undefined;
  let gone = false;

  const [mine] = createResource(async () => {
    const id = client().user!.id;
    const [raw] = await Promise.all([
      roomOutfits(state.auth.getSession()?.token, [id]).catch(() => ({}) as Record<string, unknown>),
      loadChibi(),
    ]);
    return raw[id] ? cleanOutfit(raw[id], starterOutfit(id)) : starterOutfit(id);
  });

  const look = () => {
    const base = mine();
    if (!base) return;
    return [...props.also, props.item.id].reduce(dress, base);
  };

  createEffect(
    on(look, (outfit) => {
      if (!outfit || gone) return;
      if (mirror) return mirror.setOutfit(outfit);
      try {
        mirror = new Mirror(host, outfit);
        mirror.play("wave", 2.2);
        setReady(true);
      } catch {
        setFailed(true); // no WebGL
      }
    }),
  );
  onCleanup(() => {
    gone = true;
    mirror?.dispose();
  });

  function moveName(anim: Anim) {
    switch (anim) {
      case "wave":
        return t`Wave`;
      case "cheer":
        return t`Cheer`;
      case "samurai_slash":
        return t`Bamboo slash`;
      case "ninja_vanish":
        return t`Smoke vanish`;
      case "ottoman_salute":
        return t`Ottoman salute`;
      default:
        return t`Dance`;
    }
  }

  const moves = () => {
    const special = SPECIAL_MOVES[props.item.id];
    return special ? [...MOVES, special] : MOVES;
  };

  return (
    <Stage>
      <div class="podium" />
      <Show when={!failed()} fallback={<RoomItemArt item={props.item} size={168} />}>
        <div
          class="character"
          data-ready={ready() ? "" : undefined}
          ref={host}
          tabIndex={0}
          role="img"
          aria-label={t`Your character. Use the arrow keys to turn it`}
          onKeyDown={(e) => {
            const by = { ArrowLeft: -0.3, ArrowRight: 0.3 }[e.key];
            if (by) mirror?.turn(by);
          }}
        />
        <Show when={ready()} fallback={<CircularProgress />}>
          <div class="moves">
            <Tray>
              <For each={moves()}>
                {(m) => (
                  <span use:floating={{ tooltip: { placement: "top", content: moveName(m.anim) } }}>
                    <Puff type="button" aria-label={moveName(m.anim)} onClick={() => mirror?.play(m.anim, m.seconds)}>
                      <RoomIcon name={m.icon} />
                    </Puff>
                  </span>
                )}
              </For>
            </Tray>
          </div>
        </Show>
      </Show>
    </Stage>
  );
}

const Stage = styled("div", {
  base: {
    display: "grid",
    placeItems: "center",
    width: "100%",
    height: "100%",
    // the round rug it stands on
    "& .podium": {
      position: "absolute",
      left: "50%",
      bottom: "72px",
      width: "min(290px, 74%)",
      aspectRatio: "3.4",
      borderRadius: "50%",
      translate: "-50% 0",
      background: "#b9a2ff",
      boxShadow: "0 9px 0 #8567e0, inset 0 0 0 10px #cdbbff, 0 34px 40px -12px rgba(20, 6, 50, 0.6)",
    },
    "& .character": {
      // the buttons go below its feet
      position: "absolute",
      inset: "0 0 74px",
      outline: "none",
      cursor: "grab",
      touchAction: "none",
      opacity: 0,
      transition: "opacity 0.25s",
      _active: { cursor: "grabbing" },
    },
    "& .character[data-ready]": { opacity: 1 },
    "& .character:focus-visible": { boxShadow: "inset 0 0 0 3px #7c5cff" },
    "& .moves": { position: "absolute", left: "50%", bottom: "14px", translate: "-50% 0" },
    "@media (max-width: 760px)": {
      "& .podium": { bottom: "66px", width: "170px" },
      "& .character": { bottom: "62px" },
      "& .moves": { bottom: "10px" },
    },
  },
});
