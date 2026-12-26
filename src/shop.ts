// What the results screen sells besides upgrades and rides: paint jobs and hats for the player's dummy (looks
// only, bought once and kept) and a weapon carried into the next race (bought per race, gone when it pays out).

import type { Save } from './meta';
import * as C from './sim/config';
import * as L from './sim/ladder';
import { rebornPay } from './career';

export interface Paint {
  /** The dummy, the ride's paint and the target marks on the chest and head. */
  body: number;
  ride: number;
  mark: number;
  price: number;
  /** S13: given, not sold -- the promotion (G10, src/rebirth.ts) this paint comes with. Names: late keys. */
  reborn?: number;
}

/**
 * Index 0 is the stock paint every save starts with. Names are i18n keys `paint0`..
 *
 * 3.3.79: priced in show money (`save.show`), not cash -- see `wear` below for why. A career that never
 * plays to the crowd takes about $41k into that purse, so the whole wardrobe ($61,700) is out of reach on
 * race pay alone and the two trophies are what a showman has over a racer.
 */
export const PAINTS: Paint[] = [
  { body: C.PLAYER_BODY, ride: C.PLAYER_RIDE, mark: 0xf4d23c, price: 0 },
  { body: 0xd83a2e, ride: 0xf2f2f2, mark: 0xffd23c, price: 400 },
  { body: 0x7fd6b4, ride: 0x2b2b33, mark: 0xff6fa8, price: 900 },
  { body: 0x3c3f58, ride: 0xe0602a, mark: 0x5fe0ff, price: 1600 },
  { body: 0xff8fc8, ride: 0x7a3cff, mark: 0xffffff, price: 5000 },
  { body: 0xd9b45a, ride: 0x1c1c22, mark: 0xe23b3b, price: 20000 },
  // S13: one for each of the first four promotions, and only for them
  { body: 0xf0efe9, ride: 0x141414, mark: 0xff3b30, price: 0, reborn: 1 },
  { body: 0x1fb5a8, ride: 0xf7c948, mark: 0x10201f, price: 0, reborn: 2 },
  { body: 0x2a1840, ride: 0x9cff3c, mark: 0xff4fd8, price: 0, reborn: 3 },
  { body: 0x9ff2d0, ride: 0xd4af37, mark: 0x1b1b1b, price: 0, reborn: 4 },
];

/**
 * Hats for the dummy (looks only, they wobble), bought once and kept. 0 is bare-headed. Names: `hat0`..
 * S14: these lists are the first screen's; src/wardrobe.ts (lazy) pushes the rest onto them -- 13 more
 * hats, 5 more paints and the back items -- before anything that draws them is built.
 */
export const HATS: string[] = ['none', 'cap', 'party', 'top', 'cowboy', 'viking', 'cone'];
export type Hat = string;
export const HAT_PRICE = [0, 300, 600, 1100, 2800, 7000, 22000];
/** S14: the third kind, worn on the back. 0 is nothing; the rest come from src/wardrobe.ts. */
export const BACKS: string[] = ['none'];
export const BACK_PRICE = [0];

/**
 * The season (`save.tier`) each paint and hat goes on sale in. Once the upgrades are capped the later seasons
 * paid far more than their one ride cost (scripts/career.ts ended Legend $60–170k up with nothing to buy), and
 * every paint and hat was affordable by the middle of Pro; these give Pro and Legend something to save for.
 *
 * The gate alone was not enough. A Legend race pays 10.8x a Rookie one, so the shop still ran dry around race
 * 95 of ~145 and the last fifty races earned ~$330k with nothing on sale (see 3.3.25). The two tier-2 goods
 * and the last ride carry that whole season now: they are priced off what Legend actually pays, not off what
 * the Pro-era goods cost.
 *
 * 3.3.33: priced off what Legend actually pays, not what it looked like it might. At $110k and $120k the two
 * tier-2 goods were never bought in any run of scripts/career.ts -- a career ends around $60-100k spare, so
 * the collector's goal was not a long save, it was unreachable. They now land inside the last season.
 *
 * 3.3.79: and then they were never bought anyway, at any price, because cash has somewhere better to be
 * every single race (the tune-up). The gate stays -- it is what spaces the wardrobe over the seasons -- but
 * the money is the show purse now, which nothing else can spend.
 */
export const PAINT_TIER = [0, 0, 0, 0, 1, 2, 0, 0, 0, 0];
export const HAT_TIER = [0, 0, 0, 0, 1, 1, 2];
/** S14: never on sale -- given by the weekly tasks, the book or an achievement (src/wardrobe.ts). */
export const BACK_TIER = [0];
export const NOT_SOLD = 99;

/** What the wardrobe rules read of a save. */
export type WearSave = Pick<Save, 'paint' | 'hat' | 'back'>;
/** The paint on the ride; the first one while the list is not all here yet (src/wardrobeMore.ts). */
export const paintOf = (save: WearSave): Paint => PAINTS[save.paint.cur] ?? PAINTS[0];
export type PaintState = 'on' | 'owned' | 'buy' | 'locked';
export type Wardrobe = 'paint' | 'hat' | 'back';
export const wearPrice = (k: Wardrobe, i: number) =>
  k === 'paint' ? PAINTS[i].price : (k === 'hat' ? HAT_PRICE : BACK_PRICE)[i];
