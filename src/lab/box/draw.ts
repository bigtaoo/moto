// G05: what is in a crate. The save's seed and the crate's number decide it, so a page left and opened again, or
// a tab reloaded, shows the same three things. Cards come only for what can take them: the rides owned and the
// next one to unlock, and the weapons, each until it has all the cards its sixth star needs.

import type { Save } from '../../meta';
import { VEHICLES } from '../../sim/ladder';
import { type Lab, lab } from '../core/run';
import { price } from '../core/price';
import type { BoxKind, CardId } from '../core/state';
import type { Purse } from '../core/wallet';
import { room } from '../mods/stars';
import { type Bay, type Thing, WEAPONS } from './bay';
import { CARDS, CASH, DATA, MINE, PITY, SPARE } from './table';

/** What the rest of the lab has to say about a crate. */
export interface Env {
  /** The mod bay is built and open: cards have somewhere to go. */
  cards: boolean;
  /** Cards more in each. */
  extra: number;
}
export const envOf = (save: Save, now: number, l: Lab = lab): Env => ({
  cards: l.open(save, 'mods', now),
  extra: Math.max(0, Math.round(l.sum(save, now).boxCards)),
});

/** Numbers in [0, 1) for crate `no` (mulberry32). */
function rolls(seed: number, no: number): () => number {
  let a = (seed ^ Math.imul(no + 1, 0x9e3779b1)) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const rideCard = (save: Save): CardId => `r${save.garage.cur}`;

/** Everything cards can be for now, full or not. */
export function pool(save: Save): CardId[] {
  const next = VEHICLES.findIndex((_, v) => !save.garage.owned.includes(v));
  const rides = VEHICLES.flatMap((_, v): CardId[] => (v === next || save.garage.owned.includes(v) ? [`r${v}`] : []));
  return [...rides, ...WEAPONS.map((_, i): CardId => `w${i}`)];
}

/** Whose cards crate `b.no` has, or null: everything is full. */
function whose(save: Save, b: Bay, kind: BoxKind): CardId | null {
  const roll = rolls(b.seed, b.no);
  const [chance, half, any] = [roll(), roll(), roll()]; // all three each time, so none shifts another
  const takes = (id: CardId): boolean => room(save, id) > 0;
  const ride = rideCard(save);
  // owed until the ride in use can take them
  if (kind === 'paper' && b.dry >= PITY - 1 && takes(ride)) return ride;
  if (chance < MINE) {
    const arm = save.carry ?? b.arm;
    const w = arm ? WEAPONS.indexOf(arm) : -1;
    const mine: CardId = w >= 0 && half < 0.5 ? `w${w}` : ride;
    if (takes(mine)) return mine;
  }
  const open = pool(save).filter(takes);
  return open.length ? open[Math.floor(any * open.length)] : null;
}

/** The three things in the crate the bay has next, which is of `kind`. */
export function draw(save: Save, b: Bay, kind: BoxKind, env: Env): Thing[] {
  const size = CARDS[kind] / CARDS.paper;
  const cash: Thing = { is: 'cash', cash: price(save, CASH * size), data: 0 };
  const data: Thing = { is: 'data', cash: 0, data: DATA * size };
  const half = (of: number): Thing => ({ is: 'mix', cash: Math.round(of / 2), data: Math.round(data.data / 2) });
  if (!env.cards) return [cash, data, half(cash.cash)];
  const n = CARDS[kind] + env.extra;
  const id = whose(save, b, kind);
  // nothing takes a card any more: what they are worth, and that is the cash
  if (!id) {
    const worth = price(save, SPARE) * n;
    return [{ is: 'cash', cash: worth, data: 0 }, data, half(worth)];
  }
  return [{ is: 'cards', cash: 0, data: 0, id, n }, cash, data];
}

/** What taking `t` pays now: cards past the last star are cash (another crate, or a star, may have come first). */
export function worth(save: Save, t: Thing): Purse {
  if (!t.id || !t.n) return { cash: t.cash, data: t.data };
  const n = Math.min(t.n, room(save, t.id));
  return { cash: t.cash + price(save, SPARE) * (t.n - n), data: t.data, cards: n ? { [t.id]: n } : {} };
}
