// What each ride's engine sounds like, and how it is driven: T08 (§3.3.124). Until then every ride played
// the same `eng_base` and the first three differed only in playback speed, rising in a straight line with
// speed. Now each ride has a recording of its own, rides with gears climb through them (the pitch rising
// inside a gear and dropping back at the change, the throttle lifting for a moment), and the engine is
// louder and brighter while it pulls than while it cruises or slows.
//
// Every sound is still a CC0 recording (Playgama's rule 3.3.2): this only chooses how fast and how loud a
// file plays.

import type { BedName } from './audioFiles';

export interface Layer {
  n: BedName;
  /** Playback rate at the bottom and the top of the rev range. */
  lo: number;
  hi: number;
  /** Gain at a standstill and at top speed. */
  v0: number;
  v1: number;
}
export interface Ride {
  base: Layer;
  /** A second loop over the base: the rocket's fire, the bathtub's jet. */
  extra?: Layer;
  /** A sprite scattered faster with speed: the cart's rattle, the chair's casters. */
  grain?: { n: BedName; slots: number; lo: number; hi: number; vol: number };
  /** Gears across the speed range; 1 for none (an electric motor, a rocket, a jet). */
  gears: number;
}

/** L.VEHICLES order: Test Scooter, Shopping Cart, Office Chair, Mobility Scooter, Toilet Rocket, Jet Bathtub, then G17's six. */
export const RIDES: readonly Ride[] = [
  { base: { n: 'eng_scooter', lo: 0.8, hi: 1.55, v0: 0.55, v1: 1 }, gears: 3 },
  {
    base: { n: 'eng_cart', lo: 0.75, hi: 1.35, v0: 0.55, v1: 1 },
    grain: { n: 'rattle', slots: 5, lo: 4, hi: 16, vol: 0.5 },
    gears: 2,
  },
  {
    base: { n: 'eng_chair', lo: 0.8, hi: 1.6, v0: 0.5, v1: 1 },
    grain: { n: 'casters', slots: 3, lo: 6, hi: 22, vol: 0.55 },
    gears: 4,
  },
  { base: { n: 'eng_mobility', lo: 0.7, hi: 1.5, v0: 0.4, v1: 0.9 }, gears: 1 },
  {
    base: { n: 'eng_rocket', lo: 0.75, hi: 1.3, v0: 0.4, v1: 0.6 },
    extra: { n: 'eng_fire', lo: 0.85, hi: 1.25, v0: 0.35, v1: 1 },
    gears: 1,
  },
  {
    base: { n: 'eng_tub', lo: 0.75, hi: 1.35, v0: 0.4, v1: 0.6 },
    extra: { n: 'eng_jet', lo: 0.8, hi: 1.5, v0: 0.3, v1: 1 },
    gears: 1,
  },
  // the licence classes' rides (G17), on the same loops at rates of their own: a mower, a cart of cases, a bed
  // on castors, a dodgem, a deck on wheels, and the sled's jet
  { base: { n: 'eng_mobility', lo: 0.5, hi: 1.05, v0: 0.65, v1: 1 }, gears: 3 },
  {
    base: { n: 'eng_cart', lo: 0.6, hi: 1.1, v0: 0.5, v1: 0.9 },
    grain: { n: 'rattle', slots: 5, lo: 3, hi: 12, vol: 0.6 },
    gears: 2,
  },
  {
    base: { n: 'eng_chair', lo: 0.65, hi: 1.25, v0: 0.55, v1: 1 },
    grain: { n: 'casters', slots: 3, lo: 8, hi: 26, vol: 0.6 },
    gears: 2,
  },
  { base: { n: 'eng_mobility', lo: 0.95, hi: 1.9, v0: 0.5, v1: 1 }, gears: 1 },
  { base: { n: 'eng_scooter', lo: 0.6, hi: 1.2, v0: 0.5, v1: 0.9 }, gears: 2 },
  {
    base: { n: 'eng_rocket', lo: 0.9, hi: 1.5, v0: 0.3, v1: 0.55 },
    extra: { n: 'eng_jet', lo: 0.95, hi: 1.75, v0: 0.4, v1: 1 },
    gears: 1,
  },
];
/** Each ride's loops, made once (the bed used to build this array every frame). */
export const LAYERS: readonly (readonly Layer[])[] = RIDES.map((r) => (r.extra ? [r.base, r.extra] : [r.base]));
export const rideAt = (i: number): number => Math.max(0, Math.min(RIDES.length - 1, i | 0));
/** A rival is heard by its ride's loudest loop: the base, or the fire or the jet. */
export const signature = (r: Ride): Layer => r.extra ?? r.base;

/** How much of the pitch follows overall speed; the rest climbs inside each gear and drops at the change. */
const TREND = 0.6;
/** Down a gear only this far (of the speed range) under the change point, so a wobble doesn't hunt. */
const HYST = 0.04;
/** The throttle lifts this long (s) at a gear change. */
const LIFT = 0.14;
/** Speed gained per second (of top) that counts as full load; settled over about 1/SETTLE s. */
const FULL = 0.25;
const SETTLE = 5;

/**
 * One engine's state: its gear, how far up its revs are (0..1 of the ride's rate range), and its load
 * (0 coasting or braking, 0.5 cruising, 1 pulling hard). `step` once a frame; no allocation.
 */
export class Drive {
  gear = 0;
  rev = 0;
  load = 0.5;
  /** True on the frame a gear changed up: the rate should drop quickly rather than glide. */
  shifted = false;
  private last = -1;
  private acc = 0;
  private lift = 0;

  reset(): void {
    this.gear = 0;
    this.rev = 0;
    this.load = 0.5;
    this.shifted = false;
    this.last = -1;
    this.acc = 0;
    this.lift = 0;
  }

  /** `s`: speed over top, 0..1; `gears`: the ride's. */
  step(dt: number, s: number, gears: number): void {
    // heard for the first time (a rival coming into range at speed): already in its gear, not shifting up
    // through every one on its first frames
    if (this.last < 0) {
      this.last = s;
      this.gear = gears > 1 ? Math.min(gears - 1, Math.floor(s * gears)) : 0;
    }
    const a = dt > 0 ? (s - this.last) / dt : 0;
    this.last = s;
    this.acc += (a - this.acc) * Math.min(1, dt * SETTLE);
    this.shifted = false;
    if (gears > 1) {
      const band = 1 / gears;
      if (this.gear < gears - 1 && s >= (this.gear + 1) * band) {
        this.gear++;
        this.shifted = true;
        this.lift = LIFT;
      } else if (this.gear > 0 && s < this.gear * band - HYST) this.gear--;
      const u = Math.max(0, Math.min(1, (s - this.gear * band) / band));
      this.rev = TREND * s + (1 - TREND) * u;
    } else this.rev = s;
    this.lift = Math.max(0, this.lift - dt);
    this.load = this.lift > 0 ? 0.15 : Math.max(0, Math.min(1, 0.5 + (0.5 * this.acc) / FULL));
  }

  /** The playback rate on `L`: the rev range, nudged up a touch under load. */
  rate(L: Layer): number {
    return (L.lo + (L.hi - L.lo) * this.rev) * (1 + 0.04 * (this.load - 0.5));
  }

  /** The gain on `L` at speed `s`, louder pulling than cruising, quieter coasting. */
  vol(L: Layer, s: number): number {
    return (L.v0 + (L.v1 - L.v0) * s) * (0.75 + 0.5 * this.load);
  }
}