/** The season paint, hat or back item `i` goes on sale in (NOT_SOLD: never). */
export const wearTier = (k: Wardrobe, i: number) =>
  (k === 'paint' ? PAINT_TIER : k === 'hat' ? HAT_TIER : BACK_TIER)[i];

export function wearState(save: Save, k: Wardrobe, i: number): PaintState {
  if (save[k].cur === i) return 'on';
  if (save[k].owned.includes(i)) return 'owned';
  const r = k === 'paint' ? PAINTS[i].reborn : undefined;
  if (r) return save.reborn >= r ? 'owned' : 'locked';
  return save.tier >= wearTier(k, i) ? 'buy' : 'locked';
}
/**
 * Buy (if need be, and affordable) and wear paint or hat `i`. Paid out of the show purse (`save.show`),
 * which only the looks tab can spend: 3.3.79's answer to a wardrobe that no probe career ever bought a
 * thing from. Against a tune-up that is worth a place next race, a paint job never wins an argument about
 * cash, so it stopped having that argument -- showing off pays for it instead (src/career.ts settleRace).
 */
export function wear(save: Save, k: Wardrobe, i: number): boolean {
  if (!Number.isInteger(i) || i < 0 || i >= (k === 'paint' ? PAINTS : k === 'hat' ? HATS : BACKS).length) return false;
  const st = wearState(save, k, i);
  if (st === 'locked') return false;
  if (st === 'buy') {
    if (save.show < wearPrice(k, i)) return false;
    save.show -= wearPrice(k, i);
    save[k].owned.push(i);
  }
  save[k].cur = i;
  return true;
}
export const choosePaint = (save: Save, i: number) => wear(save, 'paint', i);
export const chooseHat = (save: Save, i: number) => wear(save, 'hat', i);

/** A weapon to start the next race with: bought per race, gone when the race is. Price at the first rung. */
export const CARRY: Record<C.WeaponKind, number> = {
  pan: 60,
  bat: 100,
  oil: 80,
  // §3.3.110
  noodle: 70,
  chicken: 40,
  cone: 50,
  foam: 90,
  // G17: a licence class opens each (src/sim/arms.ts)
  plunger: 80,
  baguette: 90,
  hammer: 100,
  mop: 110,
  sign: 130,
};

/** Whether the player's licence class has `k` on sale (G17). */
export const armOpen = (save: Save, k: C.WeaponKind): boolean => (C.WEAPON[k].cls ?? 0) <= save.reborn;

/** G04: times `k` may still be brought along for nothing, as the dummy's level gives them (src/lab/archive/):
 *  a weapon is hired by the race, so a level pays the hire and never makes it the player's. Read straight off
 *  the save, whatever it holds, because the archive's own chunk is not on the first screen. */
export function freeCarry(save: Save, k: C.WeaponKind): number {
  const free = (save.lab?.archive as { free?: Record<string, unknown> } | undefined)?.free?.[k];
  return typeof free === 'number' && free >= 1 && free < 1e6 ? Math.floor(free) : 0;
}

/**
 * 3.3.45: the price used to be the full purse multiplier, so a bat went from $100 to $1080 across the
 * career. What a race actually pays does not follow the purse -- the field gets harder at the same rate it
 * gets richer, so a capped player takes $1292 at the first rung and $2471 at the last, x1.9 against the
 * purse's x10.8. A top-rung bat was 44% of a race for one extra knockdown. `purse ** CARRY_CURVE` tracks
 * that x1.9 instead, holding the weapon at about 8% of a race's take all career.
 * T07 (§3.3.127): on the pit's and the tune-up's scale now (purse ** 0.45 times the class's pay), so a
 * weapon costs the same share of a race after a promotion as before it; at 0.3 and with no class in it, a
 * class-A bat was half the price, in race money, it was the first time round.
 */
export const CARRY_CURVE = 0.45;

export const carryPrice = (save: Save, k: C.WeaponKind): number => (freeCarry(save, k) > 0 ? 0 : fullPrice(save, k));
const fullPrice = (save: Save, k: C.WeaponKind): number =>
  Math.round(
    (CARRY[k] * L.stage(save.div, save.tier, save.endless).prize ** CARRY_CURVE * rebornPay(save.reborn)) / 10,
  ) * 10;

/** Buy a weapon for the next race: one at a time, so not while one is already bought. */
export function buyCarry(save: Save, k: C.WeaponKind): boolean {
  const p = carryPrice(save, k);
  if (save.carry !== null || save.cash < p || !armOpen(save, k)) return false;
  save.cash -= p;
  const left = freeCarry(save, k);
  if (left > 0) (save.lab.archive as { free: Record<string, number> }).free[k] = left - 1;
  save.carry = k;
  return true;
}
