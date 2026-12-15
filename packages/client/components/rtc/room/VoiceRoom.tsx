import { For, Show, createEffect, createSignal, on, onCleanup, onMount } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { Channel, Message } from "stoat.js";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { roomOutfits, roomTheme, saveRoomOutfit, setRoomTheme } from "@revolt/common/lib/gangio";
import { useModals } from "@revolt/modal";
import { useState } from "@revolt/state";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { useVoice } from "../state";
import { OutfitPanel } from "./OutfitPanel";
import { RoomEngine } from "./engine";
import { clearRoomGains, setRoomGains } from "./gains";
import { RoomNet } from "./net";
import { cleanOutfit, starterOutfit } from "./outfit";
import { ROOM_THEMES } from "./rooms";
import type { Anim, Outfit, RoomTheme } from "./types";

/**
 * The voice room: everyone in the call as a character in a small 3D room.
 * Walk with WASD or by clicking, sit on anything you can sit on, emote, and
 * hear people louder the closer they are.
 */
export default function VoiceRoom(props: { channel: Channel }) {
  const { t } = useLingui();
  const voice = useVoice();
  const client = useClient();
  const state = useState();
  const { openModal } = useModals();
  const token = () => state.auth.getSession()?.token;
  const selfId = () => client().user?.id ?? "";

  let host!: HTMLDivElement;
  const [engine, setEngine] = createSignal<RoomEngine>();
  const [theme, setTheme] = createSignal<RoomTheme>("lounge");
  const [outfits, setOutfits] = createSignal<Record<string, Outfit>>({});
  const [failed, setFailed] = createSignal(false);
  const [dressing, setDressing] = createSignal(false);
  const [help, setHelp] = createSignal(false);
  const [sitting, setSitting] = createSignal(false);
  const [bubbles, setBubbles] = createSignal<Record<string, { text: string; key: number }>>({});
  let net: RoomNet | undefined;

  const inCall = () => voice.channel()?.id === props.channel.id && voice.state() === "CONNECTED";
  const people = () => [...props.channel.voiceParticipants.keys()];
  const canPickRoom = () => !!props.channel.server?.havePermission("ManageServer");
  const outfitOf = (id: string) => outfits()[id] ?? starterOutfit(id);

  // the channel's room and everyone's outfits
  onMount(() => {
    void roomTheme(token(), props.channel.id)
      .then((th) => ROOM_THEMES.includes(th as RoomTheme) && setTheme(th as RoomTheme))
      .catch(() => void 0);
  });
  createEffect(
    on(
      () => people().join(","),
      () => {
        const missing = [...new Set([...people(), selfId()])].filter((id) => !(id in outfits()));
        if (!missing.length) return;
        void roomOutfits(token(), missing)
          .then((raw) => {
            const next = { ...outfits() };
            for (const id of missing) next[id] = raw[id] ? cleanOutfit(raw[id], starterOutfit(id)) : starterOutfit(id);
            setOutfits(next);
          })
          .catch(() => void 0);
      },
    ),
  );

  // start the room once we're in the call
  createEffect(
    on(
      () => [inCall(), voice.room()] as const,
      ([ok, lk]) => {
        if (!ok || !lk) return;
        let e: RoomEngine;
        try {
          e = new RoomEngine(host, selfId(), outfitOf(selfId()), theme(), {
            pose: (p) => net?.pose(p),
            gains: (g) => setRoomGains(g),
            level: (id) => net?.level(id, selfId()) ?? 0,
            pick: (id) => {
              const user = client().users.get(id);
              if (user) openModal({ type: "user_profile", user });
            },
          });
        } catch (err) {
          console.error("[room] WebGL unavailable", err);
          setFailed(true);
          return;
        }
        net = new RoomNet(lk, {
          pose: (id, p, o) => e.receive(id, p, o),
          emote: (id, a) => e.emote(id, a),
          theme: (_id, th) => {
            setTheme(th);
            e.setTheme(th);
            sayHello();
          },
          left: (id) => e.remove(id),
          joined: (id) => sayHello([id]),
        });
        const sayHello = (to?: string[]) => net?.hello(outfitOf(selfId()), e.currentPose(), to);
        setEngine(e);
        sayHello();
        // poll whether we're sitting, for the dock button
        const sitTimer = setInterval(() => setSitting(e.currentPose().anim === "sit"), 250);

        onCleanup(() => {
          clearInterval(sitTimer);
          net?.dispose();
          net = undefined;
          e.dispose();
          setEngine(undefined);
          clearRoomGains();
        });
      },
    ),
  );

  // people in the call who aren't looking at the room still get a spot
  createEffect(() => {
    const e = engine();
    if (!e) return;
    const ids = people();
    const all = outfits();
    for (const id of ids) if (id !== selfId()) e.park(id, all[id] ?? starterOutfit(id));
    // gone from the call
    for (const id of e.ids()) if (!ids.includes(id)) e.remove(id);
  });

  // chat bubbles from the voice channel's text chat
  createEffect(() => {
    const c = client();
    const onMessage = (m: Message) => {
      if (m.channelId !== props.channel.id || !m.authorId || !m.content) return;
      const text = m.content.length > 90 ? `${m.content.slice(0, 89)}…` : m.content;
      const key = Date.now();
      setBubbles((b) => ({ ...b, [m.authorId!]: { text, key } }));
      setTimeout(() => setBubbles((b) => (b[m.authorId!]?.key === key ? (({ [m.authorId!]: _, ...rest }) => rest)(b) : b)), 7000);
    };
    c.addListener("messageCreate", onMessage);
    onCleanup(() => c.removeListener("messageCreate", onMessage));
  });

  function emote(a: Anim) {
    engine()?.playEmote(a);
    net?.emote(a);
  }

  async function pickTheme(th: RoomTheme) {
    if (th === theme()) return;
    try {
      await setRoomTheme(token(), props.channel.id, th);
      setTheme(th);
      engine()?.setTheme(th);
      net?.theme(th);
      net?.hello(outfitOf(selfId()), engine()!.currentPose());
    } catch (err) {
      console.error(err);
    }
  }

  async function saveOutfit(o: Outfit) {
    await saveRoomOutfit(token(), o);
    setOutfits({ ...outfits(), [selfId()]: o });
    engine()?.setOutfit(selfId(), o);
    const e = engine();
    if (e) net?.hello(o, e.currentPose());
  }

  const name = (id: string) => {
    const member = props.channel.server ? client().serverMembers.getByKey({ server: props.channel.server.id, user: id }) : undefined;
    const user = client().users.get(id);
    return member?.displayName ?? user?.displayName ?? user?.username ?? "…";
  };

  function themeLabel(th: RoomTheme) {
    switch (th) {
      case "rooftop":
        return t`Rooftop`;
      case "campfire":
        return t`Campfire`;
      default:
        return t`Lounge`;
    }
  }

  return (
    <Stage ref={host} data-dressing={dressing() ? "" : undefined}>
      <Show when={failed()}>
        <Empty>
          <Symbol size={36}>view_in_ar_off</Symbol>
          <strong>
            <Trans>Your browser can't show the 3D room</Trans>
          </strong>
          <span>
            <Trans>Turn on hardware acceleration in your browser settings, or use the grid view.</Trans>
          </span>
        </Empty>
      </Show>
      <Show when={!inCall() && !failed()}>
        <Empty>
          <Symbol size={36}>meeting_room</Symbol>
          <strong>
            <Trans>Join the call to walk in</Trans>
          </strong>
          <span>
            <Trans>Once you're in, you get your own character and can walk around, sit and hang out.</Trans>
          </span>
        </Empty>
      </Show>

      <Show when={engine()}>
        {/* name tags and chat bubbles that follow heads */}
        <Labels>
          <For each={[...new Set([selfId(), ...people()])]}>
            {(id) => (
              <div class="tag" ref={(el) => engine()?.attachLabel(id, el)} data-self={id === selfId() ? "" : undefined}>
                <Show when={bubbles()[id]}>
                  {(b) => (
                    <div class="bubble" data-key={b().key}>
                      {b().text}
                    </div>
                  )}
                </Show>
                <span class="name">
                  <Show when={props.channel.voiceParticipants.get(id)?.isPublishing() === false}>
                    <Symbol size={13}>mic_off</Symbol>
                  </Show>
                  {name(id)}
                </span>
              </div>
            )}
          </For>
        </Labels>

        <Dock>
          <div class="group">
            <button type="button" title={t`Wave (1)`} onClick={() => emote("wave")}>
              <span class="emoji">👋</span>
            </button>
            <button type="button" title={t`Clap (2)`} onClick={() => emote("clap")}>
              <span class="emoji">👏</span>
            </button>
            <button type="button" title={t`Cheer (3)`} onClick={() => emote("cheer")}>
              <span class="emoji">🙌</span>
            </button>
            <button type="button" title={t`Dance (4)`} onClick={() => emote("dance")}>
              <span class="emoji">💃</span>
            </button>
          </div>
          <div class="group">
            <button type="button" data-on={sitting() ? "" : undefined} onClick={() => engine()?.toggleSit()}>
              <Symbol size={18}>chair</Symbol>
              <span>{sitting() ? t`Stand up` : t`Sit`}</span>
            </button>
            <button type="button" data-on={dressing() ? "" : undefined} onClick={() => setDressing(!dressing())}>
              <Symbol size={18}>checkroom</Symbol>
              <span>
                <Trans>Outfit</Trans>
              </span>
            </button>
          </div>
          <Show when={canPickRoom()}>
            <div class="group rooms">
              <For each={ROOM_THEMES}>
                {(th) => (
                  <button type="button" data-on={theme() === th ? "" : undefined} onClick={() => pickTheme(th)}>
                    <Symbol size={18}>{th === "rooftop" ? "location_city" : th === "campfire" ? "local_fire_department" : "weekend"}</Symbol>
                    <span>{themeLabel(th)}</span>
                  </button>
                )}
              </For>
            </div>
          </Show>
          <div class="group">
            <button type="button" data-on={help() ? "" : undefined} title={t`Controls`} onClick={() => setHelp(!help())}>
              <Symbol size={18}>keyboard</Symbol>
            </button>
          </div>
        </Dock>

        <Show when={help()}>
          <Help>
            <strong>
              <Trans>Controls</Trans>
            </strong>
            <span>
              <kbd>W</kbd>
              <kbd>A</kbd>
              <kbd>S</kbd>
              <kbd>D</kbd> <Trans>or click the floor to walk</Trans>
            </span>
            <span>
              <kbd>Shift</kbd> <Trans>run</Trans>
            </span>
            <span>
              <kbd>E</kbd> <Trans>sit or stand up, or click a seat</Trans>
            </span>
            <span>
              <kbd>1</kbd>–<kbd>4</kbd> <Trans>emotes</Trans>
            </span>
            <span>
              <kbd>Q</kbd>
              <kbd>R</kbd> <Trans>or drag to turn the camera, scroll to zoom</Trans>
            </span>
            <span>
              <Trans>The closer you are to someone, the louder they are.</Trans>
            </span>
          </Help>
        </Show>

        <Show when={dressing()}>
          <OutfitPanel outfit={outfitOf(selfId())} onClose={() => setDressing(false)} onSave={saveOutfit} />
        </Show>
      </Show>
    </Stage>
  );
}

