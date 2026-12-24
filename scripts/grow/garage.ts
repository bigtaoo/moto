// The game as it is today, which every wave of the lab stands on: rides, the three upgrade lines, what a race
// costs to run (G00). Prices come from the game's own tables; the classes' five new rides are G17's.

import { upgradeCost } from '../../src/sim/config';
import { careerGear, SEASON_RIDES, UPGRADE_CAP, VEHICLES } from '../../src/sim/ladder';
import { type Buy, type Dept, news, own, PRICE, spend, type State } from './model';

const HP_COST = [250, 1200, 2400]; // src/garageRules.ts, at the first division
/** The class each new ride and weapon unlocks in (§5.3). */
export const NEW_RIDES = VEHICLES.slice(SEASON_RIDES).map((v) => v.cls ?? 0);
export const NEW_WEAPONS = [1, 2, 3, 4, 5];
/** Two roads with the second wave, three with the third (G18a, G18b). */
const NEW_ROADS = [1, 2, 3, 4, 5];
const NEW_RIDE = 30_000;
/** Weapons brought, repairs and the pit: a share of what the race paid (§3.6). */
const UPKEEP = 0.12;

interface Mine {
  rides: number;
  newRides: number;
  up: { top: number; steer: number; hp: number };
  weapons: number;
}
const since = (s: State, cls: number, tier: number): boolean => s.cls > cls || (s.cls === cls && s.tier >= tier);
export const garage = (s: State): Mine => own<Mine>(s, 'garage');

/** Price of the next level of an upgrade line, before the class. */
const upPrice = (k: 'top' | 'steer' | 'hp', at: number): number => (k === 'hp' ? HP_COST[at] : upgradeCost(at));
const KEYS = ['top', 'steer', 'hp'] as const;

/** Podiums a ride loses with none of a line on it that the ladder counts on: the `part` rows of the probe table. */
const WITHOUT = { top: 0.75, steer: 0.09, hp: 0.06 };

/** Share of the podiums left with the upgrades that are on the bike; 1 with what the ladder counts on. */
export function dressed(s: State): number {
  const want = careerGear(s.div, s.tier).up;
  const { up } = garage(s);
  return KEYS.reduce((n, k) => n * (1 - WITHOUT[k] * Math.max(0, 1 - up[k] / Math.max(1, want[k]))), 1);
}

/** A new class: the ride, the cash and the lab stay, the upgrade lines start again. */
export function classUp(s: State): void {
  garage(s).up = { top: 0, steer: 0, hp: 0 };
}

const allLines = (cls: number): number => {
  const cap = UPGRADE_CAP[UPGRADE_CAP.length - 1];
  return (
    KEYS.reduce((n, k) => {
      for (let i = 0; i < cap[k]; i++) n += upPrice(k, i);
      return n;
    }, 0) * PRICE[cls]
  );
};

const newRides = (s: State): number[] => (s.has.has('rides') ? NEW_RIDES : []);

export const GARAGE: Dept = {
  dir: 'garage',
  start(s) {
    s.at.garage = { rides: 1, newRides: 0, up: { top: 0, steer: 0, hp: 0 }, weapons: 7 } satisfies Mine;
  },
  open: () => true,
  race(s, r) {
    const g = garage(s);
    spend(s, '武器修车维修站', r.pay * UPKEEP);
    if (r.kind !== 'main') return;
    // a class's new things are spread over its seasons: the road with the second, the weapon with the third
    if (s.has.has('rides'))
      for (let i = 0; i < NEW_WEAPONS.length; i++)
        if (since(s, NEW_WEAPONS[i], 2) && g.weapons === 7 + i) {
          g.weapons++;
          news(s, `新武器 ${i + 1}`);
        }
    if (s.has.has('roads')) NEW_ROADS.forEach((c, i) => since(s, c, 1) && news(s, `新路 ${i + 1}`));
  },
  buys(s) {
    const g = garage(s);
    const out: Buy[] = [];
    for (const k of KEYS)
      if (g.up[k] < UPGRADE_CAP[s.tier][k])
        out.push({
          sink: '升级线',
          cash: upPrice(k, g.up[k]) * PRICE[s.cls],
          power: true,
          rank: 0,
          take: () => {
            g.up[k]++;
          },
        });
    if (g.rides < SEASON_RIDES)
      out.push({
        sink: '买车',
        cash: VEHICLES[g.rides].price,
        power: true,
        rank: 1,
        goal: true,
        take: () => {
          g.rides++;
          news(s, `车 ${g.rides}`);
        },
      });
    const next = newRides(s)[g.newRides];
    if (next !== undefined && next <= s.cls)
      out.push({
        sink: '买车',
        cash: NEW_RIDE * PRICE[next],
        power: true,
        rank: 1,
        goal: true,
        take: () => {
          g.newRides++;
          news(s, `新车 ${g.newRides}`);
        },
      });
    return out;
  },
  room(s, cls) {
    const old = cls ? 0 : VEHICLES.slice(0, SEASON_RIDES).reduce((n, v) => n + v.price, 0);
    return {
      买车: old + newRides(s).filter((c) => c === cls).length * NEW_RIDE * PRICE[cls],
      升级线: allLines(cls),
    };
  },
  left(s) {
    const g = garage(s);
    let n = 0;
    for (const k of KEYS) for (let i = g.up[k]; i < UPGRADE_CAP[s.tier][k]; i++) n += upPrice(k, i) * PRICE[s.cls];
    for (let i = g.rides; i < SEASON_RIDES; i++) n += VEHICLES[i].price;
    for (const c of newRides(s).slice(g.newRides)) if (c <= s.cls) n += NEW_RIDE * PRICE[c];
    return n;
  },
};
