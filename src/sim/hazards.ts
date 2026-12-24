// Each division's roadside hazard (cows, tumbleweeds, leaves, ice, a burst hydrant) and the oil slicks poured
// from the oil can. Placed from the race's own dice stream, so they don't shift traffic, AI or blows.

import * as C from './config';
import { HAZARD, OIL, CONE } from './fun';
import type { Hazard, Rider, Side } from './types';
import type { World } from './world';
import { ROAD_HAZARD } from './roads';
import { classParts } from './classSlot';
import { crash } from './combat';
import { knack } from './seats';
import { RIDE } from './rideKnacks';
import { armFx, spend } from './armKnacks';

const H = { ...HAZARD, ...ROAD_HAZARD };
const KIND = {
  meadow: 'cow',
  desert: 'weed',
  autumn: 'leaves',
  snow: 'ice',
  dusk: 'hydrant',
  harbour: 'lift',
  lot: 'cart',
  airport: 'tug',
  park: 'cup',
  track: 'sled',
} as const;
const OUT = C.ROAD_HALF + 2;

/** A triangle wave over `period` ticks, -1..1 (no Math.sin in the sim: it may differ between engines). */
function tri(t: number, period: number): number {
  const u = (((t % period) + period) % period) / period;
  return u < 0.5 ? 4 * u - 1 : 3 - 4 * u;
}

/** Ticks a tumbleweed (a train of trolleys, a baggage train) takes to cross the road and roll back in again. */
const across = (kind: 'weed' | 'cart' | 'tug') => Math.round(((2 * OUT) / H[kind].speed) * C.TICK_HZ);
const rollPeriod = { weed: across('weed'), cart: across('cart'), tug: across('tug') };
/** Ticks a cow (a forklift, a teacup) takes to go from one end of its beat to the other and back. */
const beat = (kind: 'cow' | 'lift' | 'cup') => Math.round(((4 * H[kind].roam) / H[kind].speed) * C.TICK_HZ);
const walkPeriod = { cow: beat('cow'), lift: beat('lift'), cup: beat('cup') };

/** The test sled: where it stands clear of the road, the ticks it waits there, and the ticks its run across takes. */
const SLED_X = C.ROAD_HALF + H.sled.clear;
const SLED_WAIT = Math.round(H.sled.wait * C.TICK_HZ);
const SLED_RUN = Math.round(((2 * SLED_X) / H.sled.speed) * C.TICK_HZ);
/** Ticks until the sled's next run, 0 while it runs, and how far across it is (-1..1 of the way), at `tick`. */
export function sledAt(tick: number, phase: number): { wait: number; at: number; side: Side } {
  const u = (tick + phase) % (2 * (SLED_WAIT + SLED_RUN));
  const back = u >= SLED_WAIT + SLED_RUN;
  const v = back ? u - SLED_WAIT - SLED_RUN : u;
  const side: Side = back ? -1 : 1;
  if (v < SLED_WAIT) return { wait: SLED_WAIT - v, at: -side, side };
  return { wait: 0, at: side * (-1 + (2 * (v - SLED_WAIT)) / SLED_RUN), side };
}

/** Ticks between two trolleys of a train: about a trolley's length at their pace. */
const CART_GAP = Math.round((1.35 / H.cart.speed) * C.TICK_HZ);
/** ...and between two carts of a baggage train. */
const TUG_GAP = Math.round((H.tug.apart / H.tug.speed) * C.TICK_HZ);

/** The ones that are solid: ridden into, they are a crash, and the riders who see them coming steer round. */
const SOLID = { cow: true, lift: true, tug: true, sled: true };
type Solid = keyof typeof SOLID;
const solid = (kind: Hazard['kind']): kind is Solid => kind in SOLID;

export function placeHazards(w: World): void {
  const kind = KIND[w.div.env];
  const k = H[kind];
  const rng = w.funRng;
  for (let i = 0; i < k.count; i++) {
    let z = w.length * (H.from + ((H.to - H.from) * (i + 0.2 + rng.float() * 0.6)) / k.count);
    // clear of the ramps' run-ups and landings
    for (const r of w.road.ramps) if (Math.abs(r.z - z) < 22) z = r.z + 26;
    const side: Side = rng.float() < 0.5 ? -1 : 1;
    const phase = rng.int(1000);
    const h = (o: Partial<Hazard>) =>
      w.hazards.push({ id: w.nextId++, kind, x: 0, px: 0, z, cx: 0, w: 0, side, phase, t: 0, ...o });
    if (kind === 'cow') h({ cx: (rng.float() - 0.5) * 3 });
    else if (kind === 'lift' || kind === 'cup' || kind === 'sled') h({});
    else if (kind === 'weed')
      for (let j = 0; j < H.weed.n; j++)
        h({ z: z + j * 7, phase: phase + Math.round((j * rollPeriod.weed) / H.weed.n) });
    // a train of trolleys: nose to tail across the road, not one after another down it
    else if (kind === 'cart') for (let j = 0; j < H.cart.n; j++) h({ z: z + j * 0.3, phase: phase + j * CART_GAP });
    // a baggage train: the tug (its last phase, so the furthest across) and the carts behind it
    else if (kind === 'tug') for (let j = 0; j < H.tug.n; j++) h({ phase: phase + (H.tug.n - 1 - j) * TUG_GAP, w: j });
    else if (kind === 'hydrant') h({ x: side * (C.ROAD_HALF + 0.3) });
    else h({ cx: [-3.5, 0, 3.5][rng.int(3)], w: 7 });
  }
  moveHazards(w);
  for (const h of w.hazards) h.px = h.x;
}

