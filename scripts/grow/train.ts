// The training ground (docs/养成系统方案.md §5.10): a point a level from the tenth on, by the game's own rules
// (src/lab/train/tree.ts). The model's player fills one tree after the other, node by node: the fighter's first,
// then the rider's, then the stunt rider's, and takes everything back once in every new class.

import { POINTS_FROM } from '../../src/lab/archive/road';
import {
  addOf,
  canGrow,
  type Done,
  gainOf,
  grown,
  type Levels,
  payFor,
  POINTS,
  SIZE,
  type Trained,
  type TreeId,
  washBase,
} from '../../src/lab/train/tree';
import { level } from './archive';
import { addData, bonus, type Dept, earn, own, PRICE, spend, type State } from './model';

const ORDER: readonly TreeId[] = ['fight', 'ride', 'stunt'];
/** Riders bowled over a fall, without the stunt tree (scripts/grow/trainProbe.ts: 1.28 over 2.2 falls, and 2.73
 *  over 4.35 for a rider who falls on purpose). The table of outcomes has no column for them. */
const BOWLED = 0.6;

interface Mine {
  cls: number;
}
export const points = (s: State): number => Math.min(POINTS, Math.max(0, level(s) - POINTS_FROM + 1));

/** The trees with `n` points in them. */
export function filled(n: number): Trained {
  let left = n;
  const fill = (): Levels => {
    let l: number[] = [];
    for (let i = 0; i < SIZE; i++)
      while (left > 0 && canGrow(l, i)) {
        l = grown(l, i);
        left--;
      }
    return l;
  };
  return Object.fromEntries(ORDER.map((id) => [id, fill()])) as Trained;
}
const gains = Array.from({ length: POINTS + 1 }, (_, n) => gainOf(filled(n)));
const adds = gains.map(addOf);

export const train: Dept = {
  dir: 'train',
  start(s) {
    s.at.train = { cls: 0 } satisfies Mine;
  },
  open: (s) => level(s) >= POINTS_FROM,
  race(s, r) {
    // the model's counts are already cut to the length of the race; the game's are not
    const whole = (n: number) => n / r.weight;
    const did: Done = { near: whole(r.near), ko: whole(r.kos), fall: whole(r.falls), stunt: whole(r.falls) * BOWLED };
    const { cash, data } = payFor(gains[points(s)], did, r.share, 1000 * bonus(s).data);
    earn(s, '特训', cash * PRICE[s.cls]);
    addData(s, data);
    const m = own<Mine>(s, 'train');
    if (m.cls === s.cls) return;
    m.cls = s.cls;
    spend(s, '洗点', washBase(0) * PRICE[s.cls]);
  },
  power(s) {
    const { attack = 0, defence = 0, top = 0 } = adds[points(s)];
    return { atk: attack / 1000, def: defence / 1000, top: top / 1000 };
  },
  lines: (s) => [{ name: '特训（点）', done: points(s), of: POINTS }],
};
