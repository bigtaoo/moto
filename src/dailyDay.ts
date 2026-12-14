// The day's race itself, built from the day alone, and what a run on it is worth: the half of the daily
// challenge (src/dailyRace.ts) that depends on nothing but the sim. T12 (§3.3.132) lifted it out so the
// collector (server/) can bundle it and replay a run to check its score without the save, names or i18n.

import * as L from './sim/ladder';
import { MUTATORS, type Mutator } from './sim/fun';
import type { World } from './sim/world';
import type { WorldOpts } from './sim/types';

/** The day's number, stirred, so that two days running are neither the same race nor neighbouring stages. */
function spin(day: number, salt: number): number {
  let h = (Math.imul(day, 2654435761) + Math.imul(salt, 40503)) >>> 0;
  h = (Math.imul(h ^ (h >>> 15), 2246822507) + 0x9e3779b9) >>> 0;
  return (h ^ (h >>> 13)) >>> 0;
}

/** Which stage a day is run at, and the twist it is run under. The same for every player on that day. */
/**
 * Which rung of the ladder today is run on. Not the hash: a walk of `STEP` rungs a day, which is coprime
 * with the fifteen of them, so every rung comes up once a fortnight and no two days running share one.
 * A hash looked fairer and wasn't -- one day in fifteen it handed back yesterday's stage, and a player
 * who opens the game to the track they rode yesterday has no reason to believe the day picked anything.
 */
const STEP = 7;
const RUNGS = L.DIVISIONS.length * L.TIERS.length;
export const dailyStage = (day: number): { div: number; tier: number } => {
  const rung = (((day * STEP) % RUNGS) + RUNGS) % RUNGS;
  return { div: rung % L.DIVISIONS.length, tier: Math.floor(rung / L.DIVISIONS.length) };
};

export const dailyMutator = (day: number): Mutator => MUTATORS[spin(day, 3) % MUTATORS.length];

/**
 * The day's race, built from the day alone -- nothing of the save goes into it. The gear is what
 * `careerGear` says the career is riding by the time it reaches that stage, which is the gear the whole
 * ladder's difficulty was set against (3.3.54), so a Legend day is a Legend fight rather than a base
 * scooter being lapped, and an Amateur day is not a victory lap for a maxed-out garage.
 */
export function dailyOpts(day: number): WorldOpts {
  const { div, tier } = dailyStage(day);
  const gear = L.careerGear(div, tier);
  return {
    seed: (spin(day, 4) % 99991) + 1,
    upgrades: gear.up,
    vehicle: gear.vehicle,
    div,
    tier,
    endless: 0,
    grudges: [],
    rookie: -1,
    mutator: dailyMutator(day),
  };
}

/**
 * What the run is worth. A place alone would make the daily a second cup race, and takedowns alone would
 * pay a player who stopped racing to brawl, so the score is both at once with the clock against them:
 * finish high, put people down, and do it quickly.
 */
export const SCORE = {
  /** What a finishing place is worth, 1st first. */
  place: [900, 640, 460, 330, 230, 150, 90, 40],
  ko: 200,
  shove: 120,
  near: 25,
  /** Per link past the first of the race's longest knockdown chain. */
  chain: 150,
  /** Off the bike: the one thing on the card that costs points. */
  fall: 120,
  /** Off the score for every second the race took. */
  sec: 5,
};

export interface DailyScore {
  place: number;
  placePts: number;
  kos: number;
  koPts: number;
  shoves: number;
  shovePts: number;
  near: number;
  nearPts: number;
  /** Links past the first of the longest chain, and what they were worth. */
  chain: number;
  chainPts: number;
  falls: number;
  fallPts: number;
  time: number;
  timePts: number;
  /** Never below zero: a run that went badly scores nothing, it does not score backwards. */
  total: number;
}

/** `falls`: times the player came off this race (main.ts counts them). */
export function dailyScore(w: World, falls: number): DailyScore {
  const chain = Math.max(0, w.flair.best - 1);
  const s = {
    place: w.player.place,
    placePts: SCORE.place[w.player.place - 1] ?? 0,
    kos: w.kos,
    koPts: w.kos * SCORE.ko,
    shoves: w.shoves,
    shovePts: w.shoves * SCORE.shove,
    near: w.flair.near,
    nearPts: w.flair.near * SCORE.near,
    chain,
    chainPts: chain * SCORE.chain,
    falls,
    fallPts: -falls * SCORE.fall,
    time: w.time,
    timePts: -Math.round(w.time) * SCORE.sec,
  };
  const sum = s.placePts + s.koPts + s.shovePts + s.nearPts + s.chainPts + s.fallPts + s.timePts;
  return { ...s, total: Math.max(0, sum) };
}
