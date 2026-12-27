// Research (docs/养成系统方案.md §5.4): crash data and four lines of fifteen layers, by the game's own rules
// (src/lab/research/tree.ts), and each line's last node past them.

import { DEPT_AT } from '../../src/opens';
import {
  allAdd,
  BASIC as LAST,
  basicCost,
  costOf,
  dataFor,
  deepEnough,
  LAYER_CLASS,
  LAYERS,
  LEVELS,
  levelsIn,
  LINES,
  type Line,
  lineAdd,
  openLayers,
  withLevel,
} from '../../src/lab/research/tree';
import type { Add } from '../../src/lab/core/dept';
import { addData, bonus, type Buy, type Dept, news, own, type State } from './model';

/** The table's unit numbers, read off the rules (docs/tools/growTables.ts prints them). */
export { LAYER_CLASS };
export const { data: DATA, cash: CASH } = costOf(1, 1);
export const GAIN = (lineAdd('strike', [1]).attack ?? 0) / 1000;
export const TOP_PER_LAYER = (lineAdd('drive', [LEVELS]).top ?? 0) / 1000;
/** Basic research past the tree (G22). */
export const PURSE = LAST.purse / 1000;
export const BASIC = { gain: (LAST.step / 1000) * (LAYERS + 1), cash: LAST.cash, data: LAST.data, grow: LAST.grows };

const OPENS = DEPT_AT.research ?? 6;
const RANK: Record<Line, number> = { structure: 0, strike: 0, drive: 0.5, business: 0.5 };

interface Mine {
  /** Levels bought in each line, layer by layer, as the save has them. */
  at: Record<Line, number[]>;
  /** Levels of each line's last node. */
  basic: Record<Line, number>;
}
const NONE: Record<Line, number> = { structure: 0, drive: 0, strike: 0, business: 0 };
export const research = (s: State): Mine => own<Mine>(s, 'research');

/** What the tree says of the levels as they stand: asked at every step of a life, and changed by a purchase alone. */
interface Said {
  add?: Add;
  cls?: number;
  open?: Record<Line, number[]>;
  done?: Line[];
}
const known = new WeakMap<Mine, Said>();
function said(m: Mine): Said {
  let k = known.get(m);
  if (!k) known.set(m, (k = {}));
  return k;
}
const added = (m: Mine): Add => (said(m).add ??= allAdd(m.at, m.basic));
const done = (m: Mine): Line[] => (said(m).done ??= LINES.filter((l) => deepEnough(m.at[l])));
function openIn(m: Mine, cls: number): Record<Line, number[]> {
  const k = said(m);
  if (!k.open || k.cls !== cls) {
    k.cls = cls;
    k.open = Object.fromEntries(LINES.map((l) => [l, openLayers(m.at[l], cls)])) as Record<Line, number[]>;
  }
  return k.open;
}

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
    s.at.research = { at: { structure: [], drive: [], strike: [], business: [] }, basic: { ...NONE } } satisfies Mine;
  },
  open: (s) => s.cups >= OPENS,
  race(s, r) {
    // the model's counts are already cut to the length of the race; the game's are not
    const whole = (n: number) => n / r.weight;
    const deeds = { falls: whole(r.falls), kos: whole(r.kos), shoves: whole(r.shoves), near: whole(r.near) };
    addData(s, dataFor(deeds, r.share, 1000 * bonus(s).data));
  },
  power(s) {
    const m = research(s);
    const { attack = 0, defence = 0, top = 0 } = added(m);
    return { atk: attack / 1000, def: defence / 1000, top: top / 1000 };
  },
  bonus(s) {
    const m = research(s);
    const { cash = 0, data = 0, idle = 0, boxCards = 0 } = added(m);
    return { cash: cash / 1000, data: data / 1000, idleH: idle, cards: boxCards };
  },
  buys(s) {
    const m = research(s);
    const out: Buy[] = [];
    const open = openIn(m, cls(s));
    for (const line of LINES)
      for (const t of open[line])
        out.push({
          sink: '研究',
          ...costOf(t, levelsIn(m.at[line], t) + 1),
          power: line !== 'business',
          // a line's last level is put money by for: by the cheapest-first rule alone the market's small prices eat
          // that money day after day, and what comes after the tree never opens
          goal: t === LAYERS && levelsIn(m.at[line], t) === LEVELS - 1 && line !== 'business',
          rank: RANK[line],
          take: () => {
            m.at[line] = withLevel(m.at[line], t);
            known.delete(m);
            news(s, `研究第 ${t} 层`);
          },
        });
    if (s.has.has('plating'))
      for (const line of done(m))
        out.push({
          sink: '基础研究',
          ...basicCost(m.basic[line] + 1),
          power: line !== 'business',
          // the only thing left to grow by is put money by for, as a ride is
          goal: line !== 'business',
          rank: RANK[line],
          take: () => {
            m.basic[line]++;
            known.delete(m);
            news(s, `基础研究 ${line}`);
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
