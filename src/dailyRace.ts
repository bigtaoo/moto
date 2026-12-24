// The daily challenge: one race a day, and the same race for everybody who rides it that day. The UTC day
// picks the seed, the stage and the twist (and picks them so that no two days running are alike); everyone rides the gear the ladder is balanced around at that
// stage (L.careerGear), so the day is the same fight whether the player's own garage is empty or full;
// and the run comes out as one number, so two days' worth of riding can be compared. Nothing in the career
// moves -- no cup points, no promotion, no races count, no dailies, no achievements, no feud -- the rule
// src/free.ts set in 3.3.69. Today's challenges (three goals tracked across the cup's races) are the other
// file, src/daily.ts; this is a race.

import * as L from './sim/ladder';
import type { Mutator } from './sim/fun';
import { dailyScore, type DailyScore } from './dailyDay';
import { dayMult } from './rewards';
import { stageLabel } from './names';
import type { World } from './sim/world';
import type { Save } from './meta';
import { isOpen } from './opens';
import type { DayOut } from './tomorrow';
import type { LabEnd } from './lab/core/run';

/** What the daily challenge keeps on the save: the day it is for, the best score set on it, and the runs. */
export interface DailyRace {
  day: number;
  best: number;
  runs: number;
}

export const newDailyRace = (day: number): DailyRace => ({ day, best: 0, runs: 0 });

/** The challenge opens with the first cup behind the player: before that a new player has one road in front of
 *  them, and it is the cup's (3.3.71, 3.3.72). G09: on a count of its own -- it opened with the free race, and
 *  what brings a player back tomorrow does not wait for that one's new place at race 16. */
export const DAILY_RACE_AT = 6;
export const dailyRaceOpen = (save: Save): boolean => save.races >= DAILY_RACE_AT || isOpen(save, 'free');

/** The state for `day`: a day that has turned starts the challenge afresh. */
export const dailyRaceFor = (d: DailyRace, day: number): DailyRace => (d.day === day ? d : newDailyRace(day));

/** The daily state out of a save's JSON (junk, or yesterday's: a fresh day). */
export function readDailyRace(v: unknown, day: number): DailyRace {
  const o = v as Partial<DailyRace> | undefined;
  if (!o || typeof o !== 'object' || o.day !== day) return newDailyRace(day);
  const n = (x: unknown) => Math.max(0, Math.floor(Number(x) || 0));
  return { day, best: n(o.best), runs: n(o.runs) };
}

/** What the day's first finished run pays, at the stage the player's own career is on. It is paid once a
 *  day however the run went: the reason to come back is the day's race, not the money. */
export const DAILY_PAY = 400;

export interface DailyRaceResult {
  score: DailyScore;
  /** The best on today's race before this run, and whether this run beat it. */
  was: number;
  best: boolean;
  runs: number;
  /** Cash this run paid: the day's first run only. */
  paid: number;
  /** The stage the day is run at, and its twist. */
  name: string;
  mutator: Mutator | null;
  /** Daily points after this run: the sum of every day's best, which is what the board ranks. */
  pts: number;
  /** S19: the day's races and tomorrow's gift (src/tomorrow.ts). */
  day?: DayOut;
  /** G01: what the crash lab made of the race, once it has settled it (src/lab/core/run.ts). */
  lab?: Promise<LabEnd | null>;
}

/**
 * What the public board holds. A Playgama board is one list that keeps the highest number a player ever
 * sent it -- it has no notion of a day -- so sending today's score would rank a Legend Tuesday against
 * somebody's Amateur Friday and call it a ranking. The sum of every day's best is the one number a
 * standing board can carry honestly: it only ever climbs, and it says what it looks like it says, which
 * is who rides the day, and rides it well, most often (3.3.77).
 */
export const dailyPoints = (save: Save): number => save.dpts;

/** Score a finished daily run into the save. */
export function settleDailyRace(save: Save, w: World, falls: number, day: number): DailyRaceResult {
  const d = dailyRaceFor(save.drace, day);
  save.drace = d;
  const score = dailyScore(w, falls);
  const was = d.best;
  const paid = d.runs === 0 ? Math.round(DAILY_PAY * dayMult(L.stage(save.div, save.tier, save.endless).prize)) : 0;
  d.runs++;
  d.best = Math.max(d.best, score.total);
  // only what this run added to today's best, so a second run cannot bank the same day twice
  save.dpts += Math.max(0, score.total - was);
  save.cash += paid;
  return {
    score,
    was,
    best: score.total > was,
    runs: d.runs,
    paid,
    name: stageLabel(w.div, w.divIndex),
    mutator: w.mutator,
    pts: save.dpts,
  };
}
