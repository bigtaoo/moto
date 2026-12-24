// T11 (§3.3.134): what the T11 pages change, kept here in the flow layer (the view never writes the save,
// src/layers.test.ts): the track's take button and the welcome back the title gives.

import { gameNow } from './clock';
import { liveOf } from './live';
import { claimAll, type Claimed } from './season';
import { visit, type Gift } from './welcome';
import { dayMult } from './rewards';
import * as L from './sim/ladder';
import { storeSave, type Save } from './meta';
import * as funnel from './funnel';
import { dayOf } from './metrics';
import { takeGift, type Taken } from './tomorrow';
import { payLab } from './trackLab';

/** The day multiplier of the stage the career is on: what the track's and the welcome's cash scale by. */
export const liveMult = (save: Save): number => dayMult(L.stage(save.div, save.tier, save.endless).prize);

/** The track's take button: every tier reached claimed, the lab's part of them with it (G22), the save kept and the take reported. */
export function takeTrack(save: Save): Claimed {
  const l = liveOf(save, gameNow());
  const from = l.trk.got;
  const got = claimAll(save, l, liveMult(save));
  const forLab = payLab(save, from, from + got.tiers);
  storeSave(save);
  if (got.tiers > 0)
    funnel.event('track_claim', {
      s: l.trk.s,
      tiers: got.tiers,
      cash: got.cash,
      show: got.show,
      look: got.look ? 1 : 0,
      ...forLab,
    });
  return got;
}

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
