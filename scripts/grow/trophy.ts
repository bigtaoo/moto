// The trophy room: mastery, medals, tiers of feats, one level out of them (docs/养成系统方案.md §5.8). First numbers.

import { garage } from './garage';
import { ladder } from './licence';
import { type Dept, give, own, PRICE, type State } from './model';

const RIDE = [3, 8, 15, 25, 40, 60, 90, 130, 180, 250];
const WEAPON = [5, 12, 25, 45, 75, 120, 180, 270, 380, 500];
const LEVELS = 50;
const MEDALS = 105;
/** Points of a mastery level, a medal, a tier of a feat; what level n asks for is n times this. */
const POINTS = { master: 1, medal: 2, feat: 1 };
const PER_LEVEL = 9;
/** Share of the races on the favourite ride; the rest go round. */
const FAVOURITE = 0.5;
const MASTER_CASH = 300;

interface Mine {
  rides: number[];
  weapons: number[];
  mastered: number;
  feats: number;
}

const reached = (at: readonly number[], n: number): number => at.filter((x) => n >= x).length;
const medals = (s: State): number => Object.values(ladder(s).medals).reduce((a, b) => a + b, 0);

export const trophyLevel = (s: State): number => {
  const m = own<Mine>(s, 'trophy');
  const pts = POINTS.master * m.mastered + POINTS.medal * medals(s) + POINTS.feat * m.feats;
  return Math.min(LEVELS, Math.floor(pts / PER_LEVEL));
};

export const trophy: Dept = {
  dir: 'trophy',
  start(s) {
    s.at.trophy = {
      rides: new Array(12).fill(0),
      weapons: new Array(12).fill(0),
      mastered: 0,
      feats: 0,
    } satisfies Mine;
  },
  open: (s) => s.runs >= 16,
  race(s, r) {
    const m = own<Mine>(s, 'trophy');
    const g = garage(s);
    const rides = g.rides + g.newRides;
    const ride = s.rng() < FAVOURITE ? rides - 1 : Math.floor(s.rng() * rides);
    const weapon = s.rng() < FAVOURITE ? g.weapons - 1 : Math.floor(s.rng() * g.weapons);
    m.rides[ride] = (m.rides[ride] ?? 0) + 1;
    m.weapons[weapon] = (m.weapons[weapon] ?? 0) + r.kos;
    const now =
      m.rides.reduce((n, x) => n + reached(RIDE, x ?? 0), 0) +
      m.weapons.reduce((n, x) => n + reached(WEAPON, x ?? 0), 0);
    if (now > m.mastered) give(s, '熟练度', { cash: MASTER_CASH * PRICE[s.cls] * (now - m.mastered) });
    m.mastered = now;
    // twenty-odd feats in tiers that each ask for twice the last
    m.feats = Math.floor(14 * Math.log2(1 + s.races / 12));
  },
  bonus(s) {
    const n = trophyLevel(s);
    return { cash: Math.ceil(n / 2) / 100, data: Math.floor(n / 2) / 100 };
  },
  lines: (s) => [
    { name: '陈列等级', done: trophyLevel(s), of: LEVELS },
    { name: '路的奖章', done: medals(s), of: MEDALS },
  ],
};
