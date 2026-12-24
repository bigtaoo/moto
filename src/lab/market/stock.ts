// G15: what is on the six stalls. The save's seed and the day decide it, and it is written down when the player
// comes in, so a race run or a ride bought meanwhile changes nothing on the stalls. Only what the player can use
// is sold: cards that still have a star to go to (or a plate, once none has), gear once its department is open, a look not owned yet.

import { gameNow, HEAL_DAYS } from '../../clock';
import type { Save } from '../../meta';
import { dayOf } from '../../metrics';
import { wearTier } from '../../shop';
import { count as looks, owns, source, type Look } from '../../wardrobe';
import { WEAPONS } from '../box/bay';
import { mates, pool, rideCard } from '../box/draw';
import { isCard } from '../core/cards';
import { classOf } from '../core/price';
import { type Lab, lab } from '../core/run';
import { type CardId, count, isRec } from '../core/state';
import { pack, roll, unpack } from '../gear/piece';
import { plated, room } from '../mods/stars';
import { FREE, FREE_AT, LOT, SPARE_DAYS, type Stall, STALLS } from './table';

/** What lies on a stall. `cash` is only ever on the free one. */
export type Good =
  | { k: 'cards'; id: CardId; n: number }
  | { k: 'gear'; g: number }
  | { k: 'iron' }
  | { k: 'look'; w: Look['k']; i: number }
  | { k: 'cash' };

/** The market as the save has it: `save.lab.market`. */
export interface Stock {
  seed: number;
  /** The day these goods are of (days since 1970). */
  day: number;
  goods: Good[];
  /** Stalls sold or taken, by number. */
  sold: number[];
  /** Times they were drawn again today, and how many of those were paid for with money. */
  draws: number;
  paid: number;
  /** Days of new goods so far, and the races on record when the first came: what `SPARE_DAYS` counts. */
  days: number;
  from: number;
}

