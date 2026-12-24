// G04: the archive's rules (src/lab/core/dept.ts): every finished race is xp, win or lose, and every level is a gift.

import { event } from '../../funnel';
import type { Finish, LabSave, Rules } from '../core/dept';
import { part } from '../core/state';
import { levelOf, standOf, xpIn } from './levels';
import { type Loot, lend, paidTo, payAll, waiting } from './pay';
import { BACK, newXp, type Stand, xpOf } from './road';

/** Levels a results card pays by itself. More than that -- an old career's back pay -- wait in the archive for
 *  one tap, so the card says one thing and not thirty. */
export const ON_CARD = 5;

/** What a race did to the level, for its row on the results card. */
export interface Note {
  /** Xp of this race. */
  xp: number;
  /** Share of the bar that was full before it, 0 when a level was passed on the way. */
  was: number;
  now: Stand;
  /** Levels gone up. */
  up: number;
  /** What they gave, or null: none, or they wait. */
  loot: Loot | null;
  /** Levels waiting to be paid in the archive. */
  held: number;
}

/** Tell of `n` levels paid; `held`: taken by hand in the archive and not on the card. */
const told = (save: LabSave, n: number, held: boolean): void =>
  event('lv_up', { lv: levelOf(save), n, held: held ? 1 : 0, races: save.races });

/** Take what waits, from the archive's page. Null: nothing did. */
export function claim(save: LabSave): Loot | null {
  const n = waiting(save);
  const loot = payAll(save);
  if (loot) told(save, n, true);
  return loot;
}

function settle(save: LabSave, f: Finish): Note {
  const r = part(save, 'archive');
  const before = standOf(save);
  // the levels paid are read before the xp grows: a record without them counts as paid up to here
  r.got = paidTo(save);
  const base = xpOf(
    { place: f.place, kos: f.w?.kos ?? 0, falls: f.falls },
    f.kind === 'rally' || f.kind === 'tower' ? f.share / 2 : f.share,
  );
  const xp = f.kind === 'cup' ? newXp(base, before.lv, save.races) : base;
  r.xp = xpIn(save) + xp;
  const now = standOf(save);
  const n = waiting(save);
  let loot: Loot | null = null;
  if (n && n <= ON_CARD) {
    loot = payAll(save);
    told(save, n, false);
  } else lend(save);
  return {
    xp,
    was: now.lv > before.lv ? 0 : before.have / before.cost,
    now,
    up: loot ? n : 0,
    loot,
    held: loot ? 0 : n,
  };
}

export const rules: Rules = {
  first(save, races) {
    const r = part(save, 'archive');
    // the race that opens the archive is about to be settled for itself
    const since = Math.max(0, save.played - races - 1);
    r.xp = races * BACK.before + since * BACK.since;
    r.got = 1;
  },
  settle,
  dot: (save) => (waiting(save) ? 1 : 0),
  level: levelOf,
};