const Stage = styled("div", {
  base: {
    position: "absolute",
    inset: 0,
    overflow: "hidden",
    borderRadius: "16px",
    background: "#17131f",
    userSelect: "none",
    "& canvas": { cursor: "pointer" },
  },
});

const Empty = styled("div", {
  base: {
    position: "absolute",
    inset: 0,
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: "8px",
    padding: "24px",
    textAlign: "center",
    color: "var(--md-sys-color-on-surface-variant)",
    "& strong": { fontSize: "17px", fontWeight: 800, color: "var(--md-sys-color-on-surface)" },
    "& span": { maxWidth: "360px", fontSize: "13.5px", lineHeight: 1.5 },
  },
});

const Labels = styled("div", {
  base: {
    position: "absolute",
    inset: 0,
    pointerEvents: "none",
    "& .tag": {
      position: "absolute",
      left: 0,
      top: 0,
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      gap: "4px",
      opacity: 0,
      transition: "opacity 0.2s",
      willChange: "transform",
    },
    "& .name": {
      display: "inline-flex",
      alignItems: "center",
      gap: "3px",
      maxWidth: "160px",
      padding: "3px 9px",
      borderRadius: "999px",
      fontSize: "12px",
      fontWeight: 800,
      whiteSpace: "nowrap",
      overflow: "hidden",
      textOverflow: "ellipsis",
      color: "#fff",
      background: "rgba(14, 12, 22, 0.72)",
      backdropFilter: "blur(6px)",
      boxShadow: "0 0 0 1.5px transparent",
      transition: "box-shadow 0.15s",
    },
    "& .tag[data-self] .name": { background: "rgba(124, 92, 255, 0.85)" },
    "& .tag[data-talking] .name": { boxShadow: "0 0 0 2px #10b981" },
    "& .bubble": {
      maxWidth: "220px",
      padding: "7px 11px",
      borderRadius: "14px 14px 14px 4px",
      fontSize: "13px",
      fontWeight: 600,
      lineHeight: 1.35,
      color: "#1d1b22",
      background: "#fff",
      boxShadow: "0 6px 18px -8px rgba(0,0,0,0.5)",
      wordBreak: "break-word",
      animation: "gangioPopIn 0.25s cubic-bezier(.34,1.56,.64,1)",
    },
  },
});