function moveHazards(w: World): void {
  for (const h of w.hazards) {
    h.px = h.x;
    if (h.kind === 'cow' || h.kind === 'lift' || h.kind === 'cup') {
      if (h.kind === 'cup' && h.t > 0) h.t--;
      const x = h.cx + H[h.kind].roam * tri(w.tick + h.phase, walkPeriod[h.kind]);
      if (x !== h.x) h.side = x > h.x ? 1 : -1;
      h.x = x;
    } else if (h.kind === 'sled') {
      const s = sledAt(w.tick, h.phase);
      h.x = s.at * SLED_X;
      h.side = s.side;
    } else if (h.kind === 'weed' || h.kind === 'cart' || h.kind === 'tug') {
      if (h.t > 0) h.t--;
      const period = rollPeriod[h.kind];
      const u = ((w.tick + h.phase) % period) / period;
      h.x = h.side * (-OUT + 2 * OUT * u);
    }
  }
}

/** The player on the mobility scooter: oil and slippery patches don't upset it. */
const sure = (w: World, r: Rider) => knack(w, r, 'grip') > 0;

/** The slippery patch under (x, z), if any. */
export function patchAt(w: World, x: number, z: number): Hazard | null {
  for (const h of w.hazards) {
    if (
      (h.kind === 'leaves' || h.kind === 'ice') &&
      z >= h.z &&
      z < h.z + H[h.kind].len &&
      Math.abs(x - h.cx) < h.w / 2
    )
      return h;
  }
  return null;
}

/** Spraying this tick? */
export const spraying = (w: World, h: Hazard): boolean => (w.tick + h.phase) % H.hydrant.cycle < H.hydrant.on;

/** The puddle under (x, z), if any (rain only). */
export function puddleAt(w: World, x: number, z: number): Hazard | null {
  for (const h of w.hazards)
    if (h.kind === 'puddle' && z >= h.z && z < h.z + (h.len ?? 0) && Math.abs(x - h.cx) < h.w / 2) return h;
  return null;
}

/** Metres along lane x from z to the next cow or other solid thing, for the AI's look ahead (Infinity: none). */
export function cowAhead(w: World, x: number, z: number): number {
  let best = Infinity;
  for (const h of w.hazards) {
    if (!solid(h.kind) || Math.abs(h.x - x) > H[h.kind].halfW + 1.1) continue;
    const d = h.z - z - H[h.kind].halfL;
    if (d > -H[h.kind].halfL && d < best) best = Math.max(0, d);
  }
  return best;
}

/** A rival holding the oil can pours it when someone rides close behind it in its line; one holding a cone throws it ahead. */
function aiPour(w: World, r: Rider): void {
  for (const o of w.riders) {
    if (o === r || o.state !== 'ride' || o.thug) continue;
    const dz = r.weapon === 'oil' ? r.z - o.z : o.z - r.z;
    if (dz > 3 && dz < 14 && Math.abs(o.x - r.x) < 1.4) {
      w.tryAttack(r);
      return;
    }
  }
}

/** Pour the oil can out behind `r`. */
export function pour(w: World, r: Rider): boolean {
  const z = r.z - OIL.back;
  const big = armFx(w, r, 'big');
  w.slicks.push({ id: w.nextId++, x: w.road.clampX(r.x, z), z, by: r.id, t: OIL.life, ...(big ? { big } : null) });
  spend(w, r, true); // the can is empty now
  r.atkCd = C.ATTACK.cooldown;
  w.events.push({ type: 'oil', rider: r.id, x: r.x, z });
  return true;
}

