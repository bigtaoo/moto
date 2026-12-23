// The training ground: a point a level from the tenth on, three trees of sixty (docs/养成系统方案.md §5.10).

import { level } from './archive';
import { type Dept, own, PRICE, spend, type State } from './model';

const FROM = 10;
const POINTS = 180;
const TREE = 60;
/** What a full fighter's and a full stunt tree give: attack, defence; and cash from the third. */
const FULL = 0.1;
const CASH = 0.05;
/** One wash of the points at every new class. */
const RESPEC = 5000;

interface Mine {
  cls: number;
}
export const points = (s: State): number => Math.min(POINTS, Math.max(0, level(s) - FROM + 1));
const tree = (s: State, i: number): number => Math.min(1, Math.max(0, points(s) / TREE - i));

export const train: Dept = {
  dir: 'train',
  start(s) {
    s.at.train = { cls: 0 } satisfies Mine;
  },
  open: (s) => level(s) >= FROM,
  race(s) {
    const m = own<Mine>(s, 'train');
    if (m.cls === s.cls) return;
    m.cls = s.cls;
    spend(s, '洗点', RESPEC * PRICE[s.cls]);
  },
  power: (s) => ({ atk: FULL * tree(s, 0), def: FULL * tree(s, 1) }),
  bonus: (s) => ({ cash: CASH * tree(s, 2) }),
  lines: (s) => [{ name: '特训（点）', done: points(s), of: POINTS }],
};
