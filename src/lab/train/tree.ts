// G16: the training ground as numbers (docs/养成系统方案.md §5.10) -- three trees of twenty nodes of three levels,
// a point a level, in four stages; the stages after the first open with a big node at 12, 30 and 48 points in the
// tree. Pure, and it knows no save: the growth simulator (scripts/grow/train.ts) runs on the same functions.

import type { Add } from '../core/dept';
import { climb } from '../core/climb';

export const TREES = ['ride', 'fight', 'stunt'] as const;
export type TreeId = (typeof TREES)[number];

/** Points there are nodes for: three trees of sixty. */
export const POINTS = 180;
export const LEVELS = 3;
/** Points in the tree that open each stage. */
export const GATES: readonly number[] = [0, 12, 30, 48];

/** What training does that the race itself has no number for: paid when it is over, by what was done in it
 *  (src/lab/train/rules.ts). Dollars at class D's prices, for each one. */
export interface Pays {
  near: number;
  ko: number;
  fall: number;
  /** A rider bowled over, a taunt. */
  stunt: number;
  /** Crash data for each fall, in tenths. */
  crash: number;
}
type Num = Exclude<keyof Add, 'knack' | 'perk2'>;
/** Everything a node may add: the numbers of the race, and the pay after it. */
export type Gain = Partial<Pick<Add, Num>> & Partial<Pays>;
export type GainKey = Num | keyof Pays;

/** What a node is: a small one goes by what it trains, a big one has a name of its own. */
export type Small =
  | 'top'
  | 'accel'
  | 'steer'
  | 'near'
  | 'attack'
  | 'push'
  | 'chain'
  | 'ko'
  | 'bowl'
  | 'fall'
  | 'crash'
  | 'stunt'
  | 'bounce';
export type Big = 'paint' | 'jack' | 'flat' | 'combo' | 'sweep' | 'heavy' | 'pins' | 'cover' | 'strike';
export type Kind = Small | Big;

/** What one level of each adds. */
export const GAIN: Readonly<Record<Kind, Gain>> = {
  // the rider: speed is held by the licence's cap, so a node of it is felt off the line as well
  top: { top: 25, accel: 2 },
  accel: { accel: 4 },
  steer: { steer: 5 },
  near: { near: 2 },
  paint: { near: 4 },
  jack: { accel: 10 },
  flat: { top: 90, accel: 4 },
  // the fighter
  attack: { attack: 5 },
  push: { push: 6 },
  chain: { chain: 30 },
  ko: { ko: 2 },
  combo: { chain: 120 },
  sweep: { push: 24, ko: 2 },
  heavy: { attack: 15, defence: 15 },
  // the stunt rider: nothing here makes the get-up shorter, only what comes after it
  bowl: { bowl: 20 },
  fall: { fall: 3 },
  crash: { crash: 5 },
  stunt: { stunt: 3 },
  bounce: { accel: 2 },
  pins: { bowl: 140 },
  cover: { fall: 4, crash: 5 },
  strike: { stunt: 12 },
};

const BIGS: ReadonlySet<Kind> = new Set<Kind>([
  'paint',
  'jack',
  'flat',
  'combo',
  'sweep',
  'heavy',
  'pins',
  'cover',
  'strike',
]);
export const isBig = (k: Kind): boolean => BIGS.has(k);

/** The nodes of each tree, stage by stage. The save holds levels by their place in here: never reorder. */
export const NODES: Readonly<Record<TreeId, readonly (readonly Kind[])[]>> = {
  ride: [
    ['accel', 'near', 'top', 'steer', 'accel'],
    ['paint', 'top', 'accel', 'near', 'steer', 'top'],
    ['jack', 'top', 'near', 'accel', 'steer', 'near'],
    ['flat', 'accel', 'top'],
  ],
  fight: [
    ['attack', 'push', 'ko', 'chain', 'attack'],
    ['combo', 'attack', 'push', 'ko', 'chain', 'attack'],
    ['sweep', 'attack', 'push', 'ko', 'chain', 'attack'],
    ['heavy', 'attack', 'push'],
  ],
  stunt: [
    ['fall', 'bowl', 'crash', 'stunt', 'fall'],
    ['pins', 'bounce', 'stunt', 'crash', 'fall', 'bowl'],
    ['cover', 'stunt', 'bounce', 'fall', 'crash', 'bowl'],
    ['strike', 'bounce', 'stunt'],
  ],
};
/** Nodes in a tree. */
export const SIZE = NODES.ride.reduce((n, s) => n + s.length, 0);

/** Levels of a tree's nodes, in the order of `NODES`; what is left off the end is 0. */
export type Levels = readonly number[];
export type Trained = Readonly<Record<TreeId, Levels>>;

