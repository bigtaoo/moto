// G12: the rally's numbers (docs/养成系统方案.md §6.2). The growth simulator reads the same ones
// (scripts/grow/rally.ts), and scripts/grow/rallyClear.ts has a bot ride them.

import { CLASSES } from '../../sim/classes';
import { RACE_LEN } from '../../sim/config';
import { TIERS } from '../../sim/ladder';

/** Stages in a run, each this much of a cup race. */
export const STAGES = 8;
export const PART = 0.6;
export const LEVELS = 30;
/** Levels to a licence class; the last six are the Legend's. */
export const PER_CLASS = 4;
/** Repair slips a run starts with. A stage finished below `OK` takes one, and the run is over without any. */
export const SLIPS = 2;
export const OK = 3;
/** The first level of a class next to the class's own cup: the mods picked on the way pay for it. */
export const HARDER = 1.1;
/** Gear after these stages, one piece each. */
export const GEAR_AT: readonly number[] = [4, 8];
/** What a stage's prize is of a cup race's: its length, and a side mode pays six tenths (§3.1). */
export const PAY = PART * 0.6;
/** A fall's share of the ride, as in the career (src/tune.ts WEAR_PER_KO); `BITE` levels off at a wreck. */
export const DENT = 0.06;
export const BITE = 2;
/** Stages left half way (the page closed, or home from the pause) that cost nothing. */
export const FREE_LEAVES = 1;
/** A stage ridden under a curse pays this many times. */
export const CURSED = 2;
/** What a stake pays when the level is cleared, to who is no stronger than it asks for; see `backFor`. */
export const BACK = 1.8;
/** From this many times the power a level asks for, the stake comes back as it was. */
export const OUTGROWN = 1.3;
/** The most a stake can be: a quarter of far more cash than a career earns. */
export const STAKE_TOP = 100_000_000;
/** A level's score next to the one below it. */
export const PER_LEVEL = 0.1;
/** Runs of a week kept. */
export const KEEP = 5;

/** The class and the season level `lv` (from 1) is ridden at. */
export function cellOf(lv: number): { cls: number; tier: number } {
  const cls = Math.min(CLASSES.length - 1, Math.floor((lv - 1) / PER_CLASS));
  const span = cls === CLASSES.length - 1 ? LEVELS - cls * PER_CLASS : PER_CLASS;
  return { cls, tier: Math.min(2, Math.floor(((lv - 1 - cls * PER_CLASS) / span) * 3)) };
}

/** The power level `lv` asks for: a tenth over its class, and a step more each level up to the next class's. */
export function askedFor(lv: number): number {
  const { cls } = cellOf(lv);
  const { foe } = CLASSES[cls];
  const last = cls === CLASSES.length - 1;
  const to = last ? foe[foe.length - 1] : CLASSES[cls + 1].foe[0];
  const step = (lv - 1 - cls * PER_CLASS) / (last ? LEVELS - cls * PER_CLASS - 1 : PER_CLASS);
  return Math.round(foe[0] * (to / foe[0]) ** step * HARDER);
}

/**
 * How many times over a stake on level `lv` is paid at the power `mine` (§3.3.205). A level held back until it is
 * easy would be sure money at `BACK`: the bot clears one at 1.3 times its power nine times in ten, and with the ad's
 * slip nearly always. In tenths, so that what little is bought during a run seldom moves it.
 */
export function backFor(mine: number, lv: number): number {
  const over = Math.max(0, Math.min(1, (mine / askedFor(lv) - 1) / (OUTGROWN - 1)));
  return Math.round((BACK - (BACK - 1) * over) * 10) / 10;
}

/** The rivals next to the power asked for, permille, by class and season. A season's races are not equally hard at
 *  equal numbers (its field is quicker), and a run has to come out at about even: measured, see rallyClear.ts. */
const TOUGH: readonly (readonly number[])[] = [
  [1110, 1035, 1040],
  [1265, 1115, 1040],
  [1135, 995, 955],
  [1145, 1025, 975],
  [1110, 985, 945],
  [1080, 980, 890],
  [1045, 970, 900],
];

/** What level `lv`'s rivals are worth, to be put against the player's attack and defence. */
export function rivalsAt(lv: number): number {
  const { cls, tier } = cellOf(lv);
  return (askedFor(lv) * TOUGH[cls][tier]) / 1000;
}

/** A stage's length, metres. */
export const lengthOf = (tier: number): number => Math.round(RACE_LEN * TIERS[tier].len * PART);
