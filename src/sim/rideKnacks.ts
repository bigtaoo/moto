// What the licence classes' six rides do in a race (G17, rides.ts RidePerk). Everything here is behind
// `knack`: a race without one of these rides (or a block that gives one of them as a second knack) never
// writes a field, so it runs as it did before they came, bit for bit.

import * as C from './config';
import type { RidePerk } from './rides';
import { knack } from './seats';
import type { Rider } from './types';
import type { World } from './world';

export const RIDE = {
  /** Within `back` metres behind and `half` to either side, at `from` m/s or faster: keeps 1 - `slow` a tick. */
  mow: { back: 9, half: 1.7, from: 10, slow: 0.012 },
  /** `n` suitcases; one dropped lies `life` ticks, `back` metres behind, and leaves its owner alone. */
  bags: { n: 3, back: 2.6, life: 25 * C.TICK_HZ, half: 0.8 },
  /** A hit point back after this many ticks of riding. */
  drip: { every: 7 * C.TICK_HZ },
  /** Sideways m/s given to the one bumped, and the ticks until it bumps again. */
  bumper: { push: 7, cd: 24, stag: 12 },
  /** Ticks to pump up again; ticks in the air per metre of car over the closing speed, within `air`. */
  bounce: { cd: 14 * C.TICK_HZ, over: 7, air: [14, 34] as const, keep: 0.94, safe: 6 },
  /** Below this share of its top speed it accelerates so many times as hard. */
  launch: { below: 0.85, times: 2.6 },
};

/** What the new knacks keep count of, for a rider that has one of them. */
export interface OwnKnack {
  /** Suitcases still aboard. */
  bags: number;
  /** Ticks towards the next hit point. */
  drip: number;
  /** Ticks until it can bump or bounce again. */
  wait: number;
}

const COUNTS: readonly RidePerk[] = ['bags', 'drip', 'bumper', 'bounce'];

/** At the start: a counter for each human whose knack needs one. */
export function fitKnacks(w: World): void {
  for (const r of w.riders)
    if (r.isPlayer && COUNTS.some((k) => knack(w, r, k)))
      r.own = { bags: Math.round(RIDE.bags.n * knack(w, r, 'bags')), drip: 0, wait: 0 };
}

/** Each tick, once everyone has moved: the clippings, the drip, the pumping up. */
export function updateKnacks(w: World): void {
  for (const r of w.riders) {
    if (!r.isPlayer || r.state !== 'ride') continue;
    const mow = knack(w, r, 'mow');
    if (mow) spray(w, r, mow);
    const o = r.own;
    if (!o) continue;
    if (o.wait > 0) o.wait--;
    const drip = knack(w, r, 'drip');
    if (!drip || r.hp >= r.maxHp) o.drip = 0;
    else if (++o.drip >= RIDE.drip.every / drip) {
      o.drip = 0;
      r.hp = Math.min(r.maxHp, r.hp + 1);
      w.events.push({ type: 'drip', rider: r.id });
    }
  }
}

function spray(w: World, r: Rider, k: number): void {
  const M = RIDE.mow;
  if (r.speed < M.from || r.airT > 0) return;
  for (const o of w.riders) {
    if (o.isPlayer || o.ally || o.state !== 'ride' || o.airT > 0) continue;
    const dz = r.z - o.z;
    if (dz > 0.5 && dz < M.back && Math.abs(o.x - r.x) < M.half) o.speed *= 1 - M.slow * k;
  }
}

/** A blow lands on `v`: a suitcase takes it, if there is one, and is left on the road behind. */
export function bagTakes(w: World, v: Rider): boolean {
  if (!v.own || v.own.bags <= 0) return false;
  v.own.bags--;
  const z = v.z - RIDE.bags.back;
  const x = w.road.clampX(v.x, z);
  w.slicks.push({ id: w.nextId++, x, z, by: v.id, t: RIDE.bags.life, bag: true });
  w.events.push({ type: 'bag', rider: v.id, x, z, left: v.own.bags });
  return true;
}

/** Two riders touch side to side, `b` on side `s` of `a`: a bumper car throws the other one off. */
export function bump(w: World, a: Rider, b: Rider, s: 1 | -1): void {
  if (a.isPlayer) shunt(w, a, b, s);
  if (b.isPlayer) shunt(w, b, a, s === 1 ? -1 : 1);
}

function shunt(w: World, r: Rider, o: Rider, s: 1 | -1): void {
  const k = knack(w, r, 'bumper');
  if (!k || !r.own || r.own.wait > 0 || o.isPlayer || o.ally) return;
  const B = RIDE.bumper;
  r.own.wait = B.cd;
  o.vx += s * B.push * k * (o.boss ? 0.4 : 1);
  o.latV = 0;
  o.stagT = Math.max(o.stagT, B.stag);
  // whatever it is thrown into counts as a shove of the player's
  o.shoveT = C.SHOVE.ticks;
  o.hitBy = r.id;
  w.events.push({ type: 'bump', from: r.id, to: o.id, side: s });
}

/** `r` has ridden into a car going `carSpeed`: a duck with air in it goes over the top. */
export function bounceOver(w: World, r: Rider, carSpeed: number): boolean {
  const k = knack(w, r, 'bounce');
  if (!k || !r.own || r.own.wait > 0) return false;
  const B = RIDE.bounce;
  r.own.wait = Math.round(B.cd / k);
  r.speed *= B.keep;
  const close = Math.max(1, Math.abs(r.speed - carSpeed));
  const t = Math.round((B.over / close) * C.TICK_HZ);
  r.airT = r.airMax = Math.min(B.air[1], Math.max(B.air[0], t));
  r.invT = Math.max(r.invT, r.airT + B.safe);
  r.atkT = 0;

  w.events.push({ type: 'boing', rider: r.id });
  return true;
}

/** What `r`'s acceleration is multiplied by at its speed now. */
export function launch(w: World, r: Rider): number {
  if (!r.isPlayer || r.speed >= r.top * RIDE.launch.below) return 1;
  const k = knack(w, r, 'launch');
  return k ? RIDE.launch.times * k : 1;
}
