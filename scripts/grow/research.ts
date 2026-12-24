// Research (docs/养成系统方案.md §5.4): crash data and four lines of fifteen layers, by the game's own rules
// (src/lab/research/tree.ts). Basic research, past the tree, is still first numbers: G22 builds it.

import { DEPT_AT } from '../../src/opens';
import {
  costOf,
  dataFor,
  LAYER_CLASS,
  LAYERS,
  LEVELS,
  levelsIn,
  LINES,
  type Line,
  lineAdd,
  openLayers,
  treeAdd,
  withLevel,
} from '../../src/lab/research/tree';
import { addData, bonus, type Buy, type Dept, news, own, PRICE, type State } from './model';

/** The table's unit numbers, read off the rules (docs/tools/growTables.ts prints them). */
export { LAYER_CLASS };
export const { data: DATA, cash: CASH } = costOf(1, 1);
export const GAIN = (lineAdd('strike', [1]).attack ?? 0) / 1000;
export const TOP_PER_LAYER = (lineAdd('drive', [LEVELS]).top ?? 0) / 1000;
/** Basic research past the tree (G22). */
export const BASIC = { gain: 0.005, cash: 6000, data: 1200, grow: 1.06 };

const OPENS = DEPT_AT.research ?? 6;
const RANK: Record<Line, number> = { structure: 0, strike: 0, drive: 0.5, business: 0.5 };

interface Mine {
  /** Levels bought in each line, layer by layer, as the save has them. */
  at: Record<Line, number[]>;
  basic: number;
}
export const research = (s: State): Mine => own<Mine>(s, 'research');

/** The class the layers go by: without the licence hall nobody leaves class D. */
const cls = (s: State): number => (s.has.has('licence') ? s.cls : 0);
const layers = (s: State): number => (s.has.has('licence') ? LAYERS : LAYER_CLASS.filter((c) => c === 0).length);

/** Every level of layer `t` in one line, summed: cash or data. */
function whole(t: number, what: 'cash' | 'data', from = 0): number {
  let sum = 0;
  for (let r = from + 1; r <= LEVELS; r++) sum += costOf(t, r)[what];
  return sum;
}

export const researchDept: Dept = {
  dir: 'research',
  start(s) {
    s.at.research = { at: { structure: [], drive: [], strike: [], business: [] }, basic: 0 } satisfies Mine;
  },
  open: (s) => s.runs >= OPENS,
  race(s, r) {
    // the model's counts are already cut to the length of the race; the game's are not
    const whole = (n: number) => n / r.weight;
    const deeds = { falls: whole(r.falls), kos: whole(r.kos), shoves: whole(r.shoves), near: whole(r.near) };
    addData(s, dataFor(deeds, r.weight, 1000 * bonus(s).data));
  },
  power(s) {
    const m = research(s);
    const b = m.basic * BASIC.gain;
    const { attack = 0, defence = 0, top = 0 } = treeAdd(m.at);
    return { atk: attack / 1000 + b, def: defence / 1000 + b, top: top / 1000 };
  },
  bonus(s) {
    const { cash = 0, data = 0, idle = 0, boxCards = 0 } = treeAdd(research(s).at);
    return { cash: cash / 1000, data: data / 1000, idleH: idle, cards: boxCards };
  },
  buys(s) {
    const m = research(s);
    const out: Buy[] = [];
    for (const line of LINES)
      for (const t of openLayers(m.at[line], cls(s)))
        out.push({
          sink: '研究',
          ...costOf(t, levelsIn(m.at[line], t) + 1),
          power: line !== 'business',
          rank: RANK[line],
          take: () => {
            m.at[line] = withLevel(m.at[line], t);
            news(s, `研究第 ${t} 层`);
          },
        });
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
  room(s, at) {
    let n = 0;
    for (let t = 1; t <= layers(s); t++) if (LAYER_CLASS[t - 1] === at) n += LINES.length * whole(t, 'cash');
    return { 研究: n };
  },
  left(s) {
    const m = research(s);
    let sum = 0;
    for (const line of LINES)
      for (let t = 1; t <= LAYERS; t++)
        if (LAYER_CLASS[t - 1] <= cls(s)) sum += whole(t, 'cash', levelsIn(m.at[line], t));
    return sum;
  },
  lines(s) {
    const m = research(s);
    let done = 0;
    let of = 0;
    for (const line of LINES)
      for (let t = 1; t <= layers(s); t++) {
        of += whole(t, 'data');
        done += whole(t, 'data') - whole(t, 'data', levelsIn(m.at[line], t));
      }
    return [{ name: '研究（数据）', done, of }];
  },
};
