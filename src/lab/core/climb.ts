// §3.3.213: the two curves the lab is built on, once each. The numbers stay in each department's own table.

import { CLASSES } from '../../sim/classes';

/** A price that grows by `by` with every one bought: `base` before the first, and no dearer after `top` of them. */
export const climb = (base: number, by: number, steps: number, top = Number.POSITIVE_INFINITY): number =>
  base * by ** Math.min(top, steps);

export interface Ladder {
  /** The class and the season rung `n` (from 1) is ridden at. */
  cellOf(n: number): { cls: number; tier: number };
  /** The power rung `n` asks for, not rounded: the class's first cup at its first rung, a step more each up to the
   *  next class's. */
  asks(n: number): number;
}

/** A ladder of `count` rungs (a rally's levels, the tower's floors) over the licence classes, `per` of them to a class
 *  and what is left to the last. Its last rung asks for `top` times the last class's last season. */
export function ladder(count: number, per: number, top = 1): Ladder {
  const end = CLASSES.length - 1;
  const at = (n: number): number => Math.min(end, Math.floor((n - 1) / per));
  const span = (cls: number): number => (cls === end ? count - cls * per : per);
  return {
    cellOf(n) {
      const cls = at(n);
      return { cls, tier: Math.min(2, Math.floor(((n - 1 - cls * per) / span(cls)) * 3)) };
    },
    asks(n) {
      const cls = at(n);
      const { foe } = CLASSES[cls];
      const to = cls === end ? foe[foe.length - 1] * top : CLASSES[cls + 1].foe[0];
      // the last class has no next one to lead up to: its last rung is the end itself
      const step = (n - 1 - cls * per) / (cls === end ? span(cls) - 1 : per);
      return foe[0] * (to / foe[0]) ** step;
    },
  };
}
