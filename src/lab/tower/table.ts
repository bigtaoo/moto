// G19: the crash tower's numbers (docs/养成系统方案.md §6.3). The growth simulator reads the same ones
// (scripts/grow/tower.ts), and scripts/grow/towerClear.ts has a bot climb them.

import { CLASSES } from '../../sim/classes';
import { RACE_LEN } from '../../sim/config';
import { TIERS } from '../../sim/ladder';
import type { BoxKind } from '../core/state';

export const FLOORS = 200;
/** Floors to a licence class; the last thirty-two are the Legend's. */
export const PER_CLASS = 28;
/** Every so many floors a boss. */
export const BOSS_EVERY = 10;
/** A floor's length next to a cup race's, and what its prize is of one: a side mode pays six tenths (§3.1). */
export const PART = 0.4;
export const PAY = PART * 0.6;

/** The second star: at most this many falls. */
export const FALLS = 1;

/** What a floor's first clear gives. Every `GEAR_EVERY`th gives gear and an iron crate in the place of the cards. */
export const DATA = 25;
export const CARDS = 2;
export const GEAR_EVERY = 10;
export const GEAR = 1;
/** Every so many stars a crate: the hundreds an iron one, all six hundred a safe. */
export const STAR_STEP = 25;
export const crateAt = (stars: number): BoxKind =>
  stars >= FLOORS * 3 ? 'safe' : stars % 100 === 0 ? 'iron' : 'paper';

/** Past the top: ten floors a week, the first this much over floor 200 and each this much over the last one. */
export const WEEKLY = 10;
const OVER = 0.02;
const UP = 0.02;
/** Floor 200 asks for this many times the Legend's last season: the top is a hundred hours off (§3.3). */
const TOP = 1.4;
/** What the week's ten give when the tenth is cleared, on top of the data and the cards of each. */
export const WEEK_GEAR = 1;

/** The class and the season floor `n` (from 1) is ridden at. */
export function cellOf(n: number): { cls: number; tier: number } {
  const top = CLASSES.length - 1;
  const cls = Math.min(top, Math.floor((n - 1) / PER_CLASS));
  const span = cls === top ? FLOORS - cls * PER_CLASS : PER_CLASS;
  return { cls, tier: Math.min(2, Math.floor(((n - 1 - cls * PER_CLASS) / span) * 3)) };
}

/** The power floor `n` asks for: the class's first cup at its first floor, a step more each up to the next class's.
 *  Past the top (201-210) the week's ten. */
export function askedFor(n: number): number {
  if (n > FLOORS) return Math.round(askedFor(FLOORS) * (1 + OVER + UP * (n - FLOORS - 1)));
  const { cls } = cellOf(n);
  const { foe } = CLASSES[cls];
  const last = cls === CLASSES.length - 1;
  const to = last ? foe[foe.length - 1] * TOP : CLASSES[cls + 1].foe[0];
  const step = (n - 1 - cls * PER_CLASS) / (last ? FLOORS - cls * PER_CLASS - 1 : PER_CLASS);
  return Math.round(foe[0] * (to / foe[0]) ** step);
}

/** What floor `n`'s rivals are worth, to be put against the player's attack and defence: the power asked for, as it is.
 *  Measured (scripts/grow/towerClear.ts): a floor so short is a coin's toss there in every class. */
export const rivalsAt = askedFor;

/** A floor's length, metres. */
export const lengthOf = (tier: number): number => Math.round(RACE_LEN * TIERS[tier].len * PART);
