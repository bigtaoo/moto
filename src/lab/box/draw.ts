// G05: what is in a crate. The save's seed and the crate's number decide it, so a page left and opened again, or
// a tab reloaded, shows the same three things. Cards come only for what can take them: the rides owned and the
// next one to unlock, the weapons, and whoever is in the crew, each until it has all the cards its sixth star needs.
// Once every one of them has, the cards are for the ride or the weapon in use, to be plated with (G22).

import { armsShown, rideShown } from '../../garageRules';
import type { Save } from '../../meta';
import { VEHICLES } from '../../sim/ladder';
import { type Lab, lab } from '../core/run';
import { classOf, price } from '../core/price';
import type { BoxKind, CardId } from '../core/state';
import type { Purse } from '../core/wallet';
import { memberOf } from '../crew/record';
import { cardOf, CREW } from '../crew/table';
import { pack, roll } from '../gear/piece';
import { plated, room } from '../mods/stars';
import { type Bay, type Thing, WEAPONS } from './bay';
import { CARDS, CASH, DATA, GEAR, MINE, PITY, SPARE } from './table';

/** What the rest of the lab has to say about a crate. */
export interface Env {
  /** The mod bay is built and open: cards have somewhere to go. */
  cards: boolean;
  /** Cards more in each. */
  extra: number;
  /** G12: the gear store is open: an iron crate or a safe has gear in it. */
  gear?: boolean;
  /** R11: the cards of those in the crew, once it is open. */
  crew?: readonly CardId[];
}
/** The cards of everyone in the crew; none while the crew is shut. */
export const mates = (save: Save, now: number, l: Lab = lab): CardId[] =>
  l.open(save, 'crew', now) ? CREW.filter((id) => memberOf(save, id)).map(cardOf) : [];
export const envOf = (save: Save, now: number, l: Lab = lab): Env => ({
  cards: l.open(save, 'mods', now),
  extra: Math.max(0, Math.round(l.sum(save, now).boxCards)),
  gear: l.open(save, 'gear', now),
  crew: mates(save, now, l),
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

/** Every ride and weapon cards can be for now, full or not. */
export function pool(save: Save): CardId[] {
  // G17: a licence class' ride once the garage has a card for it
  const next = VEHICLES.findIndex((_, v) => !save.garage.owned.includes(v) && rideShown(save, v));
  const rides = VEHICLES.flatMap((_, v): CardId[] => (v === next || save.garage.owned.includes(v) ? [`r${v}`] : []));
  return [...rides, ...WEAPONS.slice(0, armsShown(save)).map((_, i): CardId => `w${i}`)];
}

/** Whose cards crate `b.no` has. What has a star to go to comes first, all of it: a plate waits until nothing has. */
function whose(save: Save, b: Bay, kind: BoxKind, crew: readonly CardId[]): CardId {
  const roll = rolls(b.seed, b.no);
  const [chance, half, any] = [roll(), roll(), roll()]; // all three each time, so none shifts another
  const takes = (id: CardId): boolean => room(save, id) > 0;
  const ride = rideCard(save);
  // owed until the ride in use can take them
  if (kind === 'paper' && b.dry >= PITY - 1 && takes(ride)) return ride;
  const arm = save.carry ?? b.arm;
  const w = arm ? WEAPONS.indexOf(arm) : -1;
  const mine: CardId = w >= 0 && half < 0.5 ? `w${w}` : ride;
  if (chance < MINE && takes(mine)) return mine;
  const open = [...pool(save), ...crew].filter(takes);
  return open.length ? open[Math.floor(any * open.length)] : mine;
}

/** The gear in crate `b.no`, and which of the cash (1) and the data (2) makes room for it. Its own numbers, so what
 *  the crate has besides stays what it was. */
function gearIn(save: Save, b: Bay, kind: BoxKind): { t: Thing; at: number } {
  const rng = rolls(b.seed ^ 0x5ea1, b.no);
  const at = rng() < 0.5 ? 1 : 2;
  return { t: { is: 'gear', cash: 0, data: 0, g: pack(roll(classOf(save), rng)), n: GEAR[kind] }, at };
}

/** The three things in the crate the bay has next, which is of `kind`. */
export function draw(save: Save, b: Bay, kind: BoxKind, env: Env): Thing[] {
  const things = base(save, b, kind, env);
  if (!env.gear || !GEAR[kind]) return things;
  const { t, at } = gearIn(save, b, kind);
  return things.map((x, i) => (i === at ? t : x));
}

function base(save: Save, b: Bay, kind: BoxKind, env: Env): Thing[] {
  const size = CARDS[kind] / CARDS.paper;
  const cash: Thing = { is: 'cash', cash: price(save, CASH * size), data: 0 };
  const data: Thing = { is: 'data', cash: 0, data: DATA * size };
  const half = (of: number): Thing => ({ is: 'mix', cash: Math.round(of / 2), data: Math.round(data.data / 2) });
  if (!env.cards) return [cash, data, half(cash.cash)];
  const n = CARDS[kind] + env.extra;
  const id = whose(save, b, kind, env.crew ?? []);
  return [{ is: 'cards', cash: 0, data: 0, id, n }, cash, data];
}

/** What taking `t` pays now, the gear packed. A crew mate's cards past the last star are cash (another crate, or a
 *  star, may have come first); a ride's or a weapon's are kept for its plates. */
export function worth(save: Save, t: Thing): Purse {
  if (t.g !== undefined) return { gear: Array.from({ length: t.n ?? 1 }, () => t.g as number) };
  if (!t.id || !t.n) return { cash: t.cash, data: t.data };
  const n = plated(t.id) ? t.n : Math.min(t.n, room(save, t.id));
  return { cash: t.cash + price(save, SPARE) * (t.n - n), data: t.data, cards: n ? { [t.id]: n } : {} };
}
