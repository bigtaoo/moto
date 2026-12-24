// The teammate the player hires at the pit (src/pit.ts, §3.3.110). It is not in the race: it never places,
// its knockouts are not the player's, and it never lands a blow on the player (src/sim/combat.ts `friends`).
// It rides at the player's shoulder and goes after whoever comes within WING.near m of them.
//
// G18b: one of the crew in the job (WorldOpts.mate) rides it the way they ride as a rival (traits.ts): where they keep
// to, how far they will go and for whom, and how readily they swing. How hard they hit is the block's (build.ts).

import * as C from './config';
import type { World } from './world';
import { clamp, type Rider } from './types';
import { avoid, clampEdge } from './lanes';
import { harass, maybeSwing, shadow } from './pursuit';
import { SCAV_SWING, weave } from './traits';

export interface Habit {
  /** Metres from the player within which they go for someone. */
  near: number;
  /** Where they ride with nobody about: metres ahead of the player, and to the side of them. */
  lead: number;
  side: number;
  /** How readily they swing: 1 is Mate. */
  keen: number;
  /** Whom they go for first: whoever is in front of the player, or behind them. Absent: the nearest. */
  first?: 'front' | 'back';
  /** Metres to either side they weave as they go. */
  sway?: number;
  /** Metres from the player they will go to for whoever hit them last. */
  avenge?: number;
  /** Metres ahead they will go to for a weapon on the road, while nobody needs seeing to. */
  forage?: number;
}

const MATE: Habit = { near: C.WING.near, lead: C.WING.lead, side: C.WING.side, keen: 1 };

/** By roster number, as traits.ts TRAIT_OF; 0 is plain Mate, who rides as every teammate used to. */
export const HABITS: readonly Habit[] = [
  MATE,
  // Bumper, the cutter: out in front, clearing the player's lane
  { near: 18, lead: 7, side: 0.9, keen: 1.05, first: 'front' },
  // Wobbles, the weaver: all over the road beside them; nobody gets past on that side
  { near: 14, lead: 1, side: 2.8, keen: 0.9, sway: 1.3 },
  // Dent, the grudge: minds their own business until somebody hits the player, then goes a long way for them
  { near: 9, lead: 1.5, side: 2.4, keen: 1.15, avenge: 34 },
  // Sticker, the drafter: tucked in on the player's tail, watching their back
  { near: 16, lead: -5, side: 0.8, keen: 1, first: 'back' },
  // Nugget, the flincher: never leaves the player's side, and would rather not
  { near: 8, lead: 0.5, side: 1.9, keen: 0.7 },
  // Torque, the launcher: goes for whoever is ahead, from further off than anyone
  { near: 26, lead: 4, side: 2.6, keen: 1.1, first: 'front' },
  // Crumple, the scavenger: picks up whatever lies on the road, and is a menace with it
  { near: 13, lead: 3, side: 2.6, keen: 0.95, forage: 35 },
];

/** Someone on the wrong side of the player for a mate who looks the other way first counts as this much further off, m. */
const OTHER_WAY = 10;

/** The rider nearest the player, within `h.near` m of them, for the teammate to block: rivals and thugs alike. */
function mark(w: World, h: Habit): Rider | null {
  const p = w.player;
  let best: Rider | null = null;
  let bestD = h.near;
  for (const o of w.riders) {
    if (o.ally || o.isPlayer || o.state !== 'ride' || o.finished) continue;
    const d = Math.abs(o.z - p.z);
    if (h.avenge && o.id === p.hitBy && d < h.avenge) return o;
    const turned = h.first && o.z > p.z !== (h.first === 'front') ? OTHER_WAY : 0;
    if (d < h.near && d + turned < bestD) {
      bestD = d + turned;
      best = o;
    }
  }
  return best;
}

/** The weapon a forager goes for next: the nearest ahead that it can still steer to. */
function find(w: World, r: Rider, look: number): number | null {
  let x: number | null = null;
  let best = look;
  for (const k of w.pickups) {
    const d = k.z - r.z;
    if (d > 1 && d < best && Math.abs(k.x - r.x) < 1.5 + d * 0.2) {
      best = d;
      x = k.x;
    }
  }
  return x;
}

export function wingThink(w: World, r: Rider): void {
  const p = w.player;
  const h = HABITS[w.mate ?? 0] ?? MATE;
  const f = p.state === 'ride' && !p.finished ? mark(w, h) : null;
  let want: number;
  if (f) {
    if (r.intent !== 'harass' || r.foe !== f.id) harass(w, r, f, 0);
    want = shadow(w, r, f, 0, r.top);
    maybeSwing(w, r, h.forage && r.weapon ? h.keen * SCAV_SWING : h.keen);
  } else {
    // at the player's shoulder, a little ahead (and so, while they are down, all but stopped beside them)
    r.intent = 'race';
    const s = w.seen(p, r.react);
    want = clampEdge(s.x + r.foeSide * h.side);
    const dz = s.z + h.lead - r.z;
    r.pace = clamp(s.speed + clamp(dz * 0.8, -6, 8), 0, r.top);
    const loot = h.forage && !r.weapon ? find(w, r, h.forage) : null;
    if (loot !== null) want = loot;
  }
  if (h.sway) want = clampEdge(want + h.sway * weave(w.tick, r.id));
  r.wantX = w.road.clampWant(avoid(w, r, want), r.z, r.speed * 0.5);
}
