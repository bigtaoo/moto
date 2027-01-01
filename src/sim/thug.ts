// The shoulder thugs: they are not in the race, they lie in wait and work the leader over in pairs.

import * as C from './config';
import * as LAW from './law';
import type { World } from './world';
import type { Rider } from './types';
import { avoid, clampEdge, nearestLane } from './lanes';
import { fairTop, maybeSwing, shadow } from './pursuit';

/**
 * Shoulder thugs: wait, pull out as the leader arrives and work them over. A pair works together: from
 * both sides at once (pincer), or the far one gets in front of the leader and slows them while the
 * other strikes from the side. One that's nearly knocked off drops back for a moment, then comes again.
 */
export function thugThink(w: World, r: Rider): void {
  const p = w.riders[r.foe]; // the human it was waiting for (src/sim/threats.ts startAmbush)
  const G = C.GANG;
  const ahead = r.z - p.z;
  if (r.intentT > 0) r.intentT--;
  let want = r.x;
  if (r.gang === 'lurk') {
    r.pace = w.seen(p, r.react).speed * G.lurk;
    if (ahead < G.engageAt) {
      r.gang = 'attack';
      r.gangT = 0;
    }
  } else r.gangT++;
  const over = r.gangT > G.attackTime * C.TICK_HZ || p.state !== 'ride' || p.finished || ahead < -12;
  if ((r.gang === 'attack' || r.gang === 'back') && over) r.gang = 'leave';
  if (r.gang === 'attack' && r.hp <= 1 && r.hitT > 0) {
    r.gang = 'back';
    r.intentT = Math.round(C.AI.backTime * C.TICK_HZ);
  }
  if (r.gang === 'attack') {
    if (r.role === 'block') {
      // ride just in front of them in their lane (the lane, not their every twitch), a bit slower, so
      // they ride up into the fight; once they draw level it fights from that side like the other one
      const s = w.seen(p, r.react);
      if (r.intentT === 0 && Math.abs(s.x - C.LANE_X[r.lane]) > 1.75 + LAW.PATROL.laneCommit) {
        r.lane = nearestLane(s.x, false);
        r.intentT = LAW.PATROL.laneHold;
      }
      want = C.LANE_X[r.lane] + Math.max(-0.6, Math.min(0.6, s.x - C.LANE_X[r.lane]));
      const dz = s.z + G.blockAhead - r.z;
      r.pace = Math.max(0, Math.min(r.top, s.speed * G.blockPace + Math.max(-4, Math.min(4, dz * 1.2))));
      if (ahead < 1.5 || r.gangT > G.attackTime * C.TICK_HZ * 0.5) {
        r.role = 'strike';
        r.foeSide = r.x >= p.x ? 1 : -1;
      }
    } else want = shadow(w, r, p);
    r.pace = Math.min(r.pace, fairTop(r, p));
    maybeSwing(w, r, 1);
  } else if (r.gang === 'back') {
    const s = w.seen(p, r.react);
    want = clampEdge(s.x + r.foeSide * 3.8);
    r.pace = Math.max(0, s.speed - 4);
    if (r.intentT === 0) r.gang = 'attack';
    maybeSwing(w, r, 0.3);
  } else if (r.gang === 'leave') {
    r.pace = Math.max(0, p.speed - 9);
    want = r.foeSide * C.EDGE;
  }
  r.wantX = w.road.clampWant(avoid(w, r, want), r.z, r.speed * 0.5);
}
