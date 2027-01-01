// The cup boss' signature move (§3.3.110): one per division (src/sim/fun.ts BOSS_MOVE), wound up in plain
// sight before it comes, so a rider who reads the wind-up can get out of its line. Only ever aimed back
// down the road: the boss is in front, the ones it is shaking off are behind.

import * as C from './config';
import { BOSS_MOVE as M, HAZARD, OIL } from './fun';
import { sendPatrol } from './patrol';
import type { BossMove, Rider } from './types';
import type { World } from './world';

/** Riders in the window behind the boss that its move is for (the buggy is only ever called on the player). */
const marks = (w: World, b: Rider, move: BossMove): Rider[] =>
  w.riders.filter(
    (o) =>
      o !== b &&
      !o.thug &&
      o.state === 'ride' &&
      (o.isPlayer || move !== 'buggy') &&
      b.z - o.z > M.back[0] &&
      b.z - o.z < M.back[1] &&
      Math.abs(o.x - b.x) < M.side,
  );

/** The two clocks of one boss: the World's own for the first, World.twin's for a second. */
type Clocks = Pick<World, 'bossT' | 'bossCd'>;

/** Each tick, after the hazards. */
export function updateBoss(w: World): void {
  if (w.boss < 0) return;
  // no buggies in a hunt (world.ts): a boss who would whistle one up does the other thing
  const own = M.by[w.div.env];
  const move = w.hunt && own === 'buggy' ? M.twin[own] : own;
  tick(w, w, w.riders[w.boss], move);
  if (w.twin) tick(w, w.twin, w.riders[w.twin.id], M.twin[move]);
}

function tick(w: World, k: Clocks, b: Rider, move: BossMove): void {
  if (k.bossCd > 0) k.bossCd--;
  if (b.state !== 'ride' || b.finished) {
    k.bossT = 0; // knocked off mid wind-up: the move is lost
    return;
  }
  if (k.bossT > 0) {
    if (--k.bossT === 0) {
      k.bossCd = M.cd * C.TICK_HZ;
      act(w, b, move);
    }
  } else if (k.bossCd === 0 && w.tick % 6 === 0 && marks(w, b, move).length) {
    k.bossT = M.wind;
    w.events.push({ type: 'bossWind', rider: b.id, move });
  }
}

function act(w: World, b: Rider, move: BossMove): void {
  const z = b.z - M.drop;
  const put = (x: number, cone: boolean) =>
    w.slicks.push({ id: w.nextId++, x: w.road.clampX(x, z), z, by: b.id, t: OIL.life, cone });
  if (move === 'cones') for (const dx of M.cones) put(b.x + dx, true);
  else if (move === 'oil') put(b.x, false);
  else if (move === 'ice')
    w.hazards.push({
      id: w.nextId++,
      kind: 'ice',
      x: 0,
      px: 0,
      z: z - HAZARD.ice.len,
      cx: b.x,
      w: M.iceW,
      side: 1,
      phase: 0,
      t: 0,
    });
  else if (move === 'foam') for (const o of marks(w, b, move)) o.blindT = C.GEAR.blind;
  else if (!w.patrol.active) sendPatrol(w, true);
  w.events.push({ type: 'bossMove', rider: b.id, move, x: b.x, z });
}
