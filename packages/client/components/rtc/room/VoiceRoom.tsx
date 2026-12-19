import { For, Match, Show, Switch, createEffect, createSignal, on, onCleanup, onMount } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { RoomEvent, Track } from "livekit-client";
import { Channel, Message } from "stoat.js";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { roomOutfits, roomTheme, saveRoomOutfit } from "@revolt/common/lib/gangio";
import { type KeybindId, keybind, keybindParts } from "@revolt/common/lib/keybinds";
import { useModals } from "@revolt/modal";
import { useState } from "@revolt/state";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { useVoice } from "../state";
import { OutfitPanel } from "./OutfitPanel";
import { loadChibi } from "./chibi";
import { type RoomHint, type RoomView, RoomEngine } from "./engine";
import { clearRoomGains, setRoomGains } from "./gains";
import { RoomNet } from "./net";
import { cleanOutfit, starterOutfit } from "./outfit";
import { DEFAULT_ROOM, isRoomTheme } from "./themes";
import type { Anim, Outfit, RoomTheme } from "./types";

/**
 * The voice room: everyone in the call as a character in a small 3D room.
 * Walk with WASD or by clicking, sit on anything you can sit on, emote, and
 * hear people louder the closer they are.
 */
export default function VoiceRoom(props: {
  channel: Channel;
  /** Watch together is playing: show its player on the TV */
  watching?: boolean;
  /** Where the watch-together player should go while the room is open */
  onScreen?: (el: HTMLElement | undefined) => void;
}) {
  const { t } = useLingui();
  const voice = useVoice();
  const client = useClient();
  const state = useState();
  const { openModal } = useModals();
  const token = () => state.auth.getSession()?.token;
  const selfId = () => client().user?.id ?? "";

  let host!: HTMLDivElement;
  const [engine, setEngine] = createSignal<RoomEngine>();
  const [theme, setTheme] = createSignal<RoomTheme>(DEFAULT_ROOM);
  const [outfits, setOutfits] = createSignal<Record<string, Outfit>>({});
  const [failed, setFailed] = createSignal(false);
  const [dressing, setDressing] = createSignal(false);
  const [help, setHelp] = createSignal(false);
  const [sitting, setSitting] = createSignal(false);
  // the "E Sit" / "E Stand up" prompt, and a first-visit note on how to move
  const [hint, setHint] = createSignal<RoomHint>(null);
  const [view, setView] = createSignal<RoomView>("third");
  const [locked, setLocked] = createSignal(false);
  const [onStage, setOnStage] = createSignal(false);
  const [loading, setLoading] = createSignal(false);
  const [newcomer, setNewcomer] = createSignal(localStorage.getItem(MOVED_KEY) !== "1");
  const [bubbles, setBubbles] = createSignal<Record<string, { text: string; key: number }>>({});
  let net: RoomNet | undefined;

  const inCall = () => voice.channel()?.id === props.channel.id && voice.state() === "CONNECTED";
  const people = () => [...props.channel.voiceParticipants.keys()];
  const outfitOf = (id: string) => outfits()[id] ?? starterOutfit(id);

  // the channel's room and everyone's outfits
  // admins pick it in the channel's settings; a change reaches everyone here
  const applyTheme = (th: RoomTheme) => {
    if (th === theme()) return;
    setTheme(th);
    const e = engine();
    if (!e) return;
    e.setTheme(th);
    net?.hello(outfitOf(selfId()), e.currentPose());
  };
  onMount(() => {
    void roomTheme(token(), props.channel.id)
      .then((th) => isRoomTheme(th) && applyTheme(th))
      .catch(() => void 0);
    const source = new EventSource(`/api/social/public/stream/${props.channel.id}`);
    source.onmessage = (m) => {
      try {
        const ev = JSON.parse(m.data);
        if (ev?.type === "room_theme" && isRoomTheme(ev.theme)) applyTheme(ev.theme);
      } catch {
        // not ours
      }
    };
    onCleanup(() => source.close());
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

  // the character model loads once; people appear after it (or the simple ones if it fails)
  const [modelReady, setModelReady] = createSignal(false);
  void loadChibi().then(() => setModelReady(true));

  // start the room once we're in the call
  createEffect(
    on(
      () => [inCall(), voice.room(), modelReady()] as const,
      ([ok, lk, ready]) => {
        if (!ok || !lk || !ready) return;
        let e: RoomEngine;
        try {
          e = new RoomEngine(host, selfId(), outfitOf(selfId()), theme(), {
            pose: (p) => net?.pose(p),
            gains: (g) => setRoomGains(g),
            level: (id) => net?.level(id, selfId()) ?? 0,
            hint: setHint,
            view: (v) => {
              setView(v);
              setLocked(engine()?.lookLocked ?? false);
            },
            loading: setLoading,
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
          pose: (id, p, o, ts) => e.receive(id, p, o, ts),
          emote: (id, a) => e.emote(id, a),
          // rooms come from the channel settings now; old clients may still send these
          theme: () => void 0,
          left: (id) => e.remove(id),
          joined: (id) => sayHello([id]),
        });
        const sayHello = (to?: string[]) => net?.hello(outfitOf(selfId()), e.currentPose(), to);
        setEngine(e);
        props.onScreen?.(e.screenSlot);
        sayHello();
        // poll whether we're sitting, for the dock button
        const sitTimer = setInterval(() => {
          const anim = e.currentPose().anim;
          setSitting(anim === "sit");
          setOnStage(e.onStage);
          if (newcomer() && anim !== "idle") {
            localStorage.setItem(MOVED_KEY, "1");
            setNewcomer(false);
          }
        }, 250);

        onCleanup(() => {
          props.onScreen?.(undefined);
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

  // the channel name on the room's sign
  createEffect(() => engine()?.setSign(props.channel.name ?? ""));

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

  // the TV: someone's screen share first, else the watch-together player
  const [shares, setShares] = createSignal<{ id: string; track: Track }[]>([]);
  createEffect(() => {
    const lk = voice.room();
    if (!lk) return;
    const scan = () => {
      const list: { id: string; track: Track }[] = [];
      const all = [lk.localParticipant, ...lk.remoteParticipants.values()];
      for (const p of all)
        for (const pub of p.trackPublications.values())
          if (pub.source === Track.Source.ScreenShare && pub.track && !pub.isMuted)
            list.push({ id: p.identity, track: pub.track });
      setShares(list);
    };
    const events = [
      RoomEvent.TrackSubscribed,
      RoomEvent.TrackUnsubscribed,
      RoomEvent.TrackPublished,
      RoomEvent.TrackUnpublished,
      RoomEvent.LocalTrackPublished,
      RoomEvent.LocalTrackUnpublished,
      RoomEvent.TrackMuted,
      RoomEvent.TrackUnmuted,
    ] as const;
    for (const ev of events) lk.on(ev, scan);
    scan();
    onCleanup(() => {
      for (const ev of events) lk.off(ev, scan);
    });
  });
  // a real, on-page video element so LiveKit keeps sending good quality
  let shareVideo!: HTMLVideoElement;
  createEffect(() => {
    const e = engine();
    const share = shares()[0];
    if (!e) return;
    if (share) {
      share.track.attach(shareVideo);
      e.setScreenVideo(shareVideo);
      onCleanup(() => share.track.detach(shareVideo));
    } else e.setScreenVideo(undefined);
    e.setScreenPage(!share && !!props.watching);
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

  return (
    <Stage ref={host} data-dressing={dressing() ? "" : undefined}>
      <video ref={shareVideo} class="share" muted playsinline autoplay />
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

        <Show when={view() === "first" && locked()}>
          <Crosshair />
        </Show>
        <Show when={onStage()}>
          <StageBadge>
            <Symbol size={18}>mic</Symbol>
            <Trans>You're on stage. Everyone in the room hears you.</Trans>
          </StageBadge>
        </Show>
        <Show when={loading()}>
          <Loading>
            <span class="spin" />
            <Trans>Setting up the room…</Trans>
          </Loading>
        </Show>

        <Bottom data-room-overlay="">
          <Prompt>
            <Switch>
              <Match when={hint() === "sit"}>
                <button type="button" class="pill" onClick={() => engine()?.toggleSit()}>
                  <Keys id="room_sit" />
                  <Trans>Sit</Trans>
                </button>
              </Match>
              <Match when={hint() === "stand"}>
                <button type="button" class="pill" onClick={() => engine()?.toggleSit()}>
                  <Keys id="room_sit" />
                  <Trans>Stand up</Trans>
                </button>
              </Match>
              <Match when={view() === "first" && !locked()}>
                <div class="pill quiet">
                  <Trans>Click to look around</Trans>
                  <span class="dot" />
                  <Trans>Esc frees the mouse</Trans>
                </div>
              </Match>
              <Match when={newcomer()}>
                <div class="pill quiet">
                  <Keys id="room_forward" />
                  <Keys id="room_left" />
                  <Keys id="room_back" />
                  <Keys id="room_right" />
                  <Trans>walk</Trans>
                  <span class="dot" />
                  <Trans>drag to look, click the floor to go there</Trans>
                </div>
              </Match>
            </Switch>
          </Prompt>
          <Dock data-room-tools="" role="group" aria-label={t`Room controls`}>
            <div class="group">
              <button type="button" use:floating={tip(t`Wave`, "room_wave")} onClick={() => emote("wave")}>
                <span class="emoji">👋</span>
              </button>
              <button type="button" use:floating={tip(t`Clap`, "room_clap")} onClick={() => emote("clap")}>
                <span class="emoji">👏</span>
              </button>
              <button type="button" use:floating={tip(t`Cheer`, "room_cheer")} onClick={() => emote("cheer")}>
                <span class="emoji">🙌</span>
              </button>
              <button type="button" use:floating={tip(t`Dance`, "room_dance")} onClick={() => emote("dance")}>
                <span class="emoji">💃</span>
              </button>
            </div>
            <div class="group">
              <button
                type="button"
                data-on={sitting() ? "" : undefined}
                use:floating={tip(sitting() ? t`Stand up` : t`Sit on the closest seat`, "room_sit")}
                onClick={() => engine()?.toggleSit()}
              >
                <Symbol size={20}>{sitting() ? "directions_walk" : "chair"}</Symbol>
              </button>
              <button
                type="button"
                data-on={view() === "first" ? "" : undefined}
                use:floating={tip(view() === "first" ? t`Switch to third person` : t`Switch to first person`, "room_view")}
                onClick={() => engine()?.toggleView()}
              >
                <Symbol size={20}>{view() === "first" ? "visibility" : "person_pin_circle"}</Symbol>
              </button>
              <button
                type="button"
                data-on={dressing() ? "" : undefined}
                use:floating={tip(t`Outfit`)}
                onClick={() => setDressing(!dressing())}
              >
                <Symbol size={20}>checkroom</Symbol>
              </button>
              <button
                type="button"
                data-on={help() ? "" : undefined}
                use:floating={tip(t`Controls`)}
                onClick={() => setHelp(!help())}
              >
                <Symbol size={20}>keyboard</Symbol>
              </button>
            </div>
          </Dock>
        </Bottom>

        <Show when={help()}>
          <Help data-room-help="">
            <strong>
              <Trans>Controls</Trans>
            </strong>
            <span>
              <Keys id="room_forward" />
              <Keys id="room_left" />
              <Keys id="room_back" />
              <Keys id="room_right" /> <Trans>or click the floor to walk</Trans>
            </span>
            <span>
              <Keys id="room_run" /> <Trans>run</Trans>
            </span>
            <span>
              <Keys id="room_sit" /> <Trans>sit or stand up, or click a seat</Trans>
            </span>
            <span>
              <Keys id="room_wave" />
              <Keys id="room_clap" />
              <Keys id="room_cheer" />
              <Keys id="room_dance" /> <Trans>emotes</Trans>
            </span>
            <span>
              <Keys id="room_view" /> <Trans>first or third person; in first person the mouse looks around</Trans>
            </span>
            <span>
              <Keys id="room_turn_left" />
              <Keys id="room_turn_right" /> <Trans>or drag to turn the camera, scroll to zoom</Trans>
            </span>
            <span class="muted">
              <Trans>Change these in Settings, Keybinds.</Trans>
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

const MOVED_KEY = "gangio:room-moved";

/** Key caps for a binding */
/** Tooltip with the shortcut, e.g. "Wave · 1" */
function tip(label: string, id?: KeybindId) {
  const keys = id ? keybindParts(keybind(id)).join(" ") : "";
  return { tooltip: { placement: "top" as const, content: keys ? `${label} · ${keys}` : label } };
}

function Keys(props: { id: KeybindId }) {
  return <For each={keybindParts(keybind(props.id))}>{(k) => <kbd>{k}</kbd>}</For>;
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
    // kept on screen (under the canvas) so the share is sent at full quality
    "& video.share": { position: "absolute", inset: 0, width: "100%", height: "100%", opacity: 0, pointerEvents: "none" },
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

/** Prompt stacked over the dock, bottom centre */
const Bottom = styled("div", {
  base: {
    position: "absolute",
    left: "12px",
    right: "12px",
    bottom: "12px",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "10px",
    pointerEvents: "none",
    "& > *": { pointerEvents: "auto" },
  },
});

const Dock = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    maxWidth: "100%",
    flexWrap: "nowrap",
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
    "& button:focus-visible": { outline: "2px solid white" },
  },
});

/** Aim dot in first person */
const Crosshair = styled("div", {
  base: {
    position: "absolute",
    left: "50%",
    top: "50%",
    width: "6px",
    height: "6px",
    marginLeft: "-3px",
    marginTop: "-3px",
    borderRadius: "50%",
    background: "rgba(255,255,255,0.9)",
    boxShadow: "0 0 0 2px rgba(0,0,0,0.35)",
    pointerEvents: "none",
  },
});

/** "You're on stage" note, top centre */
const StageBadge = styled("div", {
  base: {
    position: "absolute",
    left: "50%",
    top: "12px",
    transform: "translateX(-50%)",
    display: "inline-flex",
    alignItems: "center",
    gap: "8px",
    padding: "7px 14px 7px 10px",
    borderRadius: "999px",
    fontSize: "13px",
    fontWeight: 700,
    color: "#fff",
    background: "rgba(14, 12, 22, 0.86)",
    backdropFilter: "blur(10px)",
    boxShadow: "inset 0 0 0 1px rgba(16,185,129,0.55)",
    pointerEvents: "none",
    animation: "gangioPopIn 0.18s ease-out",
    "& span:first-child": { color: "#10b981" },
  },
});

/** Shown while a room's model downloads */
const Loading = styled("div", {
  base: {
    position: "absolute",
    inset: 0,
    display: "grid",
    placeContent: "center",
    justifyItems: "center",
    gap: "12px",
    fontSize: "13px",
    fontWeight: 600,
    color: "rgba(255,255,255,0.8)",
    background: "rgba(8, 7, 14, 0.82)",
    pointerEvents: "none",
    "& .spin": {
      width: "28px",
      height: "28px",
      borderRadius: "50%",
      border: "3px solid rgba(255,255,255,0.15)",
      borderTopColor: "var(--md-sys-color-primary)",
      animation: "vibeSpin 0.8s linear infinite",
    },
  },
});

/** Interaction prompt, bottom centre above the dock */
const Prompt = styled("div", {
  base: {
    display: "flex",
    minHeight: "36px",
    alignItems: "center",
    justifyContent: "center",
    maxWidth: "calc(100% - 24px)",
    pointerEvents: "none",
    "& .pill": {
      pointerEvents: "auto",
      display: "inline-flex",
      alignItems: "center",
      gap: "8px",
      padding: "6px 14px 6px 8px",
      border: "none",
      borderRadius: "999px",
      font: "inherit",
      fontSize: "14px",
      fontWeight: 700,
      color: "#fff",
      background: "rgba(14, 12, 22, 0.86)",
      backdropFilter: "blur(10px)",
      boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.1), 0 8px 24px rgba(0,0,0,0.35)",
      cursor: "pointer",
      whiteSpace: "nowrap",
      animation: "gangioPopIn 0.18s ease-out",
      transition: "transform 0.15s cubic-bezier(.34,1.56,.64,1)",
      _hover: { transform: "translateY(-1px)" },
      "&:active": { transform: "scale(0.96)" },
    },
    "& .pill.quiet": {
      cursor: "default",
      padding: "6px 14px",
      fontSize: "12.5px",
      fontWeight: 600,
      color: "rgba(255,255,255,0.8)",
      _hover: { transform: "none" },
    },
    "& .dot": { width: "3px", height: "3px", borderRadius: "50%", background: "rgba(255,255,255,0.4)" },
    "& kbd": {
      display: "inline-grid",
      placeItems: "center",
      minWidth: "24px",
      height: "24px",
      padding: "0 6px",
      borderRadius: "6px",
      border: "1px solid rgba(255,255,255,0.35)",
      borderBottomWidth: "3px",
      fontFamily: "inherit",
      fontSize: "12px",
      fontWeight: 800,
    },
    "& .quiet kbd": { minWidth: "20px", height: "20px", fontSize: "11px", padding: "0 4px" },
    "@media (hover: none)": { "& .quiet": { display: "none" } },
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
    "& .muted": { color: "rgba(255,255,255,0.55)" },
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
