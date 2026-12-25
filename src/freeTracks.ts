// The free race's list of tracks and the stakes it offers (X04: out of src/free.ts, which the first download
// carries; only the picker, src/view/scenes.ts, reads these, and it is loaded the first time it is opened).

import { PRIZE } from './sim/config';
import * as L from './sim/ladder';
import { NEW_ROADS, OLD_ROADS } from './sim/roads';
import type { Save } from './meta';
import { reached } from './garageRules';
import { stageName } from './names';
import { rebornPay } from './career';
import { freeOdds, stakes, STAKES } from './free';

/** A track the player can ride: a division of a season they have been in. */
export interface Scene {
  div: number;
  tier: number;
  /** G18a: a licence class's road, by its id (src/sim/roads.ts), ridden at the division's own pace. */
  road?: number;
  name: string;
  /** The stage's purse, against which the odds are set. */
  prize: number;
  /** The odds the stake is paid at here, 1 at most (`freeOdds`). */
  edge: number;
  /** This is the stage the cup is at. */
  here: boolean;
}

/** Every track open to the player: all of an earlier season, and this one as far as they have got; and in each of
 *  those seasons the roads the licence has brought so far (G18a), from the harbour in class C to the proving ground in SS (G18b). */
export function scenes(save: Save): Scene[] {
  const out: Scene[] = [];
  for (let tier = 0; tier <= save.tier; tier++) {
    const last = tier < save.tier ? L.DIVISIONS.length - 1 : reached(save);
    for (let div = 0; div <= last; div++) {
      const st = L.stage(div, tier, tier === save.tier ? save.endless : 0);
      out.push({
        div,
        tier,
        name: stageName(div, tier, tier === save.tier ? save.endless : 0),
        prize: st.prize,
        edge: freeOdds(save, { div, tier }),
        here: tier === save.tier && div === save.div,
      });
    }
    const plus = tier === save.tier ? save.endless : 0;
    for (let i = 0; i < Math.min(NEW_ROADS.length, save.reborn); i++) {
      const road = OLD_ROADS + i;
      const { prize } = L.stage(0, tier, plus, 0, road);
      out.push({
        div: 0,
        tier,
        road,
        name: stageName(0, tier, plus, 0, road),
        prize,
        edge: freeOdds(save, { div: 0, tier, road }),
        here: false,
      });
    }
  }
  return out;
}

/** First place's prize money at the furthest division reached this season, in the player's class. */
export const purseOf = (save: Save): number =>
  Math.round(PRIZE[0] * L.stage(reached(save), save.tier, save.endless).prize * rebornPay(save.reborn));

/** The most a free race takes, in those prizes. A share of the cash alone had no end: twenty wins in a row were
 *  worth thirty-eight times the money, whatever the career paid (§3.3.215). */
export const STAKE_TOP = 1.5;

/** The stakes a free race offers: of the cash, or of as much of it as makes the biggest one STAKE_TOP prizes. */
export const freeStakes = (save: Save): number[] =>
  stakes(Math.min(save.cash, (STAKE_TOP * purseOf(save)) / STAKES[STAKES.length - 1]));
