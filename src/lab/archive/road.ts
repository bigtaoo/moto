// G04: the dummy's level (docs/养成系统方案.md §5.1): what a race is worth in xp, what each level costs, and what
// each one gives. Tables and arithmetic only, no save and nothing imported at runtime, so the simulator
// (scripts/grow/archive.ts) rides on the very same road.

import type { WeaponKind } from '../../sim/config';
import type { BoxKind } from '../core/state';

/** Xp of a race: for finishing, for the place, for each rider knocked down and for each fall of one's own. */
export const XP = { finish: 50, place: [60, 45, 35, 25, 20, 15, 10, 5], ko: 5, kos: 10, fall: 3, falls: 8 } as const;

/** `place` 0: a race without one (the launch). `share` is 1 for a cup race and a half for the side modes. */
export const xpOf = (r: { place: number; kos: number; falls: number }, share: number): number =>
  Math.round(
    (XP.finish +
      (XP.place[r.place - 1] ?? 0) +
      XP.ko * Math.min(XP.kos, r.kos) +
      XP.fall * Math.min(XP.falls, r.falls)) *
      share,
  );

const COST = [40, 60, 80, 100, 130, 160, 200, 240];
const TOP_COST = 1000;
/** From level `n` to the next: 40 more each time after the eighth, up to 1,000, and there is no last level. */
export const costOf = (n: number): number =>
  COST[n - 1] ?? Math.min(TOP_COST, COST[COST.length - 1] + (n - COST.length) * 40);
/** The first level that costs the most, and the xp it takes to stand on it. */
const FLAT = 27;
const TO_FLAT = Array.from({ length: FLAT - 1 }, (_, i) => costOf(i + 1)).reduce((a, b) => a + b, 0);

/** All the xp it takes to reach level `n` from the first. */
export function totalTo(n: number): number {
  if (n >= FLAT) return TO_FLAT + (n - FLAT) * TOP_COST;
  let sum = 0;
  for (let i = 1; i < n; i++) sum += costOf(i);
  return sum;
}

/** Where `xp` in all stands: the level, how much of the next one is in hand, and what that one costs. */
export interface Stand {
  lv: number;
  have: number;
  cost: number;
}
export function standAt(xp: number): Stand {
  if (xp >= TO_FLAT) {
    const past = xp - TO_FLAT;
    return { lv: FLAT + Math.floor(past / TOP_COST), have: past % TOP_COST, cost: TOP_COST };
  }
  let lv = 1;
  let have = xp;
  while (have >= costOf(lv)) have -= costOf(lv++);
  return { lv, have, cost: costOf(lv) };
}

/** Cup races from the start of a career in which each one fills half a level at the least. Past the eighth level
 *  a level costs more than two plain races, so without it the bar would crawl just when a career settles in. */
export const NEW = { races: 20, share: 0.5 } as const;
/** `xp` as a new career is paid it: `races` cup races finished, on level `lv`. */
export const newXp = (xp: number, lv: number, races: number): number =>
  races <= NEW.races ? Math.max(xp, Math.ceil(costOf(lv) * NEW.share)) : xp;

/** What a level gives. Cash is at the first class (src/lab/core/price.ts makes it the player's own). */
export interface Gift {
  cash?: number;
  data?: number;
  /** Cards, for whatever the player rides and carries (src/lab/archive/pay.ts picks). */
  cards?: number;
  boxes?: Partial<Record<BoxKind, number>>;
  /** Races a weapon may be brought along for nothing. */
  free?: WeaponKind;
  look?: { k: 'hat' | 'paint'; i: number };
  /** The shopping cart, for one cup race. */
  cart?: true;
  /** Cup races the teammate rides along for nothing. */
  mate?: number;
  /** What has no price anywhere: a contract more at a time, room in the backpack, a title. */
  mark?: 'slot' | 'gear' | 'title';
}

/** Races a free weapon lasts, and rides along the teammate gives. */
export const TRIES = 3;
/** The levels that change another department, for src/lab/archive/levels.ts. */
export const SLOT_AT = 30;
export const GEAR_AT = 40;
export const TITLE_AT = 60;
/** The first level that gives a training point. */
export const POINTS_FROM = 10;