const Dock = styled("div", {
  base: {
    position: "absolute",
    left: "50%",
    bottom: "12px",
    transform: "translateX(-50%)",
    display: "flex",
    alignItems: "center",
    gap: "8px",
    maxWidth: "calc(100% - 24px)",
    flexWrap: "wrap",
    justifyContent: "center",
    animation: "gangioRise 0.35s cubic-bezier(.2,.8,.2,1)",
    "& .group": {
      display: "flex",
      gap: "2px",
      padding: "4px",
      borderRadius: "14px",
      background: "rgba(14, 12, 22, 0.78)",
      backdropFilter: "blur(10px)",
      boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.06)",
    },
    "& button": {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      height: "36px",
      minWidth: "36px",
      justifyContent: "center",
      padding: "0 10px",
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "13px",
      fontWeight: 700,
      color: "rgba(255,255,255,0.86)",
      background: "transparent",
      transition: "background 0.15s, transform 0.15s cubic-bezier(.34,1.56,.64,1)",
      _hover: { background: "rgba(255,255,255,0.1)", transform: "translateY(-1px)" },
      "&:active": { transform: "scale(0.94)" },
    },
    "& button[data-on]": { color: "#fff", background: "var(--md-sys-color-primary)" },
    "& .emoji": { fontSize: "18px", lineHeight: 1 },
    "@media (max-width: 640px)": { "& button span:not(.emoji)": { display: "none" } },
  },
});

const Help = styled("div", {
  base: {
    position: "absolute",
    left: "12px",
    top: "12px",
    display: "flex",
    flexDirection: "column",
    gap: "6px",
    padding: "12px 14px",
    borderRadius: "14px",
    fontSize: "12.5px",
    color: "rgba(255,255,255,0.85)",
    background: "rgba(14, 12, 22, 0.82)",
    backdropFilter: "blur(10px)",
    animation: "gangioPopIn 0.2s ease-out",
    "& strong": { fontSize: "13px", color: "#fff" },
    "& kbd": {
      display: "inline-block",
      minWidth: "20px",
      padding: "1px 5px",
      marginRight: "2px",
      borderRadius: "5px",
      fontFamily: "inherit",
      fontSize: "11px",
      fontWeight: 800,
      textAlign: "center",
      background: "rgba(255,255,255,0.14)",
    },
  },
});
