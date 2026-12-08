// Sanity caps on what goes to the public leaderboards (S01). The scores come from the save, which lives on
// the player's side; an edited one, or a bug that pays a race twice, would put a number on the board no
// one can reach by playing. The caps are loose -- far past what the best real run makes -- so they only
// stop the impossible. A score kept off is reported, never shown to the player.

import type { Save } from './meta';
import * as platform from './platform';
import * as errs from './errorReport';

/** Takedowns in one cup race: the field is a handful of riders, so this is many times anything seen. */
export const KO_RACE_MAX = 80;
/**
 * One daily-challenge run: 1st place 900, then 200 a KO, 120 a shove, 25 a near miss, 150 a chain step
 * (src/dailyRace.ts SCORE). A run with 30 KOs, 40 shoves, 100 near misses and a chain of 10 makes about
 * 16 000; this is more than twice that.
 */
export const DAILY_RUN_MAX = 40_000;

/** Why the takedowns total can't be right, or null. `raceKos`: this race's. */
export function takedownsWrong(save: Save, raceKos: number): string | null {
  if (raceKos > KO_RACE_MAX) return 'race';
  if (save.life.kos > Math.max(1, save.races) * KO_RACE_MAX) return 'life';
  return null;
}

/** Why the daily total can't be right, or null. `run`: this run's score; `day`: today. */
export function dailyWrong(save: Save, run: number, day: number): string | null {
  if (run > DAILY_RUN_MAX) return 'run';
  // the board adds up each day's best, so it grows by at most one run a day since the first day played
  const days = save.firstDay > 0 ? Math.max(1, day - save.firstDay + 1) : Infinity;
  if (save.dpts > days * DAILY_RUN_MAX) return 'total';
  return null;
}

/** Send the score, or keep it off the board and say why. */
export function submitSane(board: 'takedowns' | 'daily_points', score: number, wrong: string | null): void {
  if (wrong) errs.boardCapped(board, score, wrong);
  else platform.submitScore(board, score);
}
