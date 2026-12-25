// G11: the gear store (docs/养成系统方案.md §5.6). Six places to wear something; three alike of a place and a quality are
// one of the next, always; the places have levels for cash, and keep them whatever is worn there. The numbers
// are ./table.ts, a piece ./piece.ts, the save's part ./store.ts, the way in ./grant.ts. Pure but for the four
// things the page's buttons do, which the caller stores.
//
// Nothing here sells a piece: materials and cash do not change into each other (docs/不做清单.md), and what does
// not fit waits instead.

import { event } from '../../funnel';
import { wordsOf } from '../../i18n/lab';
import type { GearKey } from '../../i18n/lab/gear/en.gear';
import type { Save } from '../../meta';
import type { Add, Rules, Step } from '../core/dept';
import { ahead, type Bulk } from '../core/bulk';
import { climb } from '../core/climb';
import { classOf, price } from '../core/price';
import { hasPart } from '../core/state';
import { spend } from '../core/wallet';
import { grantPieces } from './grant';
import { fused, levelPrice, mainOf, pack, type Piece, type Rng, rollLine, unpack, WASHES } from './piece';
import { less, outfitAdd, score, setCounts } from './stats';
import { collect, type Store, storeOf, wornOf } from './store';
import { BEST, LEVELS, MERGE, REROLL, REROLL_GROWS, SLOTS } from './table';

const w = wordsOf<GearKey>('gear');

/** Where a piece is: worn (`w2`, by its slot) or in the backpack or waiting for it (`b7`, by its number in that list). */
export type At = `${'w' | 'b'}${number}`;
export const numberAt = (at: At): number => Number(at.slice(1));
export const pieceAt = (s: Store, at: At): Piece | null =>
  unpack((at[0] === 'w' ? s.worn : s.bag)[numberAt(at)] ?? null);

const put = (s: Store, at: At, p: Piece): void => {
  (at[0] === 'w' ? s.worn : s.bag)[numberAt(at)] = pack(p);
};

/** `list` with `v` at `i`. */
const swapped = <T>(list: readonly T[], i: number, v: T): T[] => list.map((x, k) => (k === i ? v : x));

// ---- wearing

/** Put backpack piece `i` on; what was there takes its place in the backpack. */
export function wear(save: Save, i: number): boolean {
  const s = storeOf(save);
  const p = unpack(s.bag[i]);
  if (!p) return false;
  const was = s.worn[p.slot];
  s.worn[p.slot] = s.bag[i];
  if (was === null) s.bag.splice(i, 1);
  else s.bag[i] = was;
  return true;
}

/** The backpack piece `slot` should have instead of its own, -1 for none: of a higher quality, and better with what
 *  the sets then come to. */
export function betterFor(s: Store, slot: number): number {
  const worn = wornOf(s);
  const has = (p: Piece | null): number => score(outfitAdd(swapped(worn, slot, p), s.lv));
  let [best, most] = [-1, has(worn[slot])];
  for (const [i, n] of s.bag.entries()) {
    const p = unpack(n) as Piece;
    if (p.slot !== slot || p.q <= (worn[slot]?.q ?? -1)) continue;
    const now = has(p);
    if (now > most) [best, most] = [i, now];
  }
  return best;
}

/** Slots with something better in the backpack. */
export const betters = (s: Store): number[] => SLOTS.map((_, i) => i).filter((i) => betterFor(s, i) >= 0);

/** Put on everything better; how many slots changed. */
export function wearBest(save: Save): number {
  const changed = new Set<number>();
  // each step wears a higher quality than before, so this ends; the bound is for a reader's peace
  for (let n = 0; n < SLOTS.length * (BEST + 1); n++) {
    const s = storeOf(save);
    const slot = betters(s)[0];
    if (slot === undefined) break;
    wear(save, betterFor(s, slot));
    changed.add(slot);
  }
  return changed.size;
}

// ---- merging