/** Numbers in [0, 1) for one stall of one draw (mulberry32, as the crates' are). */
function rolls(seed: number, no: number): () => number {
  let a = (seed ^ Math.imul(no + 1, 0x9e3779b1)) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const KINDS: readonly Look['k'][] = ['paint', 'hat', 'back'];

/** Whose cards can be sold now, `n` of them at once: everything the crates hold cards of, and the crew. */
function cardsFor(save: Save, n: number, now: number, l: Lab): CardId[] {
  if (!l.open(save, 'mods', now)) return [];
  return [...pool(save), ...mates(save, now, l)].filter((id) => room(save, id) >= n);
}

/** What can be plated instead, once no star anywhere is left for a stall (§3.3.206): the ride in use, then the weapon
 *  carried, for a plate works on nothing else; past those two whatever there is. As a crate's cards (box/draw.ts). */
function platesFor(save: Save, now: number, l: Lab): { first: CardId[]; all: CardId[] } {
  const all = l.open(save, 'mods', now) ? pool(save).filter(plated) : [];
  const arm: CardId[] = save.carry ? [`w${WEAPONS.indexOf(save.carry)}`] : [];
  return { first: [rideCard(save), ...arm].filter((id) => all.includes(id)), all };
}

/** The looks the garage would sell by now and the player has not got. */
const looksFor = (save: Save): Look[] =>
  KINDS.flatMap((k) =>
    Array.from({ length: looks(k) }, (_, i): Look => ({ k, i })).filter(
      (x) => x.i > 0 && source(k, x.i) === 'shop' && wearTier(k, x.i) <= save.tier && !owns(save, x),
    ),
  );

/** What stands in for a kind there is nothing of. Everything ends at the crate, which is always to be had. */
const ELSE: Record<Exclude<Stall, 'free'>, readonly Exclude<Stall, 'free'>[]> = {
  cards: ['cards', 'gear', 'iron'],
  gear: ['gear', 'cards', 'iron'],
  iron: ['iron'],
  look: ['look', 'gear', 'cards', 'iron'],
};

/** The goods of draw `no`: `kept` stays where it is, the rest is drawn. No two stalls have the same one's cards. */
function draw(save: Save, seed: number, no: number, kept: readonly (Good | null)[], now: number, l: Lab): Good[] {
  const out = [...kept];
  const pick = <T>(of: readonly T[], roll01: () => number): T => of[Math.floor(roll01() * of.length)];
  const cards = (n: number, rng: () => number): Good | null => {
    const used = out.flatMap((g) => (g?.k === 'cards' ? [g.id] : []));
    const free = (ids: CardId[]): CardId[] => ids.filter((id) => !used.includes(id));
    const open = free(cardsFor(save, n, now, l));
    if (open.length) return { k: 'cards', id: pick(open, rng), n };
    const plates = platesFor(save, now, l);
    const id = free(plates.first)[0] ?? pick(free(plates.all), rng);
    return id ? { k: 'cards', id, n } : null;
  };
  STALLS.forEach((stall, i) => {
    if (out[i]) return;
    const rng = rolls(seed, no * STALLS.length + i);
    if (stall === 'free') {
      out[i] = cards(FREE, rng) ?? { k: 'cash' };
      return;
    }
    for (const kind of ELSE[stall]) {
      let good: Good | null = { k: 'iron' };
      if (kind === 'cards') good = cards(LOT, rng);
      if (kind === 'gear') good = l.open(save, 'gear', now) ? { k: 'gear', g: pack(roll(classOf(save), rng)) } : null;
      if (kind === 'look') {
        const open = looksFor(save);
        const x = open.length ? pick(open, rng) : null;
        good = x && { k: 'look', w: x.k, i: x.i };
      }
      if (good) {
        out[i] = good;
        return;
      }
    }
  });
  return out as Good[];
}

/** A good as a save may hold it on stall `i`, or null. */
function goodOf(v: unknown, i: number): Good | null {
  if (!isRec(v)) return null;
  const n = i === FREE_AT ? FREE : LOT;
  if (v.k === 'cards' && isCard(v.id)) return { k: 'cards', id: v.id, n };
  if (i === FREE_AT) return v.k === 'cash' ? { k: 'cash' } : null;
  if (v.k === 'gear' && unpack(v.g)) return { k: 'gear', g: v.g as number };
  if (v.k === 'iron') return { k: 'iron' };
  const w = KINDS.find((k) => k === v.w);
  const x = count(v.i);
  if (v.k === 'look' && w && x && x < looks(w)) return { k: 'look', w, i: x };
  return null;
}

/** Whether a good not sold yet can still be: the star may have filled up since, the look been bought elsewhere.
 *  `others`: whose cards lie on the other stalls. Cards for a plate stay only while no star takes a lot of them. */
function sells(save: Save, g: Good, others: readonly CardId[], now: number, l: Lab): boolean {
  if (g.k === 'cards') {
    const open = cardsFor(save, g.n, now, l);
    if (open.includes(g.id)) return true;
    return open.every((id) => others.includes(id)) && platesFor(save, now, l).all.includes(g.id);
  }
  if (g.k === 'gear') return l.open(save, 'gear', now);
  if (g.k === 'look') return !owns(save, { k: g.w, i: g.i });
  return true;
}

/** Which draw this is: its own for every day and every time that day. */
const drawNo = (s: Pick<Stock, 'day' | 'draws'>): number => s.day * 64 + (s.draws % 64);

/** The market now: today's goods, new ones if the last were another day's. Pure; `visit` writes it down. */
export function stockAt(save: Save, now = gameNow(), l: Lab = lab): Stock {
  const r = isRec(save.lab.market) ? save.lab.market : {};
  const seed = count(r.seed) ?? 0;
  const from = Math.min(count(r.from) ?? save.races, save.races);
  const days = count(r.days) ?? 0;
  const was = count(r.day);
  const today = dayOf(now);
  // the day's own, or a day the clock was put back from; past HEAL_DAYS the day seen was the wrong one (clock.ts)
  const same = was !== null && was >= today && was - today <= HEAL_DAYS;
  if (was === null || (!same && days < SPARE_DAYS + save.races - from)) {
    const s: Stock = { seed, day: today, goods: [], sold: [], draws: 0, paid: 0, days: days + 1, from };
    return { ...s, goods: draw(save, seed, drawNo(s), [], now, l) };
  }
  const sold = Array.isArray(r.sold) ? STALLS.map((_, i) => i).filter((i) => (r.sold as unknown[]).includes(i)) : [];
  const s: Stock = {
    seed,
    day: was,
    goods: [],
    sold,
    draws: count(r.draws) ?? 0,
    paid: count(r.paid) ?? 0,
    days,
    from,
  };
  const had = Array.isArray(r.goods) ? r.goods : [];
  const read = STALLS.map((_, i) => goodOf(had[i], i));
  const kept = read.map((g, i) => {
    const others = read.flatMap((x, j) => (x?.k === 'cards' && j !== i ? [x.id] : []));
    return g && (sold.includes(i) || sells(save, g, others, now, l)) ? g : null;
  });
  return { ...s, goods: draw(save, seed, drawNo(s), kept, now, l) };
}

/** Whether the goods stay past their day: no new ones until a race is run (`SPARE_DAYS`). */
export const held = (s: Stock, now = gameNow()): boolean => s.day !== dayOf(now);

/** The five that cost money drawn again, sold or not. What was free stays as it is. */
export function redrawn(save: Save, s: Stock, now: number, l: Lab): Stock {
  const next = { ...s, draws: s.draws + 1, sold: s.sold.filter((i) => i === FREE_AT) };
  const kept = STALLS.map((_, i) => (i === FREE_AT ? s.goods[i] : null));
  return { ...next, goods: draw(save, s.seed, drawNo(next), kept, now, l) };
}
