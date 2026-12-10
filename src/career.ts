// One career race paid out: prize and bonuses, the cup table moved on (src/cup.ts), the feuds settled
// (src/feud.ts). Pure functions over the save, so it can be tested without the game.

import * as C from './sim/config';
import * as L from './sim/ladder';
import { MUTATOR } from './sim/fun';
import type { Save } from './meta';
import { dent } from './tune';
import { cupOver, cupRaces, endCup, newCup, scoreRace, standings, type CupEnd, type Standing } from './cup';
import { settleFeud, type FeudOutcome } from './feud';

/** What the race left behind, per rider id where it is a list (0 the player). Thugs are not in the lists. */
export interface RaceSummary {
  place: number;
  kos: number;
  grudgeKos: number;
  shoves: number;
  /** Flair cash (src/sim/flair.ts): near misses and KO chains. */
  nearPay: number;
  chainPay: number;
  /** Bowling, taunts and the boss' bounty (src/sim/stunts.ts). */
  stuntPay?: number;
  /** The weekly mutator was on: the prize is MUTATOR.prize times. */
  mutator?: boolean;
  fines: number;
  places: number[];
  koPlayer: number[];
  koByPlayer: number[];
  /** Rivals holding a grudge after the race. */
  grudges: number[];
}

export interface Settlement {
  prize: number;
  koBonus: number;
  grudgeBonus: number;
  shoveBonus: number;
  nearPay: number;
  chainPay: number;
  stuntPay: number;
  /** What the showing off paid into the wardrobe's own purse: near misses, chains, stunts (3.3.79). */
  show: number;
  fines: number;
  feud: FeudOutcome;
  /** The race of the cup this was (1-based), the races the cup ran to, and the cup's division and tier. */
  cupRace: number;
  cupOf: number;
  div: number;
  tier: number;
  table: Standing[];
  end: CupEnd | null;
  earned: number;
}

/**
 * Pay out a race and move the career on: prize and bonuses, the cup table (and the cup's end: promotion,
 * the title, the next season), the feuds. Changes `save`; storing it is the caller's.
 */
export function settleRace(save: Save, s: RaceSummary): Settlement {
  const { div, tier } = save;
  const st = L.stage(div, tier, save.endless);
  const prize = Math.round((C.PRIZE[s.place - 1] ?? 0) * st.prize * (s.mutator ? MUTATOR.prize : 1));
  const stuntPay = s.stuntPay ?? 0;
  const koBonus = s.kos * C.KO_BONUS;
  const grudgeBonus = s.grudgeKos * C.GRUDGE_BONUS;
  const shoveBonus = s.shoves * C.SHOVE_BONUS;
  /**
   * 3.3.79: the showing off is paid into a purse of its own. Near misses, KO chains, riders bowled over,
   * taunts and the boss' bounty are the only money paints and hats take, and they are no longer part of
   * the race's own pay -- so the purse the tune-up is bleeding is about a tenth lighter than it was, and
   * the one thing on sale that a player can show anyone is bought by playing to the crowd.
   */
  const show = s.nearPay + s.chainPay + stuntPay;
  let earned = Math.max(0, prize + koBonus + grudgeBonus + shoveBonus - s.fines);
  scoreRace(save.cup, s.places);
  const table = standings(save.cup);
  const feud = settleFeud(save.feud, s, st.prize);
  earned += feud.cash;
  const cupRace = save.cup.race;
  const cupOf = cupRaces(save.cup);
  const end = cupOver(save.cup) ? endCup(save.cup, div, tier, save.endless, save.gate) : null;
  if (end) {
    earned += end.bonus;
    save.gate = end.gateNext;
    if (end.promoted) save.div++;
    if (end.champion) save.titles++;
    // the last season won: each title from here raises the stakes (L.ENDLESS)
    if (end.champion && !end.nextTier) save.endless++;
    if (end.nextTier) {
      save.tier++;
      save.div = 0;
      save.reach = 0;
    }
    save.reach = Math.max(save.reach, save.div);
    save.cup = newCup();
  }
  save.cash += earned;
  save.show += show;
  save.races++;
  if (save.best === 0 || s.place < save.best) save.best = s.place;
  save.grudges = [...s.grudges];
  save.carry = null;
  // the tune-up rode in this race and the ride took what it took: both are settled here, with the money
  dent(
    save,
    s.koPlayer.reduce((a, b) => a + b, 0),
  );
  save.tune = { top: 0, steer: 0, hp: 0 };
  return {
    prize,
    koBonus,
    grudgeBonus,
    shoveBonus,
    nearPay: s.nearPay,
    chainPay: s.chainPay,
    stuntPay,
    show,
    fines: s.fines,
    feud,
    cupRace,
    cupOf,
    div,
    tier,
    table,
    end,
    earned,
  };
}