/** How many merges are there to be had, those with what the first ones make among them. */
export function merges(s: Store): number {
  let n = 0;
  for (let slot = 0; slot < SLOTS.length; slot++) {
    const have = Array<number>(BEST + 1).fill(0);
    for (const x of [s.worn[slot], ...s.bag]) {
      const p = unpack(x);
      if (p?.slot === slot) have[p.q]++;
    }
    for (let q = 0; q < BEST; q++) {
      const k = Math.floor(have[q] / MERGE);
      have[q + 1] += k;
      n += k;
    }
  }
  return n;
}

/** One of the first three `mergeAll` would take, to draw; null when there are none. */
export function firstMerge(s: Store): Piece | null {
  for (let q = 0; q < BEST; q++)
    for (let slot = 0; slot < SLOTS.length; slot++) {
      const own = unpack(s.worn[slot]);
      const like = alike(s, { slot, q });
      if (like.length + (own?.q === q ? 1 : 0) >= MERGE) return own?.q === q ? own : unpack(s.bag[like[0]]);
    }
  return null;
}

/** Backpack pieces like `p`, best first: the most work in its lines, then the set most worn, then the oldest. */
function alike(s: Store, p: { slot: number; q: number }): number[] {
  const sets = setCounts(wornOf(s));
  return s.bag
    .map((n, i) => ({ i, p: unpack(n) as Piece }))
    .filter((x) => x.p.slot === p.slot && x.p.q === p.q)
    .sort((a, b) => b.p.washes - a.p.washes || sets[b.p.set] - sets[a.p.set] || a.i - b.i)
    .map((x) => x.i);
}

/** The two backpack pieces that go into `at`, or null. The least of them go; what is worn never does. */
export function partners(s: Store, at: At): [number, number] | null {
  const p = pieceAt(s, at);
  if (!p || p.q >= BEST) return null;
  const others = alike(s, p).filter((i) => at !== `b${i}`);
  return others.length < MERGE - 1 ? null : [others[others.length - 1], others[others.length - 2]];
}

/** Merge `at` with two like it: it keeps its place, its set and its lines. Null: there are not three. */
function fuse(s: Store, at: At, rng: Rng): { at: At; to: Piece } | null {
  const others = partners(s, at);
  if (!others) return null;
  const to = fused(pieceAt(s, at) as Piece, rng);
  put(s, at, to);
  s.bag = s.bag.filter((_, i) => !others.includes(i));
  const gone = at[0] === 'b' ? others.filter((i) => i < numberAt(at)).length : 0;
  return { at: at[0] === 'w' ? at : `b${numberAt(at) - gone}`, to };
}

/** What a tap on merge came to. */
export interface Merged {
  n: number;
  /** The best piece it made, and where that is now. */
  best: Piece;
  at: At;
}

/** `at` and two like it. The caller stores the save. */
export function mergeOne(save: Save, at: At, rng: Rng = Math.random): Merged | null {
  const s = storeOf(save);
  const got = fuse(s, at, rng);
  if (!got) return null;
  event('gear_merge', { n: 1, best: got.to.q, all: 0 });
  return { n: 1, best: got.to, at: got.at };
}

/** Everything there is to merge, and what that makes, and so on. A slot's own piece goes first, so what is worn gets
 *  better where it is. The caller stores the save. */
export function mergeAll(save: Save, rng: Rng = Math.random): Merged | null {
  const s = storeOf(save);
  let n = 0;
  let best: Piece | null = null;
  const step = (slot: number, q: number): boolean => {
    const first: At = unpack(s.worn[slot])?.q === q ? `w${slot}` : `b${alike(s, { slot, q })[0] ?? -1}`;
    const got = fuse(s, first, rng);
    if (!got) return false;
    n++;
    if (!best || got.to.q > best.q) best = got.to;
    return true;
  };
  for (let q = 0; q < BEST; q++) for (let slot = 0; slot < SLOTS.length; slot++) while (step(slot, q));
  if (!best) return null;
  const made = best as Piece;
  event('gear_merge', { n, best: made.q, all: 1 });
  const code = pack(made);
  const worn = s.worn.indexOf(code);
  return { n, best: made, at: worn >= 0 ? `w${worn}` : `b${s.bag.indexOf(code)}` };
}

// ---- levels

/** How far the player's class lets a slot go. */
export const topLevel = (save: Save): number => LEVELS[classOf(save)];