/** The stage node `i` stands in. */
export function stageOf(i: number): number {
  let left = i;
  for (let s = 0; s < GATES.length; s++) {
    left -= NODES.ride[s].length;
    if (left < 0) return s;
  }
  return GATES.length - 1;
}
export const kindOf = (id: TreeId, i: number): Kind => NODES[id].flat()[i];
export const spentIn = (l: Levels): number => l.reduce((a, n) => a + n, 0);
export const spentAll = (t: Trained): number => TREES.reduce((n, id) => n + spentIn(t[id]), 0);

/** Points still missing in the tree before node `i` opens; 0: it is open. */
export const missing = (l: Levels, i: number): number => Math.max(0, GATES[stageOf(i)] - spentIn(l));

/** Whether node `i` can take one level more, points aside. */
export const canGrow = (l: Levels, i: number): boolean =>
  Number.isInteger(i) && i >= 0 && i < SIZE && (l[i] ?? 0) < LEVELS && !missing(l, i);

/** `l` with `n` levels more in node `i`. */
export const grown = (l: Levels, i: number, n = 1): number[] =>
  Array.from({ length: Math.max(l.length, i + 1) }, (_, k) => (l[k] ?? 0) + (k === i ? n : 0));

const plus = (a: Gain, b: Gain, times: number): Gain => {
  const out = { ...a };
  for (const [k, v] of Object.entries(b) as [GainKey, number][]) out[k] = (out[k] ?? 0) + v * times;
  return out;
};

/** What the levels of one tree add. */
export const treeGain = (id: TreeId, l: Levels): Gain =>
  NODES[id].flat().reduce<Gain>((sum, k, i) => (l[i] ? plus(sum, GAIN[k], l[i]) : sum), {});

/** What the three add together. */
export const gainOf = (t: Trained): Gain => TREES.reduce<Gain>((sum, id) => plus(sum, treeGain(id, t[id]), 1), {});

const PAYS: ReadonlySet<string> = new Set<keyof Pays>(['near', 'ko', 'fall', 'stunt', 'crash']);
/** The part of a gain that goes into the race with everybody else's numbers. */
export const addOf = (g: Gain): Add => Object.fromEntries(Object.entries(g).filter(([k]) => !PAYS.has(k)));

/** What a race did, as far as training pays for it. */
export interface Done {
  near: number;
  ko: number;
  fall: number;
  stunt: number;
}
/** The most of each that is paid for in one race, as in research: from there on, falling is only falling. */
export const MOST: Done = { near: 10, ko: 10, fall: 8, stunt: 10 };

/** What training pays for a race that counts for `share`: class D's dollars, and crash data; `more`: the
 *  departments' permille on crash data. */
export function payFor(g: Gain, d: Done, share: number, more: number): { cash: number; data: number } {
  const cash = (Object.keys(MOST) as (keyof Done)[]).reduce((n, k) => n + (g[k] ?? 0) * Math.min(MOST[k], d[k]), 0);
  return {
    cash: cash * share,
    data: Math.floor(((g.crash ?? 0) * Math.min(MOST.fall, d.fall) * share * (1000 + more)) / 10_000),
  };
}

/** Taking every point back: dollars in class D the first time, twice as much each time after, and a step cheaper
 *  every Monday. */
export const WASH = 5000;
/** Steps the price climbs at most: past that it is only a number nobody pays. */
export const WASH_TOP = 12;
/** The step the price stands at in week `now`, after `n` washes the last of which was in week `wk`. */
export const washStep = (n: number, wk: number, now: number): number =>
  Math.max(0, Math.min(WASH_TOP, n) - Math.max(0, now - wk));
export const washBase = (step: number): number => climb(WASH, 2, step, WASH_TOP);

/** Levels as the save has them, a figure a node: "3312". */
export const pack = (l: Levels): string => l.join('').replace(/0+$/, '');

/** Read back. Not a string of ours, or levels in a stage that could not have been open: an empty tree. */
export function unpack(v: unknown): number[] {
  if (typeof v !== 'string' || v.length > SIZE || !/^[0-3]*$/.test(v)) return [];
  const l = [...v].map(Number);
  let under = 0;
  for (let i = 0; i < l.length; i++) {
    if (l[i] && spentIn(l.slice(0, firstOf(stageOf(i)))) < GATES[stageOf(i)]) return [];
    under += l[i];
  }
  return under ? l : [];
}
/** The first node of stage `s`: the big one, past the first stage. */
export const firstOf = (s: number): number => NODES.ride.slice(0, s).reduce((n, x) => n + x.length, 0);

/** `t` cut to `points`: levels are kept in the order of the trees and nodes until the points run out. */
export function within(t: Trained, points: number): Trained {
  if (spentAll(t) <= points) return t;
  let left = points;
  const cut = (l: Levels) =>
    l.map((n) => {
      const keep = Math.min(n, left);
      left -= keep;
      return keep;
    });
  return { ride: cut(t.ride), fight: cut(t.fight), stunt: cut(t.stunt) };
}
