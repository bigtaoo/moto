// P12: how likely each thing in a crate is, worked out from the rules ./draw.ts goes by and never written down: the
// amounts are its own `base`, whose cards from its `dealt`, the gear's quality from the drops' (../gear/piece.ts).
// ./odds.test.ts opens some thousands of crates and counts.

import type { Save } from '../../meta';
import { classOf } from '../core/price';
import type { BoxKind, CardId } from '../core/state';
import { chances } from '../gear/piece';
import type { Bay } from './bay';
import { base, dealt, dryAfter, type Env, rideCard, takes } from './draw';
import { GEAR, MINE, PITY } from './table';

/** An amount, and how likely a crate is to have it. */
export interface Part {
  n: number;
  p: number;
}
export interface Odds {
  cards: Part | null;
  cash: Part;
  data: Part;
  /** Half of each in one, while cards have nowhere to go. */
  mix: { cash: number; data: number } | null;
  /** So many pieces, all alike. */
  gear: (Part & { q: { q: number; p: number }[] }) | null;
}

/** The bay as the next crate finds it: the one on the bench has been emptied. */
const next = (save: Save, b: Bay): Bay => (b.out ? { ...b, no: b.no + 1, dry: dryAfter(save, b, b.out) } : b);

/** What a crate of `kind` has in it, now. */
export function oddsOf(save: Save, b: Bay, kind: BoxKind, env: Env): Odds {
  const things = base(save, b, kind, env);
  const of = (is: string) => things.find((t) => t.is === is);
  const [cards, mix] = [of('cards'), of('mix')];
  const gear = env.gear && GEAR[kind] ? { n: GEAR[kind], p: 1, q: chances(classOf(save)) } : null;
  // gear takes the place of the cash or of the data, each as often as the other
  const p = gear ? 0.5 : 1;
  return {
    cards: cards ? { n: cards.n ?? 0, p: 1 } : null,
    cash: { n: of('cash')?.cash ?? 0, p },
    data: { n: of('data')?.data ?? 0, p },
    mix: mix ? { cash: mix.cash, data: mix.data } : null,
    gear,
  };
}

/** Whose cards the next crate of `kind` has, the likeliest first; they add up to 1. */
export function whoseOdds(save: Save, b: Bay, kind: BoxKind, env: Env): { id: CardId; p: number }[] {
  const { owed, mine, open } = dealt(save, next(save, b), kind, env.crew ?? []);
  if (owed) return [{ id: owed, p: 1 }];
  const by = new Map<CardId, number>();
  const add = (id: CardId, p: number): void => void by.set(id, (by.get(id) ?? 0) + p);
  for (const id of mine) {
    const own = takes(save, id) ? MINE : 0;
    if (own) add(id, own / mine.length);
    // not dealt to what is in use: to anybody who can take them, or, when nobody can, to it after all
    const rest = (1 - own) / mine.length;
    if (open.length) for (const o of open) add(o, rest / open.length);
    else add(id, rest);
  }
  return [...by].map(([id, p]) => ({ id, p })).sort((x, y) => y.p - x.p);
}

/** In how many cardboard crates at the latest the ride in use has its cards; null when it needs none. */
export function owedIn(save: Save, b: Bay, env: Env): number | null {
  if (!env.cards || !takes(save, rideCard(save))) return null;
  const { no, dry } = next(save, b);
  return no === 0 ? 1 : Math.max(1, PITY - dry);
}
