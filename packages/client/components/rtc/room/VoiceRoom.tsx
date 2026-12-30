import { budget } from "@revolt/common/lib/resourceMode";
import { streamUnderLoad } from "../streamPerformance";
import { GhostReactions } from "../GhostReactions";
import { ghostMessage } from "@revolt/app/interface/GhostStickers";
import { For, Match, Show, Suspense, Switch, createEffect, createMemo, createSignal, on, onCleanup, onMount } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { RemoteTrackPublication, RoomEvent, Track } from "livekit-client";
import { Channel, Message } from "stoat.js";
import { styled } from "styled-system/jsx";

import { UserContextMenu } from "@revolt/app/menus/UserContextMenu";
import { useClient } from "@revolt/client";
import { roomOutfits, roomTheme, saveRoomOutfit, serverBoostLevel } from "@revolt/common/lib/gangio";
import { type KeybindId, isKeybindKey, keybind, keybindParts } from "@revolt/common/lib/keybinds";
import { useModals } from "@revolt/modal";
import { useNavigate } from "@revolt/routing";
import { useState } from "@revolt/state";
import { Symbol } from "@revolt/ui/components/utils/Symbol";
import { floating as attachFloating } from "@revolt/ui/directives";

import { useVoice } from "../state";
import { Chess3dHud } from "./Chess3dHud";
import { LightsMenu } from "./LightsMenu";
import { Okey3dHud } from "./Okey3dHud";
import { OutfitPanel } from "./OutfitPanel";
import { PoolHud } from "./PoolHud";
import type { ChessView } from "./games/chess3d";
import type { OkeyView } from "./games/okey3d";
import { loadChibi } from "./chibi";
import { type RoomHint, type RoomView, RoomEngine } from "./engine";
import { clearRoomGains, setRoomGains } from "./gains";
import { RoomIcon } from "./icons";
import { LAMPS, type LightId } from "./lights";
import { RoomNet } from "./net";
import { cleanOutfit, starterOutfit } from "./outfit";
import type { PoolView } from "./pool/table";
import { DEFAULT_ROOM, isRoomTheme } from "./themes";
import type { Anim, Outfit, RoomTheme } from "./types";
import { Card, Puff, Tray } from "./ui";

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
  const navigate = useNavigate();
  const token = () => state.auth.getSession()?.token;
  const selfId = () => client().user?.id ?? "";
  const boostLevel = () => serverBoostLevel(props.channel.serverId);
  const [chess3d, setChess3d] = createSignal<ChessView>();
  const [okey3d, setOkey3d] = createSignal<OkeyView>();

  let host!: HTMLDivElement;
  // Reserve the actual call controls height, including wrapped mobile rows.
  onMount(() => {
    const call = host.closest("[data-call-room]");
    if (!call) return;
    const measure = () => {
      const footer = call.querySelector<HTMLElement>("[data-call-footer]");
      if (footer) host.style.setProperty("--room-foot", (footer.offsetHeight + 6) + "px");
    };
    const observer = new ResizeObserver(measure);
    let footer: Element | null = null;
    const watch = () => {
      const next = call.querySelector("[data-call-footer]");
      if (footer === next) return;
      if (footer) observer.unobserve(footer);
      footer = next;
      if (footer) observer.observe(footer);
      measure();
    };
    const changes = new MutationObserver(watch);
    changes.observe(call, { childList: true, subtree: true });
    watch();
    onCleanup(() => { observer.disconnect(); changes.disconnect(); });
  });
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
  const [pool, setPool] = createSignal<PoolView>();
  const [lightsOff, setLightsOff] = createSignal<LightId[]>([]);
  const [lighting, setLighting] = createSignal(false);
  // when the lights were last switched: the latest change wins for everyone
  let lightsAt = 0;
  let net: RoomNet | undefined;

  const inCall = () => voice.channel()?.id === props.channel.id && voice.state() === "CONNECTED";
  const people = () => [...props.channel.voiceParticipants.keys()];
  const outfitOf = (id: string) => outfits()[id] ?? starterOutfit(id);

  function useDoor() {
    if (theme() === "gameroom") {
      applyTheme("lounge");
      return;
    }
    if (boostLevel() < 1) {
      if (props.channel.serverId) navigate(`/server/${props.channel.serverId}/settings/boost`);
      return;
    }
    applyTheme("gameroom");
  }

  // the channel's room and everyone's outfits
  // admins pick it in the channel's settings; a change reaches everyone here
  const applyTheme = (th: RoomTheme) => {
    if (th === theme()) return;
    setTheme(th);
    const e = engine();
    if (!e) return;
    e.setTheme(th);
    net?.setGameRoom(th === "gameroom");
    props.onScreen?.(e.screenSlot);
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
        let timer: ReturnType<typeof setTimeout>;
        let gone = false;
        const load = (tries: number) =>
          roomOutfits(token(), missing)
            .then((raw) => {
              const next = { ...outfits() };
              // something saved while this was on its way is newer
              for (const id of missing)
                if (!(id in next)) next[id] = raw[id] ? cleanOutfit(raw[id], starterOutfit(id)) : starterOutfit(id);
              setOutfits(next);
            })
            .catch(() => {
              if (!gone) timer = setTimeout(() => void load(tries + 1), Math.min(30_000, 1500 * 2 ** tries));
            });
        void load(0);
        onCleanup(() => {
          gone = true;
          clearTimeout(timer);
        });
      },
    ),
  );

  // The room often opens before our saved outfit is here: put it on when it
  // comes, and show it to everyone, or we'd stand there in the starter look
  const saved = createMemo(() => outfits()[selfId()]);
  createEffect(() => {
    const e = engine();
    const mine = saved();
    if (!e || !mine) return;
    e.setOutfit(selfId(), mine);
    net?.hello(mine, e.currentPose());
  });

  // right-clicking a character opens the same menu as their tile in the grid
  const [menuFor, setMenuFor] = createSignal("");
  let menuAnchor!: HTMLElement;

  const applyLights = (off: LightId[], at: number) => {
    lightsAt = at;
    setLightsOff(off);
    engine()?.setLights(off);
  };
  /** Switch lights for everyone in the call */
  const switchLights = (off: LightId[]) => {
    applyLights(off, Math.max(Date.now(), lightsAt + 1));
    net?.lights(off, lightsAt);
  };

  // the character model loads once; people appear after it (or the simple ones if it fails)
  const [modelReady, setModelReady] = createSignal(false);
  void loadChibi().then(() => setModelReady(true));
  // give our saved outfit a moment to arrive, so we don't walk in as someone else
  const [waited, setWaited] = createSignal(false);
  const waiting = setTimeout(() => setWaited(true), 2500);
  onCleanup(() => clearTimeout(waiting));
  const dressed = createMemo(() => waited() || !!saved());

  // start the room once we're in the call
  createEffect(
    on(
      () => [inCall(), voice.room(), modelReady() && dressed()] as const,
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
            pool: (v) => setPool(v && { ...v }),
            sendPool: (m, fast) => net?.pool(m, fast),
            light: (id) => switchLights(lightsOff().includes(id) ? lightsOff().filter((x) => x !== id) : [...lightsOff(), id]),
            door: useDoor,
            chess: (v) => setChess3d(v && { ...v }),
            sendChess: (m) => net?.chess(m),
            okey: (v) => setOkey3d(v && { ...v }),
            sendOkey: (m,to) => net?.okey(m,to),
            pick: (id) => {
              const user = client().users.get(id);
              if (user) openModal({ type: "user_profile", user });
            },
            menu: (id) => {
              if (!client().users.get(id)) return;
              setMenuFor(id);
              menuAnchor.dispatchEvent(new MouseEvent("contextmenu", { cancelable: true }));
            },
          });
        } catch (err) {
          console.error("[room] WebGL unavailable", err);
          setFailed(true);
          return;
        }
        const checking = new Map<string, Outfit>();
        net = new RoomNet(lk, {
          pose: (id, p, o, ts) => {
            if (!o || o.extra !== "genesis_wings") {
              if (o) checking.delete(id);
              return e.receive(id, p, o, ts);
            }
            // A peer hello is not proof of ownership. Resolve the saved outfit first.
            if (outfits()[id]?.extra === "genesis_wings") return e.receive(id, p, o, ts);
            e.receive(id, p, { ...o, extra: "none" }, ts);
            if (checking.has(id)) return;
            checking.set(id, o);
            roomOutfits(token(), [id]).then(raw => {
              if (engine() !== e || checking.get(id) !== o) return;
              const verified = cleanOutfit(raw[id], starterOutfit(id));
              if (verified.extra === "genesis_wings") {
                setOutfits(all => ({ ...all, [id]: verified }));
                e.setOutfit(id, verified);
              }
            }).catch(() => {}).finally(() => { if (checking.get(id) === o) checking.delete(id); });
          },
          emote: (id, a) => e.emote(id, a),
          // rooms come from the channel settings now; old clients may still send these
          theme: () => void 0,
          left: (id) => e.remove(id),
          joined: (id) => sayHello([id]),
          lights: (_id, off, at) => at > lightsAt && at < Date.now() + 86_400_000 && applyLights(off, at),
          pool: (id, m) => e.receivePool(id, m),
          chess: (id, m) => e.receiveChess(id, m),
          okey: (id, m) => e.receiveOkey(id, m),
          // someone walked in: one of us tells them about the lights and the game
          hello: (id) => {
            e.greetTables(id,m=>net?.chess(m,[id]));
            if (!e.answers(id)) return;
            if (lightsAt) net?.lights(lightsOff(), lightsAt, [id]);
            e.pool?.hello((m) => net?.pool(m, false, [id]));
          },
        });
        const sayHello = (to?: string[]) => net?.hello(outfitOf(selfId()), e.currentPose(), to);
        net.setGameRoom(theme() === "gameroom");
        setEngine(e);
        e.setLights(lightsOff());
        props.onScreen?.(e.screenSlot);
        sayHello();
        // poll whether we're sitting, for the dock button
        const sitTimer = setInterval(() => {
          const anim = e.currentPose().anim;
          setSitting(anim === "sit");
          setOnStage(e.onStage);
          setNear(e.watchingPool);
          if (newcomer() && anim !== "idle") {
            localStorage.setItem(MOVED_KEY, "1");
            setNewcomer(false);
          }
        }, 250);

        onCleanup(() => {
          props.onScreen?.(undefined);
          clearInterval(sitTimer);
          e.dispose();
          net?.dispose();
          net = undefined;
          setPool(undefined);
          setEngine(undefined);
          clearRoomGains();
        });
      },
    ),
  );

  // the channel name on the room's sign
  createEffect(() => engine()?.setSign(props.channel.name ?? ""));
  createEffect(() => engine()?.setStreamingPerformance(voice.performanceMode() && voice.screenshare() && streamUnderLoad() ? Math.min(20, budget().roomFps) : budget().roomFps));

  // people in the call who aren't looking at the room still get a spot
  createEffect(() => {
    const e = engine();
    if (!e) return;
    const ids = people();
    const all = outfits();
    if(theme() !== "gameroom") for (const id of ids) if (id !== selfId()) e.park(id, all[id] ?? starterOutfit(id));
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
      const pubs = all.flatMap((p) => [...p.trackPublications.values()].filter((x) => x.source === Track.Source.ScreenShare && !x.isMuted).map((pub) => ({ id: p.identity, pub })));
      // tracks only arrive when asked for, and with the room open there is no
      // tile to do it; TrackSubscribed brings us back here with the picture
      const first = pubs[0]?.pub;
      if (first instanceof RemoteTrackPublication && !first.isDesired) first.setSubscribed(true);
      for (const { id, pub } of pubs) if (pub.track) list.push({ id, track: pub.track });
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
      shareVideo.dataset.roomScreen = "true";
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
      if (ghostMessage.test(m.content)) return;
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
  }

  // the model has to be there before it can be asked about its lights
  const hasLights = () => !loading() && !!engine()?.switches.length;

  onMount(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const el = e.target as HTMLElement | null;
      if (el?.closest("input, textarea, [contenteditable]")) return;
      if (isKeybindKey(e, "room_outfit")) {
        e.preventDefault();
        setDressing((d) => !d);
        return;
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && hasLights()) {
        const m = /^Digit([1-9])$/.exec(e.code);
        if (!m) return;
        const sw = engine()!.switches;
        const order = [...sw.filter((x) => !LAMPS.includes(x)), ...LAMPS.filter((x) => sw.includes(x))];
        const id = order[Number(m[1]) - 1];
        if (!id) return;
        e.preventDefault();
        const off = lightsOff();
        switchLights(off.includes(id) ? off.filter((x) => x !== id) : [...off, id]);
      }
    };
    window.addEventListener("keydown", onKey);
    onCleanup(() => window.removeEventListener("keydown", onKey));
  });
  /** Close enough to the table to follow the game */
  const [near, setNear] = createSignal(false);

  const name = (id: string) => {
    const member = props.channel.server ? client().serverMembers.getByKey({ server: props.channel.server.id, user: id }) : undefined;
    const user = client().users.get(id);
    return member?.displayName ?? user?.displayName ?? user?.username ?? "…";
  };

  return (
    <Stage ref={host} data-dressing={dressing() ? "" : undefined}>
      <i
        hidden
        ref={(el) => {
          menuAnchor = el;
          attachFloating(el, () => ({
            contextMenu: () => (
              <UserContextMenu
                user={client().users.get(menuFor())!}
                member={props.channel.server ? client().serverMembers.getByKey({ server: props.channel.server.id, user: menuFor() }) : undefined}
                inVoice
              />
            ),
          }));
        }}
      />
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
      <Show when={inCall() && engine() && !dressing()}><GhostReactions room={voice.room()} /></Show>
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
                    <RoomIcon name="muted" size={15} />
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
            <RoomIcon name="mic" size={20} />
            <Trans>You're on stage. Everyone in the room hears you.</Trans>
          </StageBadge>
        </Show>
        <Show when={loading()}>
          <Loading>
            <span class="spin" />
            <Trans>Setting up the room…</Trans>
          </Loading>
        </Show>

        <Show when={hasLights() && (chess3d()?.me !== undefined || okey3d()?.me !== undefined)}>
          <div class="table-lights">
            <Puff type="button" kind="cream" data-lights-button="" aria-label={t`Lights`} onClick={()=>setLighting(!lighting())}>
              <RoomIcon name={lightsOff().includes("room") ? "dark" : "lights"} size={22} />
            </Puff>
            <Show when={lighting()}>
              <LightsMenu has={engine()!.switches} off={lightsOff()} onChange={switchLights} onClose={()=>setLighting(false)} />
            </Show>
          </div>
        </Show>
        <Show when={chess3d()?.me !== undefined}>
          <Chess3dHud view={chess3d()!} table={engine()!.chess!} name={name} onLeave={() => engine()?.toggleChess()} />
        </Show>

        <Show when={okey3d()?.me !== undefined}>
          <Okey3dHud view={okey3d()!} table={engine()!.okey!} name={name} onLeave={() => engine()?.toggleOkey()} />
        </Show>



        <Show when={pool() && (pool()!.me !== undefined || (pool()!.state.players.some(Boolean) && near()))}>
          <PoolHud view={pool()!} table={engine()!.pool!} name={name} onLeave={() => engine()?.togglePool()} />
        </Show>

        <Show when={pool()?.me === undefined && chess3d()?.me === undefined && okey3d()?.me === undefined}>
          <Bottom data-room-overlay="">
            <Prompt>
              <Switch>
                <Match when={hint() === "door"}>
                  <Puff kind={theme() === "gameroom" ? "cream" : "main"} type="button" onClick={useDoor}>
                    <Keys id="room_sit" />
                    <RoomIcon name={theme() === "gameroom" || boostLevel() >= 1 ? "leave" : "lock"} />
                    <Show
                      when={theme() === "gameroom"}
                      fallback={
                        <Show when={boostLevel() >= 1} fallback={<Trans>Boost server to Level 1 to open the door</Trans>}>
                          <Trans>Enter Game Room</Trans>
                        </Show>
                      }
                    >
                      <Trans>Back to Lounge</Trans>
                    </Show>
                  </Puff>
                </Match>
                <Match when={hint() === "chess"}>
                  <Puff kind="main" type="button" onClick={() => engine()?.toggleChess()}>
                    <Keys id="room_sit" />
                    <Trans>Play Chess</Trans>
                  </Puff>
                </Match>
                <Match when={hint() === "okey"}>
                  <Puff kind="main" type="button" onClick={() => engine()?.toggleOkey()}>
                    <Keys id="room_sit" />
                    {engine()?.near101 ? t`Play 101 Okey` : t`Play Okey`}
                  </Puff>
                </Match>

                <Match when={hint() === "pool"}>
                  <Puff kind="main" type="button" onClick={() => engine()?.togglePool()}>
                    <Keys id="room_sit" />
                    <RoomIcon name="pool" />
                    <Show when={pool()?.state.players.some(Boolean)} fallback={<Trans>Play 8-ball</Trans>}>
                      <Trans>Join the game</Trans>
                    </Show>
                  </Puff>
                </Match>
                <Match when={hint() === "popcorn"}>
                  <Puff kind="main" type="button" onClick={() => engine()?.togglePopcorn()}>
                    <Keys id="room_sit" />
                    <RoomIcon name="popcorn" />
                    <Trans>Grab some popcorn</Trans>
                  </Puff>
                </Match>
                <Match when={hint() === "refund"}>
                  <Puff kind="cream" type="button" onClick={() => engine()?.togglePopcorn()}>
                    <Keys id="room_sit" />
                    <Trans>Put the popcorn back</Trans>
                  </Puff>
                </Match>
                <Match when={hint() === "sit"}>
                  <Puff kind="cream" type="button" onClick={() => engine()?.toggleSit()}>
                    <Keys id="room_sit" />
                    <Trans>Sit</Trans>
                  </Puff>
                </Match>
                <Match when={hint() === "stand"}>
                  <Puff kind="cream" type="button" onClick={() => engine()?.toggleSit()}>
                    <Keys id="room_sit" />
                    <Trans>Stand up</Trans>
                  </Puff>
                </Match>
                <Match when={view() === "first" && !locked()}>
                  <span class="note">
                    <Trans>Click to look around</Trans>
                    <i />
                    <Trans>Esc frees the mouse</Trans>
                  </span>
                </Match>
                <Match when={theme() === "gameroom" || theme() === "lounge" && boostLevel() >= 1}>
                  <Puff type="button" kind="cream" onClick={useDoor}>
                    {theme() === "gameroom" ? t`Back to Lounge` : t`Enter Game Room`}
                  </Puff>
                </Match>
                <Match when={newcomer()}>
                  <span class="note">
                    <Keys id="room_forward" />
                    <Keys id="room_left" />
                    <Keys id="room_back" />
                    <Keys id="room_right" />
                    <Trans>walk</Trans>
                    <i />
                    <Trans>drag to look, click the floor to go there</Trans>
                  </span>
                </Match>
              </Switch>
            </Prompt>
            <Dock data-room-tools="" role="group" aria-label={t`Room controls`}>
              <Tray>
                <Puff type="button" aria-label={t`Wave`} use:floating={tip(t`Wave`, "room_wave")} onClick={() => emote("wave")}>
                  <RoomIcon name="wave" size={26} />
                </Puff>
                <Puff type="button" aria-label={t`Clap`} use:floating={tip(t`Clap`, "room_clap")} onClick={() => emote("clap")}>
                  <RoomIcon name="clap" size={26} />
                </Puff>
                <Puff type="button" aria-label={t`Cheer`} use:floating={tip(t`Cheer`, "room_cheer")} onClick={() => emote("cheer")}>
                  <RoomIcon name="cheer" size={26} />
                </Puff>
                <Puff type="button" aria-label={t`Dance`} use:floating={tip(t`Dance`, "room_dance")} onClick={() => emote("dance")}>
                  <RoomIcon name="dance" size={26} />
                </Puff>
                <Show when={outfitOf(selfId()).top === "samurai"}>
                  <Puff type="button" aria-label={t`Bamboo slash`} use:floating={{ tooltip: { placement: "top", content: t`Bamboo slash` } }} onClick={() => emote("samurai_slash")}>
                    <RoomIcon name="samurai_slash" size={26} />
                  </Puff>
                </Show>
                <Show when={outfitOf(selfId()).top === "ninja"}>
                  <Puff type="button" aria-label={t`Smoke vanish`} use:floating={{ tooltip: { placement: "top", content: t`Smoke vanish` } }} onClick={() => emote("ninja_vanish")}>
                    <RoomIcon name="ninja_vanish" size={26} />
                  </Puff>
                </Show>
                <Show when={outfitOf(selfId()).top === "ottoman"}>
                  <Puff type="button" aria-label={t`Ottoman salute`} use:floating={{ tooltip: { placement: "top", content: t`Ottoman salute` } }} onClick={() => emote("ottoman_salute")}>
                    <RoomIcon name="ottoman_salute" size={26} />
                  </Puff>
                </Show>
              </Tray>
              <Tray>
                <Puff
                  type="button"
                  aria-label={sitting() ? t`Stand up` : t`Sit on the closest seat`}
                  data-on={sitting() ? "" : undefined}
                  use:floating={tip(sitting() ? t`Stand up` : t`Sit on the closest seat`, "room_sit")}
                  onClick={() => engine()?.toggleSit()}
                >
                  <RoomIcon name={sitting() ? "stand" : "sit"} size={26} />
                </Puff>
                <Show when={hasLights()}>
                  <span class="menu">
                    <Puff
                      type="button"
                      data-lights-button=""
                      aria-label={t`Lights`}
                      data-on={lighting() ? "" : undefined}
                      use:floating={tip(t`Lights`)}
                      onClick={() => setLighting(!lighting())}
                    >
                      <RoomIcon name={lightsOff().includes("room") ? "dark" : "lights"} size={26} />
                    </Puff>
                    <Show when={lighting()}>
                      <LightsMenu has={engine()!.switches} off={lightsOff()} onChange={switchLights} onClose={() => setLighting(false)} />
                    </Show>
                  </span>
                </Show>
                <Puff
                  type="button"
                  aria-label={view() === "first" ? t`Switch to third person` : t`Switch to first person`}
                  data-on={view() === "first" ? "" : undefined}
                  use:floating={tip(view() === "first" ? t`Switch to third person` : t`Switch to first person`, "room_view")}
                  onClick={() => engine()?.toggleView()}
                >
                  <RoomIcon name={view() === "first" ? "first" : "third"} size={26} />
                </Puff>
                <Puff
                  type="button"
                  aria-label={t`Outfit`}
                  data-on={dressing() ? "" : undefined}
                  use:floating={tip(t`Outfit`, "room_outfit")}
                  onClick={() => setDressing(!dressing())}
                >
                  <RoomIcon name="outfit" size={26} />
                </Puff>
                <Puff
                  type="button"
                  aria-label={t`Controls`}
                  data-on={help() ? "" : undefined}
                  use:floating={tip(t`Controls`)}
                  onClick={() => setHelp(!help())}
                >
                  <RoomIcon name="keys" size={26} />
                </Puff>
              </Tray>
            </Dock>
          </Bottom>
        </Show>

        <Show when={help()}>
          <Help data-room-help="">
            <h3>
              <Trans>Controls</Trans>
            </h3>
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
              <Keys id="room_outfit" /> <Trans>Outfit</Trans>
            </span>
            <span>
              <Keys id="room_turn_left" />
              <Keys id="room_turn_right" /> <Trans>or drag to turn the camera, scroll to zoom</Trans>
            </span>
            <Show when={hasLights()}>
              <span>
                <Trans>Click a lamp to switch it on or off.</Trans> (<kbd>Alt+1–9</kbd>)
              </span>
            </Show>
            <span>
              <Trans>The closer you are to someone, the louder they are.</Trans>
            </span>
            <span class="muted">
              <Trans>Change these in Settings, Keybinds.</Trans>
            </span>
          </Help>
        </Show>

        {/* wait for the saved outfit, or saving here would replace it with the starter one */}
        <Show when={dressing() && saved()}>
          <Suspense>
            <OutfitPanel picture outfit={outfitOf(selfId())} onClose={() => setDressing(false)} onSave={saveOutfit} />
          </Suspense>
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
    background: "#e4d5fa",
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
    // its own layer, so tags sort among themselves and stay under the panels
    isolation: "isolate",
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
      padding: "3px 10px",
      borderRadius: "12px",
      fontSize: "12px",
      fontWeight: 900,
      whiteSpace: "nowrap",
      overflow: "hidden",
      textOverflow: "ellipsis",
      color: "#3b2a5c",
      background: "#fff8f1",
      boxShadow: "0 2px 0 #dccbea",
      transition: "box-shadow 0.15s",
    },
    "& .tag[data-self] .name": { color: "#fff", background: "#7c5cff", boxShadow: "0 2px 0 #5a3cd6" },
    "& .tag[data-talking] .name": { boxShadow: "0 0 0 3px #10b981" },
    "& .bubble": {
      maxWidth: "220px",
      padding: "8px 13px",
      borderRadius: "18px 18px 18px 6px",
      fontSize: "13px",
      fontWeight: 700,
      lineHeight: 1.35,
      color: "#3b2a5c",
      background: "#fff",
      boxShadow: "0 3px 0 #dccbea",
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
    bottom: "calc(12px + var(--room-foot, 0px))",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "10px",
    pointerEvents: "none",
    // the wardrobe is on the right: step aside, or out of the way
    "[data-dressing] > &": { right: "376px" },
    "@container stage (max-width: 940px)": { "[data-dressing] > &": { display: "none" } },
    "& > *": { pointerEvents: "auto" },
  },
});