/** Levels one step of the results card's ways up is, and the page's second button: one alone would not move the power. */
export const AT_ONCE = 10;

/** What the next `n` levels of `slot` cost together, fewer where the class stops it. */
export function levelsAhead(save: Save, slot: number, n: number): { n: number; cash: number } {
  const lv = storeOf(save).lv[slot];
  const up = Math.max(0, Math.min(n, topLevel(save) - lv));
  let cash = 0;
  for (let k = 1; k <= up; k++) cash += levelPrice(lv + k);
  return { n: up, cash };
}

/** The next levels of `slot` there is cash for (P12); none for an empty one. */
export function levelsFor(save: Save, slot: number): Bulk {
  const { lv, worn } = storeOf(save);
  const most = worn[slot] === null ? 0 : topLevel(save) - lv[slot];
  return ahead(save, most, (k) => ({ cash: levelPrice(lv[slot] + k) }));
}

/** Buy `slot` its next `n` levels: all of them, or none and false. An empty slot takes none. */
export function enhance(save: Save, slot: number, n = 1): boolean {
  const s = storeOf(save);
  const ahead = levelsAhead(save, slot, n);
  if (s.worn[slot] === null || !ahead.n || !spend(save, { cash: ahead.cash }, 'gear.level')) return false;
  s.lv[slot] += ahead.n;
  event('gear_up', { slot: SLOTS[slot], to: s.lv[slot], n: ahead.n, cash: ahead.cash });
  return true;
}

// ---- lines

/** What rolling a line of `p` again costs. */
export const rollPrice = (save: Save, p: Piece): number => price(save, climb(REROLL, REROLL_GROWS, p.washes));

/** Roll line `i` of the piece at `at` again: something else, and none it has already. False: no such line, or no cash. */
export function reroll(save: Save, at: At, i: number, rng: Rng = Math.random): boolean {
  const s = storeOf(save);
  const p = pieceAt(s, at);
  if (!p || p.lines[i] === undefined) return false;
  const cash = rollPrice(save, p);
  if (!spend(save, { cash }, 'gear.line')) return false;
  const lines = swapped(p.lines, i, rollLine(p.lines, rng));
  put(s, at, { ...p, lines, washes: Math.min(WASHES, p.washes + 1) });
  event('gear_line', { slot: SLOTS[p.slot], q: p.q, n: p.washes + 1, cash });
  return true;
}

// ---- the lab's side

/** What there is to do here that costs nothing: the lobby's dot, and the page's. */
export const todo = (s: Store): number => merges(s) + betters(s).length;

/** What the gear adds to the race now. */
export const gearAdd = (save: Save): Add => {
  const s = storeOf(save);
  return outfitAdd(wornOf(s), s.lv);
};

function steps(save: Save): Step[] {
  const s = storeOf(save);
  const worn = wornOf(s);
  return SLOTS.flatMap((id, i): Step[] => {
    const p = worn[i];
    const ahead = levelsAhead(save, i, AT_ONCE);
    const to = s.lv[i] + ahead.n;
    if (!p || !ahead.n) return [];
    return [
      {
        key: `${id}.${to}`,
        name: () => w('step', { name: w(id), n: to }),
        cost: { cash: ahead.cash },
        add: less(mainOf(i, p.q, to), mainOf(i, p.q, s.lv[i])),
        open: true,
      },
    ];
  }).sort((a, b) => (a.cost.cash ?? 0) - (b.cost.cash ?? 0));
}

const has = (save: Save): boolean => hasPart(save, 'gear');

export const rules: Rules = {
  // three common gloves of three sets: the first thing to do here is a merge
  first(s) {
    const save = s as Save;
    const gloves = SLOTS.indexOf('gloves');
    storeOf(save);
    grantPieces(
      save,
      [0, 1, 2].map((set) => ({ slot: gloves, set, q: 0, lines: [], washes: 0 })),
      'gear.start',
    );
  },
  settle(s) {
    collect(s as Save);
  },
  add: (s) => (has(s as Save) ? gearAdd(s as Save) : {}),
  next: (s) => (has(s as Save) ? steps(s as Save) : []),
  dot: (s) => (has(s as Save) ? todo(storeOf(s as Save)) : 0),
};
