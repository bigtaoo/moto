// The trophy room: mastery, medals, tiers of feats, one level out of them (docs/养成系统方案.md §5.8), on the game's
// own tables (src/lab/trophy/table.ts, G14). What the model does not know -- which ride and weapon a player
// picks, their weeks, their nemeses -- is a guess, and says so.

import {
  ARMED,
  bonusAt,
  CLASSES,
  FEATS,
  LEVELS,
  levelOf,
  MASTER_CASH,
  MEDALS,
  POINTS,
  RIDE_AT,
  ROADS,
  reached,
  WEAPON_AT,
} from '../../src/lab/trophy/table';
import { DEPT_AT } from '../../src/opens';
import { garage } from './garage';
import { ladder } from './licence';
import { type Dept, give, own, PRICE, type Race, type State } from './model';

/** The race that opens it (`DEPT_AT`, src/opens.ts). */
const FROM = DEPT_AT.trophy ?? 0;
/** Share of the races on the favourite ride; the rest go round. */
const FAVOURITE = 0.5;
/** Races for each week's task done, nemesis broken and thing found for the book, and what the book holds. */
const EVERY = { task: 15, nemesis: 14, thing: 12 };
const BOOK = { start: 20, all: 90 };

interface Mine {
  rides: number[];
  weapons: number[];
  mastered: number;
  /** What the feats count. */
  n: Record<string, number>;
}

const medals = (s: State): number => Object.values(ladder(s).medals).reduce((a, b) => a + b, 0);

function guess(s: State, id: string): number {
  switch (id) {
    case 'titles':
      return ladder(s).cups.filter((c) => c.div === ROADS - 1).length;
    case 'broken':
      return s.races / EVERY.nemesis;
    case 'tasks':
      return s.races / EVERY.task;
    case 'days':
      return Math.min(30, s.races / s.who.perDay);
    case 'book':
      return Math.min(BOOK.all, BOOK.start + s.races / EVERY.thing);
    case 'chain':
      return 3 + s.races / 300;
    default:
      return own<Mine>(s, 'trophy').n[id] ?? 0;
  }
}

/** Tiers of each feat, by its id. */
export const feats = (s: State): Record<string, number> =>
  Object.fromEntries(
    FEATS.map((f) => [
      f.id,
      reached(
        f.steps.map((x) => x || BOOK.all),
        guess(s, f.id),
      ),
    ]),
  );
const tiers = (s: State): number => Object.values(feats(s)).reduce((a, n) => a + n, 0);

export const trophyLevel = (s: State): number =>
  levelOf(POINTS.master * own<Mine>(s, 'trophy').mastered + POINTS.medal * medals(s) + POINTS.feat * tiers(s)).lv;

function tally(m: Mine, r: Race): void {
  const add = { races: 1, wins: r.place === 1 ? 1 : 0, kos: r.kos, near: r.near, shoves: r.shoves, falls: r.falls };
  for (const [k, v] of Object.entries(add)) m.n[k] = (m.n[k] ?? 0) + v;
}

export const trophy: Dept = {
  dir: 'trophy',
  start(s) {
    s.at.trophy = { rides: [], weapons: [], mastered: 0, n: {} } satisfies Mine;
  },
  open: (s) => s.cups >= FROM,
  race(s, r) {
    const m = own<Mine>(s, 'trophy');
    const g = garage(s);
    const rides = g.rides + g.newRides;
    const ride = s.rng() < FAVOURITE ? rides - 1 : Math.floor(s.rng() * rides);
    const weapon = s.rng() < FAVOURITE ? g.weapons - 1 : Math.floor(s.rng() * g.weapons);
    m.rides[ride] = (m.rides[ride] ?? 0) + 1;
    m.weapons[weapon] = (m.weapons[weapon] ?? 0) + r.kos * ARMED;
    tally(m, r);
    const now =
      m.rides.reduce((n, x) => n + reached(RIDE_AT, x ?? 0), 0) +
      m.weapons.reduce((n, x) => n + reached(WEAPON_AT, x ?? 0), 0);
    if (now > m.mastered) give(s, '熟练度', { cash: MASTER_CASH * PRICE[s.cls] * (now - m.mastered) });
    m.mastered = now;
  },
  bonus(s) {
    const { cash, data } = bonusAt(trophyLevel(s));
    return { cash: cash / 1000, data: data / 1000 };
  },
  lines: (s) => [
    { name: '陈列等级', done: trophyLevel(s), of: LEVELS },
    { name: '路的奖章', done: medals(s), of: CLASSES * ROADS * MEDALS },
  ],
};
