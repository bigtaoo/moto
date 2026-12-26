// The gear store: six slots, seven qualities, three make one of the next (docs/养成系统方案.md §5.6), by the game's
// own numbers and rules (src/lab/gear). What falls is still the plan's guess: G12 builds the rally it falls in.

import * as P from '../../src/lab/gear/piece';
import { rollLine, WASHES } from '../../src/lab/gear/piece';
import { setAdd } from '../../src/lab/gear/stats';
import * as T from '../../src/lab/gear/table';
import { DEPT_AT } from '../../src/opens';
import type { Add } from '../../src/lab/core/dept';
import { type Buy, type Dept, news, own, PRICE, type State } from './model';

export const QUALITY = ['普通', '精良', '稀有', '史诗', '传说', '神话', '原型机'];
const SLOTS = T.SLOTS;
/** Main stat of the four uncapped slots, by quality. */
export const MAIN = T.MAIN.map((n) => n / 1000);
export const MOTOR = T.MOTOR.map((n) => n / 1000);
/** What falls, by the class of the content: 1.5 is a quality 1 or a 2, half and half. S is a knob of M5. */
export const DROPS = T.DROPS;
/** Of the pieces that fall, the share that ends up in a merge the player wants. */
export const USEFUL = 0.6;
/** Enhancement of a slot: how far each class lets it go, what level n costs, what a level adds. */
export const CAP = T.LEVELS;
/** A function of whole numbers, answered once for each: a life asks these a million times. */
function once<A extends number[], T>(f: (...a: A) => T): (...a: A) => T {
  const kept = new Map<number, T>();
  return (...a) => {
    const key = a.reduce((n, x) => 1000 * n + x, 0);
    let v = kept.get(key);
    if (v === undefined) kept.set(key, (v = f(...a)));
    return v;
  };
}
export const levelPrice = once(P.levelPrice);
const lineOf = once(P.lineOf);
const mainOf = once(P.mainOf);
export const PER_LEVEL = T.PER_LEVEL / 1000;
/** Rewriting a line of a piece, in class D; each time on the same piece costs this much more (a knob of M4). */
export const REROLL = { cash: T.REROLL, grow: T.REROLL_GROWS };

interface Mine {
  /** Pieces in the bag and on the dummy: [slot][quality]. */
  bag: number[][];
  level: number[];
  washes: number[];
  /** The lines of the piece worn, by slot: numbers into the game's own sixteen. */
  lines: number[][];
  /** Pieces that ever landed, and what they were worth in common ones. */
  fell: number;
  worth: number;
}
export const gear = (s: State): Mine => own<Mine>(s, 'gear');
/** What a line is worth to the power, in thousandths of the root: half its attack and half its defence. */
const worthOf = (line: number, q: number): number => {
  const a = lineOf(line, q);
  return ((a.attack ?? 0) + (a.defence ?? 0)) / 2;
};
/** The line of the piece in slot `i` the player would roll again: the least useful one, and what a new one is worth
 *  over it on the average. None above nought: rolling it again is not for the power. */
function weakest(m: Mine, i: number, q: number): { at: number; gain: number } {
  const now = m.lines[i];
  const at = now.reduce((best, l, k) => (worthOf(l, q) < worthOf(now[best], q) ? k : best), 0);
  const open = T.LINES.map((_, l) => l).filter((l) => !now.includes(l));
  return { at, gain: open.reduce((n, l) => n + worthOf(l, q), 0) / open.length - worthOf(now[at], q) };
}
const worn = (m: Mine, i: number): number => {
  for (let q = QUALITY.length - 1; q >= 0; q--) if (m.bag[i][q]) return q;
  return -1;
};
/** The slot with the least on it, the first of several. */
const barest = (m: Mine): number => {
  const has = SLOTS.map((_, i) => worn(m, i));
  return has.indexOf(Math.min(...has));
};
/** The quality all six slots have at least. */
export const allAt = (s: State): number => Math.min(...SLOTS.map((_, i) => worn(gear(s), i)));
/** Pieces of the set the player collects: one piece in five is of it, and a merge keeps the first one's set. */
const setPieces = (m: Mine): number => Math.min(6, Math.floor((m.fell * USEFUL) / 14));