/** Each tick, after the pickups: hazards move and catch riders, slicks catch riders. */
export function updateHazards(w: World): void {
  moveHazards(w);
  if (w.tick % 6 === 0)
    for (const r of w.riders)
      if (!r.isPlayer && (r.weapon === 'oil' || r.weapon === 'cone') && r.state === 'ride' && r.airT === 0)
        aiPour(w, r);
  for (let i = w.slicks.length - 1; i >= 0; i--) {
    const s = w.slicks[i];
    if (--s.t <= 0) {
      w.slicks.splice(i, 1);
      continue;
    }
    for (const r of w.riders) {
      if (r.state !== 'ride' || r.airT > 0 || r.invT > 0) continue;
      const own = r.id === s.by;
      const half = s.bag ? RIDE.bags.half : OIL.halfW * (1 + (s.big ?? 0) * 1e-3);
      if (Math.abs(r.x - s.x) > half || Math.abs(r.z - s.z) > OIL.halfZ) continue;
      if ((s.bag || s.wet) && (own || r.ally)) continue;
      // the mobility scooter's knack: its tyres don't care about oil (src/sim/ladder.ts PERK)
      if ((own && OIL.life - s.t < OIL.grace) || (!s.cone && !s.bag && sure(w, r))) continue;
      if (!own) {
        r.hitBy = s.by;
        r.shoveT = Math.max(r.shoveT, 1);
      }
      w.slicks.splice(i, 1);
      const side = r.x >= s.x ? 1 : -1;
      if (s.by === 0 && !own && !s.bag && !s.cone) w.countArm(s.wet ? 'mop' : 'oil');
      if (s.bag) crash(w, r, 'bag', side * OIL.kick);
      else if (!s.cone) crash(w, r, s.wet ? 'puddle' : 'oil', side * OIL.kick);
      else {
        // a boss' cone (src/sim/bossMove.ts): ridden into, it wobbles the rider and takes their pace
        r.vx += side * CONE.kick;
        r.stagT = Math.max(r.stagT, CONE.stag);
        r.speed *= CONE.slow;
        w.events.push({ type: 'cone', rider: r.id, x: s.x, z: s.z });
      }
      break;
    }
  }
  for (const h of w.hazards) {
    if (solid(h.kind)) {
      const K = H[h.kind];
      for (const r of w.riders) {
        if (r.state !== 'ride' || r.airT > 0 || r.invT > 0) continue;
        if (Math.abs(r.x - h.x) < K.halfW + 0.4 && Math.abs(r.z - h.z) < K.halfL + 0.5)
          crash(w, r, h.kind, r.x >= h.x ? 3 : -3);
      }
    } else if ((h.kind === 'weed' || h.kind === 'cart') && h.t === 0) {
      const K = H[h.kind];
      for (const r of w.riders) {
        if (r.state !== 'ride' || r.airT > 0) continue;
        if (Math.abs(r.x - h.x) > K.r + 0.4 || Math.abs(r.z - h.z) > K.r + 0.5) continue;
        r.vx += h.side * K.push;
        r.latV = 0;
        r.stagT = Math.max(r.stagT, h.kind === 'cart' ? H.cart.stag : 8);
        r.speed *= h.kind === 'cart' ? H.cart.slow : 0.93;
        h.t = K.regrow;
        w.events.push({ type: 'weed', hazard: h.id, rider: r.id });
        break;
      }
    } else if (h.kind === 'cup' && h.t === 0) {
      const K = H.cup;
      for (const r of w.riders) {
        if (r.state !== 'ride' || r.airT > 0) continue;
        if (Math.abs(r.x - h.x) > K.r + 0.4 || Math.abs(r.z - h.z) > K.r + 0.5) continue;
        r.vx += (r.x >= h.x ? 1 : -1) * K.push;
        r.latV = 0;
        r.stagT = Math.max(r.stagT, K.stag);
        r.speed *= K.slow;
        h.t = K.regrow;
        w.events.push({ type: 'weed', hazard: h.id, rider: r.id });
        break;
      }
    } else if (h.kind === 'hydrant' && spraying(w, h)) {
      const Y = H.hydrant;
      for (const r of w.riders) {
        if (r.state !== 'ride' || r.airT > 0 || Math.abs(r.z - h.z) > Y.halfZ) continue;
        if (C.ROAD_HALF - r.x * h.side > Y.reach) continue;
        r.vx -= h.side * Y.push * C.DT;
        r.speed *= Y.slow;
      }
    }
  }
  if (!w.rain) return;
  for (const r of w.riders) {
    if (r.state !== 'ride' || r.airT > 0) continue;
    const h = puddleAt(w, r.x, r.z);
    if (h) classParts().wade(w, r, sure(w, r));
    else r.wet = 0;
  }
}

/** How well `r` can steer here (1 off a patch), and how much of a sideways shove it keeps each tick. */
export function grip(w: World, r: Rider): { grip: number; carry: number } | null {
  if (sure(w, r)) return null;
  const h = patchAt(w, r.x, r.z);
  if (h) return H[h.kind as 'leaves' | 'ice'];
  return w.rain && puddleAt(w, r.x, r.z) ? classParts().PUDDLE : null;
}
