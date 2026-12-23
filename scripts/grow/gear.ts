// The gear store: six slots, seven qualities, three make one of the next (docs/养成系统方案.md §5.6). First numbers.

import { type Buy, type Dept, news, own, PRICE, type State } from './model';

export const QUALITY = ['普通', '精良', '稀有', '史诗', '传奇', '神话', '原型机'];
const SLOTS = ['头盔', '护具', '手套', '保险杠', '电机', '轮胎'] as const;
/** Main stat of the four uncapped slots, by quality. */
export const MAIN = [0.02, 0.08, 0.2, 0.38, 0.68, 1.2, 2];
export const MOTOR = [0.2, 0.4, 0.7, 1.1, 1.6, 2.2, 3];
/** What falls, by the class of the content: 1.5 is a quality 1 or a 2, half and half. S is a knob of M5. */
export const DROPS = [0, 0, 0.5, 1.1, 1.4, 2.1, 3];
/** Of the pieces that fall, the share that ends up in a merge the player wants. */
export const USEFUL = 0.6;
/** Enhancement of a slot: how far each class lets it go, the price of level n (times n, and up to 1.4 times that at the top), what a level adds. */
export const CAP = [10, 25, 40, 55, 70, 85, 100];
const ENHANCE = 60;
export const PER_LEVEL = 0.02;
/** Motor and tyres have a capped main stat; their levels go to a side stat, this much in all. */
const SIDE = 0.1;
/** Rewriting a line of a piece, in class D; each time on the same piece costs this much more (a knob of M4). */
export const REROLL = { cash: 2500, grow: 1.3 };
/** Two, four and six pieces of one set. */
const SETS: [number, number][] = [
  [6, 0.2],
  [4, 0.1],
  [2, 0.04],
];

interface Mine {
  /** Pieces in the bag and on the dummy: [slot][quality]. */
  bag: number[][];
  level: number[];
  washes: number[];
  /** Pieces that ever landed, and what they were worth in common ones. */
  fell: number;
  worth: number;
}
export const gear = (s: State): Mine => own<Mine>(s, 'gear');
const worn = (m: Mine, i: number): number => {
  for (let q = QUALITY.length - 1; q >= 0; q--) if (m.bag[i][q]) return q;
  return -1;
};
/** The quality all six slots have at least. */
export const allAt = (s: State): number => Math.min(...SLOTS.map((_, i) => worn(gear(s), i)));
const levelClass = (n: number): number => CAP.findIndex((c) => n <= c);
export const levelPrice = (n: number): number => ENHANCE * n * (1 + n / 250) * PRICE[levelClass(n)];

/** Pieces of the set the player collects: one piece in five is of it, and a merge keeps the first one's set. */
const setPieces = (m: Mine): number => Math.min(6, Math.floor((m.fell * USEFUL) / 14));

export const gearDept: Dept = {
  dir: 'gear',
  start(s) {
    s.at.gear = {
      bag: SLOTS.map(() => QUALITY.map(() => 0)),
      level: SLOTS.map(() => 0),
      washes: SLOTS.map(() => 0),
      fell: 0,
      worth: 0,
    } satisfies Mine;
  },
  open: (s) => s.races >= 25,
  take(s, g) {
    if (!g.gear) return;
    const m = gear(s);
    for (let k = 0; k < g.gear; k++) {
      const q = Math.floor(DROPS[Math.min(s.cls, g.cls ?? s.cls)] + s.rng());
      m.fell++;
      m.worth += 3 ** q;
      if (s.rng() >= USEFUL) continue;
      const i = Math.floor(s.rng() * SLOTS.length);
      const before = worn(m, i);
      m.bag[i][q]++;
      for (let at = q; at < QUALITY.length - 1 && m.bag[i][at] >= 3; at++) {
        m.bag[i][at] -= 3;
        m.bag[i][at + 1]++;
      }
      const now = worn(m, i);
      if (now > before) m.washes[i] = 0;
      if (now >= 0) news(s, `第一件${QUALITY[now]}`);
    }
  },
  power(s) {
    const m = gear(s);
    const main = (i: number) => {
      const q = worn(m, i);
      return q < 0 ? 0 : MAIN[q] * (1 + PER_LEVEL * m.level[i]);
    };
    const set = SETS.find(([n]) => setPieces(m) >= n)?.[1] ?? 0;
    const side = (i: number) => (worn(m, i) < 0 ? 0 : (SIDE * m.level[i]) / 100);
    const motor = worn(m, 4);
    return {
      def: main(0) + main(1) + set + side(5),
      atk: main(2) + main(3) + set + side(4),
      top: motor < 0 ? 0 : MOTOR[motor],
    };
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
      if (q >= 2)
        out.push({
          sink: '词条重洗',
          cash: REROLL.cash * PRICE[s.cls] * REROLL.grow ** m.washes[i],
          power: false,
          rank: 3,
          take: () => {
            m.washes[i]++;
          },
        });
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
      { name: '装备（普通当量）', done: have, of: 6 * 3 ** 6 },
      { name: '强化（级）', done: m.level.reduce((a, b) => a + b, 0), of: 600 },
    ];
  },
};
