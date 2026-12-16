// T17 (§3.3.142): what a multiplayer race pays. Each client pays its own rider into its own save, at its own
// career's rate: the same purse by place as a cup race (C.PRIZE, times the stage the career is on and the
// rebuilds), plus MP_BEAT for every other human who finished behind. A room of one against seven AI pays a
// cup race's purse and no more, so racing alone online is no better a farm than the cup; beating people is
// what pays extra. No KO or flair money: the race is an even field and the save's other numbers stay out.

import * as C from './sim/config';
import { careerPrize } from './free';
import { rebornPay } from './career';
import type { Save } from './meta';

/** The purse by place, the first stage's money: the cup's own (src/sim/config.ts PRIZE). */
export const MP_PRIZE: readonly number[] = C.PRIZE;
/** Per other human who finished behind (or never finished), the first stage's money. */
export const MP_BEAT = 120;

/** What `place` (1..8) pays this save, with `beaten` other humans behind it; 0 for a race not finished. */
export function mpPay(save: Pick<Save, 'div' | 'tier' | 'endless' | 'reborn'>, place: number, beaten: number): number {
  if (place < 1) return 0;
  const base = (MP_PRIZE[place - 1] ?? 0) + MP_BEAT * Math.max(0, beaten);
  return Math.round(base * careerPrize(save as Save) * rebornPay(save.reborn));
}
