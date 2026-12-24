// SPDX-License-Identifier: AGPL-3.0-or-later
// The interpolation below follows Micup's voice_scene PositionBuffer
// (AGPL-3.0-or-later, https://micup.gg/yasal/kaynak), adapted for Gangio.
import type { Pose } from "./types";

/** Poses are sent this often while moving */
export const SEND_HZ = 10;
const PACKET_MS = 1000 / SEND_HZ;
/**
 * Draw others a little in the past so there's always a sample to blend to.
 * Two packets of slack hides a lost packet and normal network jitter.
 */
const DELAY_MS = Math.round(2.2 * PACKET_MS);
/** Never guess further ahead than this when packets are late */
const PREDICT_MS = Math.round(2 * PACKET_MS);
/** No packet for this long: the person is gone or frozen */
export const STALE_MS = 6000;
const TURN = Math.PI * 2;

const moving = (p: Pose) => p.anim === "walk" || p.anim === "run";

function blend(a: Pose, b: Pose, f: number): Pose {
  const turn = ((((b.yaw - a.yaw) % TURN) + TURN + Math.PI) % TURN) - Math.PI;
  return {
    x: a.x + (b.x - a.x) * f,
    z: a.z + (b.z - a.z) * f,
    yaw: a.yaw + turn * f,
    anim: moving(b) ? b.anim : f < 0.5 ? a.anim : b.anim,
    seat: f < 0.5 ? a.seat : b.seat,
    pop: b.pop,
  };
}

/** Last few poses of one person, sampled smoothly between packets */
export class PositionBuffer {
  private samples: { at: number; pose: Pose }[] = [];
  /** Our clock minus the sender's, from the quickest packet lately */
  private offset?: number;
  private offsetAt = 0;

  /**
   * A pose arrived. With the sender's timestamp the timeline follows *their*
   * clock, so packets that arrive bunched up or late still play back evenly.
   */
  receive(pose: Pose, now: number, sentAt?: number) {
    if (sentAt === undefined) return this.push(pose, now);
    const off = now - sentAt;
    // the smallest offset is the least delayed packet; let it drift up slowly
    // in case the other clock runs a little faster than ours
    if (this.offset === undefined || off < this.offset || now - this.offsetAt > 4000) {
      this.offset = this.offset === undefined || off < this.offset ? off : this.offset + Math.min(off - this.offset, 20);
      this.offsetAt = now;
    }
    this.push(pose, sentAt + this.offset);
  }

  push(pose: Pose, at: number) {
    const newest = this.samples[this.samples.length - 1];
    if (newest && at <= newest.at) return;
    if (newest && at - newest.at > STALE_MS) this.samples = [];
    this.samples.push({ at, pose });
    if (this.samples.length > 8) this.samples.shift();
  }

  get last(): Pose | undefined {
    return this.samples[this.samples.length - 1]?.pose;
  }

  /** When the newest packet arrived (0 if none) */
  get lastAt(): number {
    return this.samples[this.samples.length - 1]?.at ?? 0;
  }

  sample(now: number): Pose | null {
    const s = this.samples;
    const newest = s[s.length - 1];
    if (!newest) return null;
    const t = now - DELAY_MS;
    if (t < s[0].at) return s[0].pose;
    for (let i = s.length - 1; i > 0; i--) {
      const a = s[i - 1];
      const b = s[i];
      if (t >= a.at && t < b.at) return blend(a.pose, b.pose, (t - a.at) / (b.at - a.at));
    }
    const prev = s[s.length - 2];
    if (!prev || !moving(newest.pose)) return newest.pose;
    const ahead = Math.min(t - newest.at, PREDICT_MS) / Math.max(1, newest.at - prev.at);
    return {
      ...newest.pose,
      x: newest.pose.x + (newest.pose.x - prev.pose.x) * ahead,
      z: newest.pose.z + (newest.pose.z - prev.pose.z) * ahead,
    };
  }
}

/**
 * Voice volume by distance: full up to 4 m, then down to -12 dB at 14 m.
 * Never silent, so you can always hear someone call you over.
 */
export function gainForDistance(d: number) {
  const t = Math.min(1, Math.max(0, (d - 4) / 10));
  return 10 ** ((-12 * t) / 20);
}
