// The game as it is today, which every wave of the lab stands on: rides, the three upgrade lines, what a race
// costs to run (G00). Prices come from the game's own tables; the classes' five new rides are G17's.

import { upgradePrice } from '../../src/garageRules';
import type { Save } from '../../src/meta';
import { careerGear, SEASON_RIDES, UPGRADE_CAP, VEHICLES } from '../../src/sim/ladder';
import { type Buy, type Dept, news, own, spend, type State } from './model';
import { measured } from './stamp';
import { upkeep } from './upkeep';

/** The class each new ride and weapon unlocks in (§5.3). */
export const NEW_RIDES = VEHICLES.slice(SEASON_RIDES).map((v) => v.cls ?? 0);
export const NEW_WEAPONS = [1, 2, 3, 4, 5];
/** Two roads with the second wave, three with the third (G18a, G18b). */
const NEW_ROADS = [1, 2, 3, 4, 5];

interface Mine {
  rides: number;
  newRides: number;
  up: { top: number; steer: number; hp: number };
  weapons: number;
}
const since = (s: State, cls: number, tier: number): boolean => s.cls > cls || (s.cls === cls && s.tier >= tier);
export const garage = (s: State): Mine => own<Mine>(s, 'garage');

const KEYS = ['top', 'steer', 'hp'] as const;
/** Prices asked for so far: the game lays the whole road out for one, and a life asks a million times. */
const asked = new Map<string, number>();
/** Price of the level after `at` of an upgrade line in a cell of the ladder: the game's own, class and all. */
function upPrice(k: (typeof KEYS)[number], at: number, reborn: number, tier: number, div: number, endless = 0): number {
  const key = `${k},${at},${reborn},${tier},${div},${endless}`;
  const was = asked.get(key);
  if (was !== undefined) return was;
  const save = { div, tier, endless, reborn, up: { top: 0, steer: 0, hp: 0, [k]: at } } as unknown as Save;
  const now = upgradePrice(save, k) ?? 0;
  asked.set(key, now);
  return now;
}

/** Podiums a ride loses with none of a line on it that the ladder counts on: the `part` rows of the probe table. */
const WITHOUT = measured(58, 'scripts/grow/measure.ts', { top: 0.75, steer: 0.09, hp: 0.06 });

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

/** Every level of the three lines, each at the start of the season that opens it. */
const allLines = (cls: number): number =>
  KEYS.reduce((n, k) => {
    for (let i = 0; i < UPGRADE_CAP[UPGRADE_CAP.length - 1][k]; i++)
      n += upPrice(
        k,
        i,
        cls,
        UPGRADE_CAP.findIndex((c) => i < c[k]),
        0,
      );
    return n;
  }, 0);

const newRides = (s: State): number[] => (s.has.has('rides') ? NEW_RIDES : []);
const newRide = (i: number): number => VEHICLES[SEASON_RIDES + i].price;

export const GARAGE: Dept = {
  dir: 'garage',
  start(s) {
    s.at.garage = { rides: 1, newRides: 0, up: { top: 0, steer: 0, hp: 0 }, weapons: 7 } satisfies Mine;
  },
  open: () => true,
  race(s, r) {
    const g = garage(s);
    if (r.cup)
      spend(s, '武器修车维修站', upkeep({ cls: r.cls, tier: r.tier, div: r.div, plus: s.plus }, r.leg, r.downs));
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
          cash: upPrice(k, g.up[k], s.cls, s.tier, s.div, s.plus),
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
        cash: newRide(g.newRides),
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
      买车: old + newRides(s).reduce((n, c, i) => n + (c === cls ? newRide(i) : 0), 0),
      升级线: allLines(cls),
    };
  },
  left(s) {
    const g = garage(s);
    let n = 0;
    for (const k of KEYS)
      for (let i = g.up[k]; i < UPGRADE_CAP[s.tier][k]; i++) n += upPrice(k, i, s.cls, s.tier, s.div, s.plus);
    for (let i = g.rides; i < SEASON_RIDES; i++) n += VEHICLES[i].price;
    newRides(s).forEach((c, i) => {
      if (i >= g.newRides && c <= s.cls) n += newRide(i);
    });
    return n;
  },
};
