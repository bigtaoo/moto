// The crash tower: two hundred floors of short tests (docs/养成系统方案.md §6.3). First numbers.

import { FAIR, foeOf } from './licence';
import { type Dept, give, news, own, power, strength } from './model';

const FLOORS = 200;
const PER_CLASS = 28;
const WEIGHT = 0.4;
/** A floor asks for a podium and its own condition; this many podiums meet it. */
const MEETS = 0.5;
const DATA = 25;

interface Mine {
  floor: number;
}

export const floorCell = (floor: number): { cls: number; tier: number } => {
  const cls = Math.min(6, Math.floor((floor - 1) / PER_CLASS));
  return { cls, tier: Math.min(2, Math.floor((floor - 1 - cls * PER_CLASS) / (PER_CLASS / 3))) };
};

export const tower: Dept = {
  dir: 'tower',
  start(s) {
    s.at.tower = { floor: 0 } satisfies Mine;
  },
  open: (s) => s.races >= 40,
  mode: {
    kind: 'tower',
    share: 9,
    length: WEIGHT,
    offer(s) {
      const n = own<Mine>(s, 'tower').floor + 1;
      if (n > FLOORS) return undefined;
      const { cls, tier } = floorCell(n);
      const foe = foeOf(cls, tier);
      return strength(power(s)) / foe < FAIR ? undefined : { weight: WEIGHT, cls, tier, div: n % 5, foe };
    },
    done(s, r) {
      const m = own<Mine>(s, 'tower');
      if (r.place > 3 || s.rng() > MEETS) return;
      m.floor++;
      give(s, '塔', { data: DATA, cards: m.floor % 5 ? 2 : undefined });
      if (m.floor % 5 === 0) give(s, '塔', { gear: 1, box: 'iron', cls: r.cls });
      if (m.floor % 10 === 0) news(s, `塔 ${m.floor} 层的头目`);
    },
  },
  lines: (s) => [{ name: '耐撞塔（层）', done: own<Mine>(s, 'tower').floor, of: FLOORS }],
};