const iron: Gift = { boxes: { iron: 1 } };
const both: Gift = { boxes: { iron: 1, safe: 1 } };
/** Levels 2 to 60, by hand. Hats and paints by their index in src/wardrobe.ts (`LEVEL_HATS`, `LEVEL_PAINTS`). */
const ROAD: Readonly<Record<number, Gift>> = {
  2: { free: 'chicken' },
  3: { look: { k: 'hat', i: 20 } },
  4: { cards: 3 },
  5: { cart: true },
  6: { free: 'cone' },
  7: { look: { k: 'paint', i: 21 } },
  8: { mate: TRIES },
  9: { cards: 6 },
  10: { free: 'pan' },
  11: { cash: 900 },
  12: { cards: 4 },
  13: { data: 40 },
  14: { cash: 950 },
  15: iron,
  16: { cards: 4 },
  17: { data: 45 },
  18: { cash: 1000 },
  19: { cards: 5 },
  20: { ...both, look: { k: 'hat', i: 21 } },
  21: { data: 50 },
  22: { cash: 1050 },
  23: { cards: 5 },
  24: { data: 50 },
  25: iron,
  26: { cash: 1100 },
  27: { cards: 5 },
  28: { data: 55 },
  29: { cash: 1150 },
  30: { ...both, mark: 'slot' },
  31: { cards: 6 },
  32: { data: 60 },
  33: { cash: 1200 },
  34: { cards: 6 },
  35: iron,
  36: { data: 60 },
  37: { cash: 1250 },
  38: { cards: 6 },
  39: { data: 65 },
  40: { ...both, mark: 'gear' },
  41: { cash: 1300 },
  42: { cards: 7 },
  43: { data: 70 },
  44: { cash: 1350 },
  45: iron,
  46: { cards: 7 },
  47: { data: 70 },
  48: { cash: 1400 },
  49: { cards: 7 },
  50: { ...both, look: { k: 'paint', i: 22 } },
  51: { data: 75 },
  52: { cash: 1450 },
  53: { cards: 8 },
  54: { data: 80 },
  55: iron,
  56: { cash: 1500 },
  57: { cards: 8 },
  58: { data: 80 },
  59: { cash: 1500 },
  60: { ...both, look: { k: 'hat', i: 22 }, mark: 'title' },
};
/** Past them, ten levels over and over. */
const LOOP = ['cash', 'cards', 'data', 'cash', 'iron', 'cards', 'data', 'cash', 'cards', 'both'] as const;

/** §3.3.203, §3.3.212: the levels that give a paint on top of theirs, and the first one's index in src/wardrobe.ts. They stand
 *  where nothing else is new within the hour; the second lot fills in what the first left bare. A level added goes at
 *  the end, whatever its number: the paints before it keep their places. */
const PAINT_FROM = 37;
const PAINT_AT = [
  25, 28, 31, 33, 35, 37, 39, 41, 43, 45, 47, 49, 51, 52, 53, 54, 55, 57, 58, 59, 97, 103, 105, 108, 111, 113, 117, 120,
  123, 125, 126, 129, 131, 26, 27, 29, 32, 34, 36, 38, 42, 44, 46, 48, 56, 63, 65, 66, 67, 68, 69, 70, 72, 74, 81, 88,
  93, 62, 71, 73, 78, 84, 91, 95, 100, 133, 136, 138, 140, 142, 61, 64, 145, 147, 150, 153, 156, 159, 162, 164, 167,
  170, 172, 176, 180, 184, 188, 192, 196, 200, 204, 208,
];
/** No look stands past this level. */
export const LAST_LOOK = Math.max(...PAINT_AT);

/** What reaching level `n` gives, at licence class `cls` (cash goes by the class anyway). */
export function giftAt(n: number, cls: number): Gift {
  const g = plainAt(n, cls);
  const i = PAINT_AT.indexOf(n);
  return i < 0 ? g : { ...g, look: { k: 'paint', i: PAINT_FROM + i } };
}
function plainAt(n: number, cls: number): Gift {
  const own = ROAD[n];
  if (own || n < 2) return own ?? {};
  const k = LOOP[(n - TITLE_AT - 1) % LOOP.length];
  if (k === 'iron') return iron;
  if (k === 'both') return both;
  if (k === 'cash') return { cash: 1500 };
  return k === 'cards' ? { cards: 8 + 2 * cls } : { data: Math.round(80 * (1 + cls / 2)) };
}

/** Half a race's xp for each race run before the lab, a whole one for those run while its door was still shut. */
export const BACK = { before: 50, since: 100 } as const;
