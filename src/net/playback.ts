// T16 (§3.3.141): when the picture shows a multiplayer race. The relay confirms ticks in pulses (one tick
// every 33 ms since §3.3.143; three every 100 ms before), and the pulses arrive with the network's jitter;
// a picture that stepped whenever ticks were there would ride in lurches. The pacer instead keeps a smooth position `pos`, in ticks, that
// runs at 30 a second and is steered a little faster or slower toward a target: the newest tick the relay
// has surely confirmed by now, less a delay big enough that a late pulse is still on its way before the
// picture needs it. Behind or ahead by any amount it moves toward the target at a pace in proportion to
// the gap -- no steps, so no gap in the ladder where the picture settles a second behind and stays there
// (funny's bug, §4.2 of docs/多人帧同步方案.md). Far behind (a background tab, a resync) it jumps.

import { TICK_HZ } from '../sim/config';

/** How long the arrivals are remembered for the server's clock and its jitter (ms). */
const WINDOW_MS = 3000;
/**
 * Ticks of margin on top of the pulse and the jitter. §3.3.143: none -- the measured jitter is the margin;
 * every tick here was 33 ms more between a hit and its sparks.
 */
const MARGIN = 0;
/**
 * The jitter counted at most, in ticks: a worse network waits no longer than this for the picture, and
 * stutters instead. §3.3.143: 6 (200 ms), was 15 (500 ms).
 */
const SPREAD_MAX = 6;
/** Pace change per tick off the target, and its limits: a 10-tick gap is 1.6x, a hitstop's 4 about 1.25x. */
const GAIN = 0.06;
const SLOWEST = 0.85;
const FASTEST = 2.5;
/** Further behind than this (ticks), the picture skips ahead to the target instead of running there. */
const JUMP = 90;

export class Pacer {
  /** The tick the picture is drawn at, fractional. */
  pos = 0;
  /** Arrivals: the relay's clock, as (ticks confirmed − local ms × ticks per ms), and when. */
  private readonly seen: { off: number; at: number }[] = [];

  /** `fpb`: ticks a pulse confirms (the relay's FRAMES_PER_BATCH, from its `start`). */
  constructor(private readonly fpb = 1) {}

  /** A pulse arrived at `now` (ms) confirming up to `to`. */
  arrive(to: number, now: number): void {
    this.seen.push({ off: to - (now * TICK_HZ) / 1000, at: now });
    while (this.seen.length > 1 && now - this.seen[0].at > WINDOW_MS) this.seen.shift();
  }

  /** Where the picture should be at `now`: ticks, fractional (0 before any pulse). */
  target(now: number): number {
    if (this.seen.length === 0) return 0;
    let hi = -Infinity;
    let lo = Infinity;
    for (const s of this.seen) {
      hi = Math.max(hi, s.off);
      lo = Math.min(lo, s.off);
    }
    const spread = Math.min(SPREAD_MAX, hi - lo);
    return (now * TICK_HZ) / 1000 + hi - (this.fpb + spread + MARGIN);
  }

  /**
   * Move the picture on for a frame the effects want shown as `shown` seconds (less than the real time in
   * a hitstop or slow motion, src/loop.ts), never past `avail`, the last confirmed tick. Returns `pos`.
   */
  advance(shown: number, now: number, avail: number): number {
    const goal = Math.min(this.target(now), avail);
    const gap = goal - this.pos;
    if (gap > JUMP) this.pos = goal;
    else {
      const pace = Math.min(FASTEST, Math.max(SLOWEST, 1 + gap * GAIN));
      // a hitstop stops the picture and slow motion slows it, correction and all; the gap they leave is
      // closed once they end
      this.pos += shown * pace * TICK_HZ;
    }
    this.pos = Math.max(0, Math.min(this.pos, avail));
    return this.pos;
  }
}