const Dock = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "10px",
    maxWidth: "100%",
    paddingBottom: "4px",
    animation: "gangioRise 0.35s cubic-bezier(.2,.8,.2,1)",
    "& .menu": { position: "relative", display: "inline-flex" },
    "@media (max-width: 560px)": {
      gap: "6px",
      "& button": { minWidth: "34px", height: "38px", padding: "0 3px" },
      "& > div": { padding: "4px", gap: 0 },
      // the lights menu stays inside the screen
      "& .menu": { position: "static" },
      "& .menu > div": { bottom: "72px" },
    },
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
    padding: "7px 15px 7px 11px",
    borderRadius: "17px",
    fontSize: "13px",
    fontWeight: 800,
    color: "#3b2a5c",
    background: "#fff8f1",
    boxShadow: "0 3px 0 #dccbea",
    pointerEvents: "none",
    animation: "gangioPopIn 0.18s ease-out",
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
    fontSize: "14px",
    fontWeight: 900,
    color: "#3b2a5c",
    background: "#e4d5fa",
    pointerEvents: "none",
    "& .spin": {
      width: "28px",
      height: "28px",
      borderRadius: "50%",
      border: "5px solid #fff8f1",
      borderTopColor: "#7c5cff",
      animation: "vibeSpin 0.8s linear infinite",
    },
  },
});

