// The teammate the player hires at the pit (src/pit.ts, §3.3.110). It is not in the race: it never places,
// its knockouts are not the player's, and it never lands a blow on the player (src/sim/combat.ts `friends`).
// It rides at the player's shoulder and goes after whoever comes within WING.near m of them.

import * as C from './config';
import type { World } from './world';
import { clamp, type Rider } from './types';
import { avoid, clampEdge } from './lanes';
import { harass, maybeSwing, shadow } from './pursuit';

/** The rider nearest the player, within WING.near m of them, for the teammate to block: rivals and thugs alike. */
function mark(w: World): Rider | null {
  const p = w.player;
  let best: Rider | null = null;
  let bestD = C.WING.near;
  for (const o of w.riders)
    if (!o.ally && !o.isPlayer && o.state === 'ride' && !o.finished && Math.abs(o.z - p.z) < bestD) {
      bestD = Math.abs(o.z - p.z);
      best = o;
    }
  return best;
}

export function wingThink(w: World, r: Rider): void {
  const p = w.player;
  const W = C.WING;
  const f = p.state === 'ride' && !p.finished ? mark(w) : null;
  let want: number;
  if (f) {
    if (r.intent !== 'harass' || r.foe !== f.id) harass(w, r, f, 0);
    want = shadow(w, r, f, 0, r.top);
    maybeSwing(w, r, 1);
  } else {
    // at the player's shoulder, a little ahead (and so, while they are down, all but stopped beside them)
    r.intent = 'race';
    const s = w.seen(p, r.react);
    want = clampEdge(s.x + r.foeSide * W.side);
    const dz = s.z + W.lead - r.z;
    r.pace = clamp(s.speed + clamp(dz * 0.8, -6, 8), 0, r.top);
  }
  r.wantX = w.road.clampWant(avoid(w, r, want), r.z, r.speed * 0.5);
}
