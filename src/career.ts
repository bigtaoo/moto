// One career race paid out: prize and bonuses, the cup table moved on (src/cup.ts), the feuds settled
// (src/feud.ts). Pure functions over the save, so it can be tested without the game.

import * as C from './sim/config';
import * as L from './sim/ladder';
import { MUTATOR } from './sim/fun';
import type { Save } from './meta';
import { dent } from './tune';
import { cupOver, cupRaces, endCup, newCup, scoreRace, standings, type CupEnd, type Standing } from './cup';
import { settleFeud, type FeudOutcome } from './feud';
import type { PitOut } from './pit';
import { examDue } from './rebirthRule';

/** What the race prize and the cup bonus are multiplied by in each licence class, D to Legend (G10). */
const CLASS_PAY: readonly number[] = [1, 1.6, 2.5, 4, 6.5, 10, 16];

/**
 * What a career in licence class `k` (`save.reborn`) is paid, as a multiple; past Legend, a save rebuilt more
 * often than there are classes, it stays Legend's. Until G10 a rebuild raised it by a fifth and more (S13).
 */
export const rebornPay = (k: number): number =>
  CLASS_PAY[Math.min(CLASS_PAY.length - 1, Math.max(0, Math.floor(k) || 0))];

/** G10: a cup skipped in one race pays this share of its bonus. */
export const SKIP_PAY = 0.6;

/**
 * S13: the pit's services (src/pit.ts) settle with the race. pit.ts registers this when its chunk loads,
 * which every race start does with the garage's; a service bought before then waits for the next race.
 */
export const hooks: {
  pit?: (save: Save, s: RaceSummary, ctx: { wearWas: number; charged: number }) => PitOut | null;
} = {};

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
  /** §3.3.209: ridden without the lab's rules (src/raceOpts.ts `bare`), so on a class-D road and for its pay. */
  bare?: boolean;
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
  /** What the pit's services paid back or cost this race (S13); null when none was on. Not in `earned`. */
  pit: PitOut | null;
}

/**
 * Pay out a race and move the career on: prize and bonuses, the cup table (and the cup's end: promotion,
 * the title, the next season), the feuds. Changes `save`; storing it is the caller's.
 */
export function settleRace(save: Save, s: RaceSummary): Settlement {
  const { div, tier } = save;
  const st = L.stage(div, tier, save.endless);
  const k = rebornPay(s.bare ? 0 : save.reborn);
  const prize = Math.round((C.PRIZE[s.place - 1] ?? 0) * st.prize * (s.mutator ? MUTATOR.prize : 1) * k);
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
  const gross = prize + koBonus + grudgeBonus + shoveBonus;
  let earned = Math.max(0, gross - s.fines);
  scoreRace(save.cup, s.places);
  const table = standings(save.cup);
  const feud = settleFeud(save.feud, s, st.prize);
  earned += feud.cash;
  const cupRace = save.cup.race;
  const cupOf = cupRaces(save.cup);
  // G10: a single race is an exam, which the licence office marks (src/lab/licence/rules.ts), or a cup skipped,
  // which only first place takes; lost, it costs nothing
  const solo = cupOf === 1;
  const over = cupOver(save.cup) && (!solo || (s.place === 1 && !s.bare && !examDue(save)));
  const end = over ? endCup(save.cup, div, tier, save.endless, save.gate) : null;
  if (solo) save.cup = newCup();
  if (end) {
    end.bonus = Math.round(end.bonus * k * (solo ? SKIP_PAY : 1));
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
  save.played++; // T01: never reset (src/saveStore.ts `ahead`)
  if (save.best === 0 || s.place < save.best) save.best = s.place;
  save.grudges = [...s.grudges];
  save.carry = null;
  delete save.mon.trial; // S16: the test ride was this race
  const wearWas = save.wear;
  // the tune-up rode in this race and the ride took what it took: both are settled here, with the money
  dent(
    save,
    s.koPlayer.reduce((a, b) => a + b, 0),
  );
  save.tune = { top: 0, steer: 0, hp: 0 };
  const pit = hooks.pit?.(save, s, { wearWas, charged: Math.min(s.fines, gross) }) ?? null;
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
    pit,
  };
}