export const gearDept: Dept = {
  dir: 'gear',
  start(s) {
    s.at.gear = {
      bag: SLOTS.map(() => QUALITY.map(() => 0)),
      level: SLOTS.map(() => 0),
      washes: SLOTS.map(() => 0),
      lines: SLOTS.map(() => []),
      fell: 0,
      worth: 0,
    } satisfies Mine;
  },
  open: (s) => s.cups >= (DEPT_AT.gear ?? 0),
  take(s, g) {
    if (!g.gear) return;
    const m = gear(s);
    for (let k = 0; k < g.gear; k++) {
      const sure = g.sure ?? 0;
      const q = Math.max(sure, Math.floor(DROPS[Math.min(s.cls, g.cls ?? s.cls)] + s.rng()));
      m.fell++;
      m.worth += 3 ** q;
      if (!sure && s.rng() >= USEFUL) continue;
      const i = sure ? barest(m) : Math.floor(s.rng() * SLOTS.length);
      const before = worn(m, i);
      m.bag[i][q]++;
      for (let at = q; at < QUALITY.length - 1 && m.bag[i][at] >= 3; at++) {
        m.bag[i][at] -= 3;
        m.bag[i][at + 1]++;
      }
      const now = worn(m, i);
      if (now > before) {
        m.washes[i] = 0;
        // Merged from what was worn, it keeps the lines it had; found as it is, all of them are new.
        if (q > before) m.lines[i] = [];
        while (m.lines[i].length < T.LINES_AT[now]) m.lines[i].push(rollLine(m.lines[i], s.rng));
      }
      if (now >= 0) news(s, `第一件${QUALITY[now]}`);
      // a set wakes at two, four and six pieces; from four on the ride wears its charm
      const set = T.SET_TIERS.find((t) => setPieces(m) >= t.n);
      if (set) news(s, `套装 ${set.n} 件`);
    }
  },
  power(s) {
    const m = gear(s);
    const all: Add[] = SLOTS.flatMap((_, i) => (worn(m, i) < 0 ? [] : [mainOf(i, worn(m, i), m.level[i])]));
    SLOTS.forEach((_, i) => {
      for (const l of m.lines[i]) all.push(lineOf(l, worn(m, i)));
    });
    all.push(setAdd(T.SETS[0], setPieces(m)));
    const of = (k: 'attack' | 'defence' | 'top') => all.reduce((n, a) => n + (a[k] ?? 0), 0) / 1000;
    return { def: of('defence'), atk: of('attack'), top: of('top') };
  },
  buys(s) {
    const m = gear(s);
    const out: Buy[] = [];
    for (let i = 0; i < SLOTS.length; i++) {
      const q = worn(m, i);
      if (q < 0) continue;
      const n = m.level[i] + 1;
      if (n <= CAP[s.cls])
        out.push({
          sink: '强化',
          cash: levelPrice(n),
          power: true,
          rank: i < 4 ? 0 : 1,
          take: () => {
            m.level[i]++;
          },
        });
      if (q >= 2) {
        const weak = weakest(m, i, q);
        out.push({
          sink: '词条重洗',
          cash: REROLL.cash * PRICE[s.cls] * REROLL.grow ** Math.min(WASHES, m.washes[i]),
          // A line that adds nothing to the power is rolled again for one that may: that is power bought. One that
          // does add is only rolled again with money left over.
          power: weak.gain > 0,
          rank: weak.gain > 0 ? 2 : 3,
          take: () => {
            m.washes[i]++;
            if (weak.gain > 0) m.lines[i][weak.at] = rollLine(m.lines[i], s.rng);
          },
        });
      }
    }
    return out;
  },
  room(_, cls) {
    let n = 0;
    for (let k = (CAP[cls - 1] ?? 0) + 1; k <= CAP[cls]; k++) n += levelPrice(k);
    return { 强化: n * SLOTS.length };
  },
  left(s) {
    let n = 0;
    for (const at of gear(s).level) for (let k = at + 1; k <= CAP[s.cls]; k++) n += levelPrice(k);
    return n;
  },
  lines(s) {
    const m = gear(s);
    const have = m.bag.reduce((n, b) => n + b.reduce((a, c, q) => a + c * 3 ** q, 0), 0);
    return [
      { name: '装备（普通当量）', done: have, of: SLOTS.length * T.MERGE ** T.BEST },
      { name: '强化（级）', done: m.level.reduce((a, b) => a + b, 0), of: SLOTS.length * T.TOP_LEVEL },
    ];
  },
};
