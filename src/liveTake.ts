// T11 (§3.3.134): what the T11 pages change, kept here in the flow layer (the view never writes the save,
// src/layers.test.ts): the welcome back and the gift the title gives. X02: the track's take button is in
// src/trackTake.ts, for it pays through the lab's ledger: from here it had the lab fetched in a new player's first race.

import { gameNow } from './clock';
import { visit, type Gift } from './welcome';
import { dayMult } from './rewards';
import * as L from './sim/ladder';
import { storeSave, type Save } from './meta';
import * as funnel from './funnel';
import { dayOf } from './metrics';
import { takeGift, type Taken } from './tomorrow';

/** The day multiplier of the stage the career is on: what the track's and the welcome's cash scale by. */
export const liveMult = (save: Save): number => dayMult(L.stage(save.div, save.tier, save.endless).prize);

/** The title has been seen: the day noted, and the welcome back given (paid, kept, reported) if it is due. */
export function welcomeBack(save: Save): Gift | null {
  const g = visit(save, gameNow(), liveMult(save));
  storeSave(save);
  if (g) funnel.event('welcome_back', { away: g.away, cash: g.cash, show: g.show });
  return g;
}

/** S19: the title is up on the day tomorrow's gift is good: taken (paid, kept, reported); a stale one dropped. */
export function giftTake(save: Save): Taken | null {
  const g = takeGift(save, dayOf(gameNow()));
  storeSave(save);
  return g;
}
