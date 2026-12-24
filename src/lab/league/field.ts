// G20: the nineteen dummies of a group. The week and the group decide who they are, how strong, and when they ride
// for how much; the time decides how much of that has happened. Nothing of it is saved or sent, and a clock put
// back shows the board as it was then.

import { weekEnd } from '../../weekly';
import { DIVISIONS } from '../../sim/ladder';
import { type RivalBuild, through } from '../../sim/build';
import { felt } from '../core/build';
import { dice } from '../rally/route';
import { askedFor, FIELD, KEEP, PAR, RIVALS, SLOPE } from './table';

/** The labs they are sent by; their names are words (`lab0`..). */
export const LABS = 8;
const WEEK_MS = 7 * 86_400_000;

export interface Dummy {
  lab: number;
  no: number;
  /** Its power next to the group's, 1 being level with it. */
  power: number;
  /** What it is good at: 0 hitting, 1 standing it, 2 speed. */
  kind: 0 | 1 | 2;
  /** Its races of the week in order: when, ms into the week, and for how many points. */
  runs: { at: number; pts: number }[];
}

/** The weakest and the strongest of a group, next to its power. */
const SPREAD = [0.82, 1.2] as const;
/** Dummy by dummy, the weakest first. */
export function fieldOf(w: number, g: number): Dummy[] {
  const roll = dice(w, g);
  const seen = new Set<string>();
  const out: Dummy[] = [];
  for (let i = 0; i < FIELD - 1; i++) {
    let lab = 0;
    let no = 0;
    do {
      lab = Math.floor(roll() * LABS);
      no = 1 + Math.floor(roll() * 9);
    } while (seen.has(`${lab}.${no}`));
    seen.add(`${lab}.${no}`);
    const power = SPREAD[0] + ((SPREAD[1] - SPREAD[0]) * (i + roll())) / (FIELD - 1);
    const kind = Math.floor(roll() * 3) as Dummy['kind'];
    const n = 6 + Math.floor(roll() * 9);
    const mean = PAR[g] * Math.max(0.2, 1 + SLOPE * (power - 1));
    const runs = Array.from({ length: n }, (_, k) => ({
      at: Math.floor(((k + roll()) / n) * WEEK_MS),
      pts: Math.round(mean * (0.4 + 1.2 * roll())),
    }));
    out.push({ lab, no, power, kind, runs });
  }
  return out;
}

/** The sum of the best ten. */
export const bestSum = (pts: readonly number[]): number =>
  [...pts]
    .sort((a, b) => b - a)
    .slice(0, KEEP)
    .reduce((n, p) => n + p, 0);

/** What a dummy of week `w` has at `now`: nothing before its week, all of it after. */
export function ptsAt(d: Dummy, w: number, now: number): number {
  const into = now - (weekEnd(w) - WEEK_MS);
  return bestSum(d.runs.filter((r) => r.at <= into).map((r) => r.pts));
}

/** What a dummy brings to a race: its power split by what it is good at. */
export function buildOf(d: Dummy, g: number): RivalBuild {
  const foe = askedFor(g);
  const [hit, stand, top] = [
    [1.1, 0.91, 0],
    [0.91, 1.1, 0],
    [0.96, 0.96, 600],
  ][d.kind];
  return { dealt: felt(foe * d.power * hit, foe), taken: through(felt(foe * d.power * stand, foe)), top };
}

/** One of the player's races: where, and against which seven (numbers in `fieldOf`). */
export interface Meet {
  div: number;
  seed: number;
  foes: number[];
}

/** The `n`th race of the week, from 0: one dummy out of each seventh of the group, weak to strong. It stays the
 *  same until it has been finished. */
export function meetOf(w: number, g: number, n: number): Meet {
  const roll = dice(w * 16 + g, 1000 + n);
  const all = FIELD - 1;
  const edge = (i: number) => Math.floor((i * all) / RIVALS);
  const foes = Array.from({ length: RIVALS }, (_, i) => edge(i) + Math.floor(roll() * (edge(i + 1) - edge(i))));
  // who starts where: the road's own names have a temper each, so it is not always the same one that is strong
  for (let i = RIVALS - 1; i > 0; i--) {
    const j = Math.floor(roll() * (i + 1));
    [foes[i], foes[j]] = [foes[j], foes[i]];
  }
  return { div: (w + n) % DIVISIONS.length, seed: 1 + Math.floor(roll() * 99991), foes };
}
