// G04: paying the levels out. Several at once -- an old career's back pay is thirty -- come as one parcel, so
// neither the results card nor the page ever lists the same thing twice. Money, cards, data and boxes go
// through the ledger; the rest is lent or worn, and is kept here until a cup race can take it.

import { armsShown } from '../../garageRules';
import type { Save } from '../../meta';
import { isOpen } from '../../opens';
import { WEAPON, type WeaponKind } from '../../sim/config';
import { give as own, LEVEL_HATS, type Look } from '../../wardrobe';
import type { LabSave } from '../core/dept';
import { classOf, price } from '../core/price';
import { BOX_KINDS, type BoxKind, type CardId, count, isRec, part } from '../core/state';
import { give } from '../core/wallet';
import { deal } from '../mods/deal';
import { levelOf } from './levels';
import { type Gift, giftAt, LAST_LOOK, TRIES } from './road';

/** What was paid, added up over the levels. */
export interface Loot {
  cash: number;
  data: number;
  cards: Partial<Record<CardId, number>>;
  boxes: Partial<Record<BoxKind, number>>;
  free: Partial<Record<WeaponKind, number>>;
  looks: Look[];
  cart: boolean;
  mate: number;
  marks: NonNullable<Gift['mark']>[];
}

/** Cards instead of a cart the player already has. */
const CART_CARDS = 2;
const CART = 1;
const ARMS = Object.keys(WEAPON) as WeaponKind[];
/** In what order free weapons are packed while the player cannot choose yet. */
const FREE: readonly WeaponKind[] = ['chicken', 'cone', 'pan'];

const rec = (save: LabSave) => part(save, 'archive');

/** The highest level paid. Gone or broken: every level reached has been, so a broken save gains nothing.
 *  `paid` says the same as `got` and is there for the version before X05, whose levels cost more: a race in it writes
 *  `got` down to the lower level it makes of the same xp, and those levels were paid again here (§3.3.266). */
export function paidTo(save: LabSave): number {
  const lv = levelOf(save);
  const { got, paid } = rec(save);
  const to = count(got);
  return to === null ? lv : Math.min(lv, Math.max(1, to, count(paid) ?? 0));
}
/** Levels reached and not paid yet. */
export const waiting = (save: LabSave): number => levelOf(save) - paidTo(save);

const bump = <K extends string>(at: Partial<Record<K, number>>, k: K, n: number): void => {
  at[k] = (at[k] ?? 0) + n;
};

/** `n` cards of level `lv`: the ride in use for the first two, then rides and weapons in turn. What has no star
 *  left to go to passes them on, and when nothing has they are for the ride's plates (§3.3.206). */
function cards(save: LabSave, lv: number, n: number, loot: Loot): void {
  const cur = `r${save.garage.cur}` as CardId;
  const open = armsShown(save); // G17: not the weapons of classes to come
  const arms = ARMS.slice(0, open).map((_, i) => `w${(lv + i) % open}` as CardId);
  const rides = [cur, ...save.garage.owned.map((i) => `r${i}` as CardId)];
  for (const [id, k] of deal(save, lv < 10 || lv % 2 ? [...rides, ...arms] : [...arms, ...rides], n, cur)) {
    give(save, { cards: { [id]: k } }, 'archive.level');
    bump(loot.cards, id, k);
  }
}
function cash(save: LabSave, base: number, loot: Loot): void {
  const n = price(save, base);
  give(save, { cash: n }, 'archive.level');
  loot.cash += n;
}

/** Whether the cart can still be tried: only while there is nothing but the scooter in the garage. */
export const wantsCart = (save: LabSave): boolean => save.garage.owned.every((i) => i === 0);

function one(save: LabSave, lv: number, loot: Loot): void {
  const r = rec(save);
  const g = giftAt(lv, classOf(save));
  if (g.cash) cash(save, g.cash, loot);
  if (g.data) {
    give(save, { data: g.data }, 'archive.level');
    loot.data += g.data;
  }
  if (g.cards) cards(save, lv, g.cards, loot);
  if (g.boxes) {
    give(save, { boxes: g.boxes }, 'archive.level');
    for (const k of BOX_KINDS) if (g.boxes[k]) bump(loot.boxes, k, g.boxes[k]);
  }
  if (g.free) {
    const free = isRec(r.free) ? r.free : {};
    free[g.free] = (count(free[g.free]) ?? 0) + TRIES;
    r.free = free;
    bump(loot.free, g.free, TRIES);
  }
  if (g.look && own(save, g.look)) {
    loot.looks.push(g.look);
    // the first hat goes on by itself, unless the player already wears one
    if (g.look.k === 'hat' && g.look.i === LEVEL_HATS[0] && save.hat.cur === 0) save.hat.cur = g.look.i;
  }
  if (g.cart) {
    if (wantsCart(save)) {
      r.cart = 1;
      loot.cart = true;
    } else cards(save, lv, CART_CARDS, loot);
  }
  if (g.mate) {
    r.mate = (count(r.mate) ?? 0) + g.mate;
    loot.mate += g.mate;
  }
  if (g.mark) loot.marks.push(g.mark);
}

/** Pay every level that waits. Null: none does. */
export function payAll(save: LabSave): Loot | null {
  const from = paidTo(save);
  const to = levelOf(save);
  const loot: Loot = {
    cash: 0,
    data: 0,
    cards: {},
    boxes: {},
    free: {},
    looks: [],
    cart: false,
    mate: 0,
    marks: [],
  };
  rec(save).got = to;
  rec(save).paid = to;
  for (let lv = from + 1; lv <= to; lv++) one(save, lv, loot);
  lend(save);
  return to > from ? loot : null;
}

/** Get what was lent ready for the next cup race. Called after every race and every parcel; where the place is
 *  taken already (a ride lent for an ad, a teammate paid for, a weapon bought) it waits for the race after. */
export function lend(save: LabSave): void {
  const r = rec(save);
  // a look put on a level that was paid already (§3.3.212) is the player's too, without a word: it is in the garage
  for (let lv = Math.min(paidTo(save), LAST_LOOK); lv > 1; lv--) {
    const { look } = giftAt(lv, 0);
    if (look) own(save, look);
  }
  if (count(r.cart)) {
    if (!wantsCart(save)) {
      // bought in the meantime: its cards instead, and nothing to say about it
      delete r.cart;
      give(save, { cards: { [`r${CART}`]: CART_CARDS } }, 'archive.level');
    } else if (typeof save.mon.trial !== 'number') {
      delete r.cart;
      save.mon.trial = CART;
    }
  }
  const mate = count(r.mate) ?? 0;
  if (mate && !save.pit.mate) {
    save.pit.mate = true;
    r.mate = mate - 1;
  }
  // until the garage's Looks tab opens there is nowhere to pick a weapon, so the next one is packed for them
  if (save.carry === null && !isOpen(save as Save, 'looks') && isRec(r.free)) {
    const free = r.free;
    const k = FREE.find((x) => count(free[x]));
    if (k) {
      free[k] = (count(free[k]) ?? 1) - 1;
      save.carry = k;
    }
  }
}
