// The promotion (G10; until then the rebuild, S13): a career that has passed the exam starts the ladder again in
// the next licence class. `save.reborn` counts them and is the class.
//
// Rules only: who may, and the safe crate that comes with it, are src/lab/licence/rules.ts'; the page and its
// ceremony src/view/lab/licencePage.ts. Not on the first screen.

import type { Save } from './meta';
import { examDue } from './rebirthRule';
import { newCup } from './cup';
import { newFeud } from './feud';
import { rebornPay } from './career';
import { PAINTS } from './shop';
import { keepPrize } from './lab/sponsor/record';

/** The paint class number `n` comes with (index into PAINTS), or -1 past the last one. */
export const rebirthPaint = (n: number): number => PAINTS.findIndex((p) => p.reborn === n);

export interface Promoted {
  /** The class it is now (1: C). */
  n: number;
  /** What every race pays now, and paid before. */
  pay: number;
  was: number;
  /** The paint it gave (worn at once), or -1. */
  paint: number;
}

/**
 * One class up. What goes is what stands on the class: the three upgrade lines, the tune-up, the wear, the cup
 * and the climb, the feuds. The money, the rides, the lab and everything else stay.
 */
export function promote(save: Save): Promoted | null {
  if (!examDue(save)) return null;
  const was = rebornPay(save.reborn);
  keepPrize(save);
  save.up = { top: 0, steer: 0, hp: 0 };
  save.tune = { top: 0, steer: 0, hp: 0 };
  save.wear = 0;
  save.tier = 0;
  save.div = 0;
  save.reach = 0;
  save.endless = 0;
  save.gate = 0;
  save.cup = newCup();
  save.feud = newFeud();
  save.grudges = [];
  save.reborn++;
  const paint = rebirthPaint(save.reborn);
  if (paint >= 0) {
    if (!save.paint.owned.includes(paint)) save.paint.owned.push(paint);
    save.paint.cur = paint;
  }
  return { n: save.reborn, pay: rebornPay(save.reborn), was, paint };
}