/** Interaction prompt, bottom centre above the dock */
const Prompt = styled("div", {
  base: {
    display: "flex",
    minHeight: "46px",
    alignItems: "center",
    justifyContent: "center",
    maxWidth: "calc(100% - 24px)",
    pointerEvents: "none",
    "& > *": { pointerEvents: "auto", animation: "gangioPopIn 0.2s cubic-bezier(.34,1.56,.64,1)" },
    "& > button": { paddingLeft: "10px", paddingRight: "16px" },
    "& .note": {
      display: "inline-flex",
      alignItems: "center",
      gap: "7px",
      padding: "8px 15px",
      borderRadius: "17px",
      fontSize: "13px",
      fontWeight: 800,
      color: "#3b2a5c",
      background: "#fff8f1",
      boxShadow: "0 3px 0 #dccbea",
      "& i": { width: "4px", height: "4px", borderRadius: "50%", background: "#c9b6dc" },
    },
    "& kbd": {
      display: "inline-grid",
      placeItems: "center",
      minWidth: "24px",
      height: "24px",
      padding: "0 6px",
      borderRadius: "8px",
      fontFamily: "inherit",
      fontSize: "12px",
      fontWeight: 900,
      color: "#3b2a5c",
      background: "#fff",
      boxShadow: "inset 0 0 0 1.5px #dccbea, inset 0 -3px 0 #e8dcf3",
    },
    "@media (hover: none)": { "& .note, & kbd": { display: "none" } },
  },
});

