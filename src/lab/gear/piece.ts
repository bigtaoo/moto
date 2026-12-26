// G11: a piece of gear. The save holds each as one whole number (docs/养成系统方案.md §8.1): the slot, the set, the
// quality, up to three lines and how often one of them was rolled again. What each of them is worth is ./table.ts.

import type { Add } from '../core/dept';
import { BEST, DROPS, ENHANCE, LEVELS, LINE_TIMES, LINES, LINES_AT, MAIN, MOTOR, PER_LEVEL } from './table';
import { QUALITIES, SETS, SIDE, SLOTS, TOP_LEVEL, TYRES } from './table';
import { priceAt } from '../core/price';

export interface Piece {
  /** By number, as in SLOTS, SETS and LINES. */
  slot: number;
  set: number;
  q: number;
  lines: number[];
  /** Lines rolled again on it, 63 at most: the price of the next one. */
  washes: number;
}

/** A random number in [0, 1). */
export type Rng = () => number;

// The number's own bases, fixed for good: a table that grows must not change what an old save's pieces are.
const LINE = 17;
const WASH = 64;
export const WASHES = WASH - 1;
const MOST = SLOTS.length * SETS.length * QUALITIES * LINE ** 3 * WASH;

export function pack(p: Piece): number {
  const [a = -1, b = -1, c = -1] = p.lines;
  let n = (p.slot * SETS.length + p.set) * QUALITIES + p.q;
  for (const l of [a, b, c]) n = n * LINE + l + 1;
  return n * WASH + Math.min(WASHES, p.washes);
}

/** Null: no piece is written like this. Lines past what its quality has, and twins, are dropped. */
export function unpack(n: unknown): Piece | null {
  if (typeof n !== 'number' || !Number.isInteger(n) || n < 0 || n >= MOST) return null;
  let r = Math.floor(n / WASH);
  const l = [0, 0, 0];
  for (let i = 2; i >= 0; i--) {
    l[i] = r % LINE;
    r = Math.floor(r / LINE);
  }
  const q = r % QUALITIES;
  r = Math.floor(r / QUALITIES);
  return {
    slot: Math.floor(r / SETS.length),
    set: r % SETS.length,
    q,
    lines: [...new Set(l.filter((x) => x > 0).map((x) => x - 1))].slice(0, LINES_AT[q]),
    washes: n % WASH,
  };
}

const pick = (rng: Rng, n: number): number => Math.min(n - 1, Math.floor(rng() * n));

/** A line that is not among `not`. */
export function rollLine(not: readonly number[], rng: Rng): number {
  const open = LINES.map((_, i) => i).filter((i) => !not.includes(i));
  return open[pick(rng, open.length)];
}

/** `lines` made up to as many as quality `q` has. */
function filled(lines: readonly number[], q: number, rng: Rng): number[] {
  const out = [...lines];
  while (out.length < LINES_AT[q]) out.push(rollLine(out, rng));
  return out;
}

const dropsAt = (cls: number): number => DROPS[Math.min(DROPS.length - 1, Math.max(0, Math.floor(cls) || 0))];

/** How likely `roll` is to give each quality in class `cls`, the ones it never gives left out (P12). */
export function chances(cls: number): { q: number; p: number }[] {
  const at = dropsAt(cls);
  const low = Math.floor(at);
  const up = at - low;
  // `at` and a number under 1, rounded down: this quality or the next one
  if (low >= BEST) return [{ q: BEST, p: 1 }];
  return [
    { q: low, p: 1 - up },
    { q: low + 1, p: up },
  ].filter((x) => x.p > 0);
}

/** A piece as content of licence class `cls` (0 to 6) drops it: any slot, any set. `sure`: of this quality at least,
 *  and for this slot. */
export function roll(cls: number, rng: Rng = Math.random, sure?: { q: number; slot?: number }): Piece {
  const at = dropsAt(cls);
  const q = Math.min(BEST, Math.max(sure?.q ?? 0, Math.floor(at + rng())));
  const slot = sure?.slot ?? pick(rng, SLOTS.length);
  return { slot, set: pick(rng, SETS.length), q, lines: filled([], q, rng), washes: 0 };
}

/** Three alike become the next quality: the set and the lines are the first one's. It never fails. */
export const fused = (first: Piece, rng: Rng = Math.random): Piece => ({
  ...first,
  q: first.q + 1,
  lines: filled(first.lines, first.q + 1, rng),
  washes: 0,
});

/** What it is worth in common pieces. */
export const worth = (p: Piece): number => 3 ** p.q;

// ---- what a piece adds

/** To a tenth of a permille: a level of a common piece is that much, and has to be seen to do something. */
const tenth = (n: number): number => Math.round(n * 10) / 10;

/** The main number of quality `q` in `slot`, the slot at level `lv`. */
export function mainOf(slot: number, q: number, lv: number): Add {
  const main = tenth((MAIN[q] * (1000 + PER_LEVEL * lv)) / 1000);
  const side = tenth((SIDE * lv) / TOP_LEVEL);
  switch (SLOTS[slot]) {
    case 'helmet':
    case 'pads':
      return { defence: main };
    case 'gloves':
    case 'bumper':
      return { attack: main };
    case 'motor':
      return { top: MOTOR[q], ...(side ? { attack: side } : {}) };
    default:
      return { ...TYRES[q], ...(side ? { defence: side } : {}) };
  }
}

/** Line `line` on a piece of quality `q`. */
export const lineOf = (line: number, q: number): Add =>
  Object.fromEntries(
    Object.entries(LINES[line].add as Add).map(([k, n]) => [
      k,
      Math.round((n as number) * LINE_TIMES[q] * 1000) / 1000,
    ]),
  );

// ---- a slot's levels

/** The class level `n` belongs to, which sets its price and who may buy it. */
export const levelClass = (n: number): number => LEVELS.findIndex((top) => n <= top);

/**
 * What level `n` costs. Within a class it climbs from a tenth of its share to one and nine tenths, so a new
 * licence always brings levels within reach, and the class's total stays what it was (§3.3.212, §3.3.220). A dollar at
 * least: the first of class D came to nothing at a base of $26, and could be had with an empty purse (§3.3.247).
 */
export function levelPrice(n: number): number {
  const cls = levelClass(n);
  const from = cls ? LEVELS[cls - 1] : 0;
  const share = 0.1 + (1.8 * (n - from)) / (LEVELS[cls] - from);
  return Math.max(1, priceAt(((ENHANCE * n * (1 + n / 1000)) / 16) * share, cls));
}
