// Who a security buggy is after (§3.3.283). It used to be the player, always: three scooters rode shoulder to
// shoulder and the buggy went past two of them. Now anybody riding with the player is as likely as they are, and
// a rival it picks is chased, blocked, squeezed and pulled over by the same code (patrol.ts) and loses the road
// the player would have lost. The fines, the heat and the banner stay the player's.

import * as C from './config';
import * as LAW from './law';
import type { Rider } from './types';
import type { World } from './world';

/** Rivals a buggy might pick: racing, and near enough to the leading human for them to see it done. */
function pack(w: World): Rider[] {
  const p = w.lead;
  return w.riders.filter(
    (r) =>
      !r.isPlayer &&
      !r.thug &&
      !r.ally &&
      !r.boss &&
      !r.finished &&
      r.state === 'ride' &&
      Math.abs(r.z - p.z) < LAW.PATROL.pack,
  );
}

/** The rival the next buggy goes for, by id, or -1: the leading human. */
export function pickMark(w: World): number {
  const near = w.wanted ? [] : pack(w);
  if (!near.length) return -1;
  const mine = 1 + Math.floor(w.heat);
  const i = Math.floor(w.patrolRng.float() * (mine + near.length));
  return i < mine ? -1 : near[i - mine].id;
}

/** Who the buggy on the road is after. */
export function marked(w: World): Rider {
  const t = w.patrol.target;
  return t < 0 ? w.lead : w.riders[t];
}

/** Rival `r` gives in to the buggy that has it: it brakes until it is waved on. */
export function pulledOver(w: World, r: Rider): boolean {
  const pt = w.patrol;
  if (!pt.active || pt.target !== r.id || pt.runs) return false;
  if (pt.mode === 'halt') return r.speed > LAW.PATROL.haltSpeed * 0.6;
  return (pt.mode === 'block' || pt.mode === 'squeeze') && pt.hold > LAW.PATROL.yieldAfter * C.TICK_HZ;
}
