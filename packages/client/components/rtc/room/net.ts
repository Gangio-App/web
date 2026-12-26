import { type Participant, type Room, RoomEvent } from "livekit-client";

import type { ChessPacket } from "./games/chess3d";
import type { OkeyPacket } from "./games/okey3d";
import { type LightId, isLight } from "./lights";
import { cleanOutfit } from "./outfit";
import { type PoolPacket, cleanPool } from "./pool/rules";
import { isRoomTheme } from "./themes";
import type { Anim, Outfit, Pose, RoomPacket, RoomTheme } from "./types";

const TOPIC = "gangio.room";
const ANIMS: Anim[] = ["idle", "walk", "run", "sit", "wave", "dance", "clap", "cheer", "aim", "shoot", "samurai_slash", "ninja_vanish", "ottoman_salute"];
const enc = new TextEncoder();
const dec = new TextDecoder();

export interface NetHandlers {
  /** `ts`: the sender's clock when it sent the pose, in ms */
  pose(id: string, pose: Pose, outfit?: Outfit, ts?: number): void;
  emote(id: string, anim: Anim): void;
  theme(id: string, theme: RoomTheme): void;
  /** Someone switched lights; `at` says when, by their clock */
  lights(id: string, off: LightId[], at: number): void;
  pool(id: string, m: PoolPacket): void;
  chess?(id: string, m: ChessPacket): void;
  okey?(id: string, m: OkeyPacket): void;
  /** Someone opened the room: they need to know what's going on in it */
  hello(id: string): void;
  left(id: string): void;
  /** Someone joined the call: introduce ourselves */
  joined(id: string): void;
}

const num = (v: unknown, lim = 100) => (typeof v === "number" && Number.isFinite(v) ? Math.max(-lim, Math.min(lim, v)) : 0);

function cleanPose(p: unknown): Pose | undefined {
  if (!p || typeof p !== "object") return;
  const o = p as Record<string, unknown>;
  return {
    x: num(o.x),
    z: num(o.z),
    yaw: num(o.yaw, 10),
    anim: ANIMS.includes(o.anim as Anim) ? (o.anim as Anim) : "idle",
    seat: typeof o.seat === "string" ? o.seat.slice(0, 32) : undefined,
    pop: o.pop === true || undefined,
  };
}

/**
 * Room packets over the call's LiveKit data channel: poses go "lossy" (a late
 * one is useless anyway), hellos and emotes go reliable.
 */
export class RoomNet {
  private seq = 0;
  private gameRoom = false;
  private greeted = new Set<string>();
  setGameRoom(active:boolean) {
    if (active === this.gameRoom) return;
    this.gameRoom = active;
    this.greeted.clear();
    for (const id of this.room.remoteParticipants.keys()) this.h.left(id);
  }
  private off: () => void;

  constructor(private room: Room, private h: NetHandlers) {
    const onData = (payload: Uint8Array, participant?: Participant, _kind?: unknown, topic?: string) => {
      if (topic !== TOPIC || !participant || participant.isLocal) return;
      let msg: RoomPacket;
      try {
        msg = JSON.parse(dec.decode(payload));
      } catch {
        return;
      }
      const id = participant.identity;
      if (!!(msg as { gameRoom?: boolean })?.gameRoom !== this.gameRoom) {
        if(msg?.t === "hello"){ this.greeted.delete(id);h.left(id) }
        return;
      }
      switch (msg?.t) {
        case "pose": {
          const p = cleanPose(msg.p);
          if (p) h.pose(id, p, undefined, typeof msg.ts === "number" && Number.isFinite(msg.ts) ? msg.ts : undefined);
          break;
        }
        case "hello": {
          const p = cleanPose(msg.p);
          if (p) h.pose(id, p, cleanOutfit(msg.outfit));
          if(!this.greeted.has(id)){this.greeted.add(id); h.joined(id)}
          h.hello(id);
          break;
        }
        case "emote":
          if (ANIMS.includes(msg.e)) h.emote(id, msg.e);
          break;
        case "theme":
          if (isRoomTheme(msg.theme)) h.theme(id, msg.theme);
          break;
        case "lights":
          if (Array.isArray(msg.off) && typeof msg.at === "number") h.lights(id, msg.off.filter(isLight), msg.at);
          break;
        case "pool": {
          const m = cleanPool(msg.m);
          if (m) h.pool(id, m);
          break;
        }
        case "chess":
          if (msg.m && typeof msg.m === "object") h.chess?.(id, msg.m as ChessPacket);
          break;
        case "okey":
          if (msg.m && typeof msg.m === "object") h.okey?.(id, msg.m as OkeyPacket);
          break;

      }
    };
    const onJoin = (p: Participant) => h.joined(p.identity);
    const onLeave = (p: Participant) => {this.greeted.delete(p.identity); h.left(p.identity)};
    room.on(RoomEvent.DataReceived, onData);
    room.on(RoomEvent.ParticipantConnected, onJoin);
    room.on(RoomEvent.ParticipantDisconnected, onLeave);
    this.off = () => {
      room.off(RoomEvent.DataReceived, onData);
      room.off(RoomEvent.ParticipantConnected, onJoin);
      room.off(RoomEvent.ParticipantDisconnected, onLeave);
    };
  }

  private send(packet: RoomPacket, reliable: boolean, to?: string[]) {
    if (this.room.state !== "connected") return;
    void this.room.localParticipant
      .publishData(enc.encode(JSON.stringify({...packet,gameRoom:this.gameRoom})), { reliable, topic: TOPIC, destinationIdentities: to })
      .catch(() => void 0);
  }

  pose(p: Pose) {
    const r = (n: number) => Math.round(n * 100) / 100;
    this.send({ t: "pose", p: { ...p, x: r(p.x), z: r(p.z), yaw: r(p.yaw) }, s: this.seq++, ts: Math.round(performance.now()) }, false);
  }

  hello(outfit: Outfit, p: Pose, to?: string[]) {
    this.send({ t: "hello", outfit, p }, true, to);
  }

  emote(e: Anim) {
    this.send({ t: "emote", e }, true);
  }

  theme(theme: RoomTheme) {
    this.send({ t: "theme", theme }, true);
  }

  lights(off: LightId[], at: number, to?: string[]) {
    this.send({ t: "lights", off, at }, true, to);
  }

  pool(m: PoolPacket, fast = false, to?: string[]) {
    this.send({ t: "pool", m }, !fast, to);
  }

  chess(m: ChessPacket, to?: string[]) {
    this.send({ t: "chess", m }, true, to);
  }

  okey(m: OkeyPacket, to?: string[]) {
    this.send({ t: "okey", m }, true, to);
  }



  /** Voice level of a participant, 0..1 */
  level(id: string, selfId: string) {
    const p = id === selfId ? this.room.localParticipant : this.room.remoteParticipants.get(id);
    return p?.isSpeaking ? Math.min(1, (p.audioLevel ?? 0) * 4 + 0.25) : 0;
  }

  dispose() {
    this.off();
  }
}
