// G06: what the mod bay's page says about one thing: every number now and after the next star, taken from the same
// `addOf` the race is given (facts.test.ts holds them to the block), its price, and what stands in the way.

import type { Save } from '../../meta';
import type { Perk } from '../../sim/ladder';
import { type CardId, coreOf } from '../core/state';
import { addOf, costOf, inUse, owned, raisable } from './rules';
import { MOST_STARS, STAR_CARDS, starsOf } from './stars';
import { isRide, numberOf, RIDES, SECOND, TRAIT } from './table';

export const LINES = ['attack', 'defence', 'top', 'steer', 'accel'] as const;
export type LineKey = (typeof LINES)[number];

/** One number: `now`, and `after` with the next star (null: there is none). Top speed in thousandths of a m/s, the
 *  rest permille over the bare ride. */
export interface Line {
  key: LineKey;
  now: number;
  after: number | null;
}

/** A star that does more than numbers: the ride's own knack made stronger by `more` permille, or a second one. */
export interface Trait {
  star: number;
  perk: Perk;
  /** 0: it is a second knack. */
  more: number;
  has: boolean;
}

export interface Facts {
  id: CardId;
  stars: number;
  owned: boolean;
  /** The next race takes it. */
  used: boolean;
  lines: Line[];
  traits: Trait[];
  /** Cards in hand, and what the next star asks for (0: six stars). */
  have: number;
  need: number;
  /** Cash of the next star, 0 with six. */
  cash: number;
  /** It can be raised now. */
  can: boolean;
}

export function factsOf(save: Save, id: CardId): Facts {
  const stars = starsOf(save, id);
  const more = stars < MOST_STARS;
  const [now, after] = [addOf(id, stars), addOf(id, stars + 1)];
  const r = isRide(id) ? RIDES[numberOf(id)] : undefined;
  return {
    id,
    stars,
    owned: owned(save, id),
    used: inUse(save).includes(id),
    lines: LINES.filter((k) => after[k]).map((key) => ({
      key,
      now: now[key] ?? 0,
      after: more ? (after[key] ?? 0) : null,
    })),
    traits: r
      ? [
          { star: TRAIT, perk: r.perk, more: r.more, has: stars >= TRAIT },
          { star: SECOND, perk: r.second, more: 0, has: stars >= SECOND },
        ]
      : [],
    have: coreOf(save).cards[id] ?? 0,
    need: more ? STAR_CARDS[stars - 1] : 0,
    cash: more ? (costOf(id, stars + 1).cash ?? 0) : 0,
    can: raisable(save, id),
  };
}

/** What the page opens on: something that can be raised, what is in use first; else the ride in use. */
export function firstOf(save: Save, ids: readonly CardId[]): CardId {
  const use = inUse(save);
  const first = [...use, ...ids].find((id) => raisable(save, id)) ?? use[0];
  return ids.includes(first) ? first : ids[0];
}
