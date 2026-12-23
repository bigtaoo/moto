// Research (docs/养成系统方案.md §5.4): crash data and four lines of fifteen layers. First numbers.

import { addData, bonus, type Buy, type Dept, news, own, PRICE, type State } from './model';

const LAYERS = 15;
const LEVELS = 5;
/** The class each layer opens in. */
export const LAYER_CLASS = [0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6];
/** Data and cash of layer t, level r: this times t times r. */
export const DATA = 15;
export const CASH = 220;
/** Attack or defence a level of layer t adds, times t. */
export const GAIN = 0.005;
export const TOP_PER_LAYER = 0.2;
/** Basic research past the tree (G22). */
export const BASIC = { gain: 0.005, cash: 6000, data: 1200, grow: 1.06 };
/** What a race's crash data is made of. */
const PER = { finish: 10, fall: 3, ko: 4, shove: 3, near: 1 };

const LINES = ['结构', '拍击', '动力', '经营'] as const;
type LineName = (typeof LINES)[number];

interface Mine {
  /** Levels bought in each line, layer by layer: 7 is the first layer and two of the second. */
  at: Record<LineName, number>;
  basic: number;
}
export const research = (s: State): Mine => own<Mine>(s, 'research');

const layers = (s: State): number => (s.has.has('licence') ? LAYERS : 3);

/** The power one line gives at `n` levels: layer t's five are worth 0.5% x t each. */
const gain = (n: number): number => {
  let sum = 0;
  for (let i = 0; i < n; i++) sum += (Math.floor(i / LEVELS) + 1) * GAIN;
  return sum;
};

export const researchDept: Dept = {
  dir: 'research',
  start(s) {
    s.at.research = { at: { 结构: 0, 拍击: 0, 动力: 0, 经营: 0 }, basic: 0 } satisfies Mine;
  },
  open: (s) => s.runs >= 8,
  race(s, r) {
    const n =
      PER.finish * r.weight +
      PER.fall * Math.min(8, r.falls) +
      PER.ko * Math.min(10, r.kos) +
      PER.shove * r.shoves +
      PER.near * Math.min(10, r.near);
    addData(s, Math.round(n * (1 + bonus(s).data)));
  },
  power(s) {
    const m = research(s);
    const b = m.basic * BASIC.gain;
    return { atk: gain(m.at.拍击) + b, def: gain(m.at.结构) + b, top: (m.at.动力 / LEVELS) * TOP_PER_LAYER };
  },
  bonus(s) {
    const n = research(s).at.经营 / (LAYERS * LEVELS);
    return { cash: 0.3 * n, data: 0.3 * n, idleH: 4 * n, cards: n };
  },
  buys(s) {
    const m = research(s);
    const out: Buy[] = [];
    for (const [i, line] of LINES.entries()) {
      const n = m.at[line];
      const t = Math.floor(n / LEVELS) + 1;
      if (t > layers(s) || LAYER_CLASS[t - 1] > s.cls) continue;
      const r = (n % LEVELS) + 1;
      out.push({
        sink: '研究',
        cash: CASH * t * r * PRICE[LAYER_CLASS[t - 1]],
        data: DATA * t * r,
        power: i < 3,
        rank: i < 2 ? 0 : 0.5,
        take: () => {
          m.at[line]++;
          news(s, `研究第 ${t} 层`);
        },
      });
    }
    if (!out.length && s.has.has('plating') && s.cls === 6)
      out.push({
        sink: '基础研究',
        cash: BASIC.cash * PRICE[6] * BASIC.grow ** m.basic,
        data: BASIC.data,
        power: true,
        rank: 2,
        take: () => {
          m.basic++;
        },
      });
    return out;
  },
  room(s, cls) {
    let n = 0;
    for (let t = 1; t <= layers(s); t++) if (LAYER_CLASS[t - 1] === cls) n += LINES.length * CASH * t * 15 * PRICE[cls];
    return { 研究: n };
  },
  left(s) {
    const m = research(s);
    let sum = 0;
    for (const line of LINES)
      for (let i = m.at[line]; i < layers(s) * LEVELS; i++) {
        const t = Math.floor(i / LEVELS) + 1;
        if (LAYER_CLASS[t - 1] <= s.cls) sum += CASH * t * ((i % LEVELS) + 1) * PRICE[LAYER_CLASS[t - 1]];
      }
    return sum;
  },
  lines(s) {
    const m = research(s);
    let done = 0;
    for (const line of LINES)
      for (let i = 0; i < m.at[line]; i++) done += DATA * (Math.floor(i / LEVELS) + 1) * ((i % LEVELS) + 1);
    let of = 0;
    for (let t = 1; t <= layers(s); t++) of += LINES.length * DATA * t * 15;
    return [{ name: '研究（数据）', done, of }];
  },
};