const Help = styled(Card, {
  base: {
    position: "absolute",
    left: "12px",
    top: "12px",
    maxWidth: "min(340px, calc(100% - 24px))",
    maxHeight: "calc(100% - 110px - var(--room-foot, 0px))",
    overflowY: "auto",
    scrollbarWidth: "thin",
    scrollbarColor: "#d9c8f2 transparent",
    gap: "8px",
    padding: "16px 18px 18px",
    fontSize: "13px",
    fontWeight: 700,
    lineHeight: 1.5,
    zIndex: 2,
    "& .muted": { color: "#8c7aa8" },
    "& kbd": { marginRight: "3px" },
  },
});

const ChessOverlay = styled("div", {
  base: {
    position: "absolute",
    inset: 0,
    zIndex: 5,
    display: "grid",
    placeItems: "center",
    padding: "16px",
    background: "rgba(18, 12, 30, 0.56)",
    backdropFilter: "blur(6px)",
    "& .box": {
      display: "flex",
      flexDirection: "column",
      gap: "10px",
      width: "min(860px, 100%)",
      height: "min(620px, 100%)",
      padding: "14px",
      borderRadius: "24px",
      background: "var(--md-sys-color-surface-container)",
      overflow: "hidden",
    },
    "& .bar": { display: "flex", justifyContent: "flex-end" },
  },
});
