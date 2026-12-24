// G06: what the mod bay's page says about one thing: every number now and after the next star, taken from the same
// `addOf` the race is given (facts.test.ts holds them to the block), its price, and what stands in the way.

import type { Save } from '../../meta';
import type { ArmFx } from '../../sim/arms';
import type { Perk } from '../../sim/ladder';
import { type CardId, coreOf } from '../core/state';
import { addOf, canPlate, costOf, inUse, owned, plateCash, raisable } from './rules';
import { MOST_PLATES, MOST_STARS, platesOf, STAR_CARDS, starsOf } from './stars';
import { ARM_STARS } from './arms';
import { isRide, numberOf, PLATE, RIDES, SECOND, TRAIT, WEAPONS } from './table';

export const LINES = ['packed', 'defence', 'top', 'steer', 'accel'] as const;
export type LineKey = (typeof LINES)[number];

/** One number: `now`, and `after` with the next star or plate (null: it does nothing for this one). Top speed in thousandths of a m/s, the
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

/** A weapon's star that does more than attack (G17): `n` in the units the page shows. */
export interface Extra {
  star: number;
  fx: ArmFx;
  n: number;
  has: boolean;
}

/** The sim's units as the player reads them: seconds, metres, percent, or a count as it is. */
const UNIT: Partial<Record<ArmFx, number>> = {
  stun: 1 / 30,
  blind: 1 / 30,
  reach: 1e-3,
  range: 1e-3,
  uses: 1,
  last: 1,
  sweep: 1,
  keep: 1,
};

function extrasOf(id: CardId, stars: number): Extra[] {
  const kind = isRide(id) ? undefined : WEAPONS[numberOf(id)]?.kind;
  if (!kind) return [];
  return ARM_STARS[kind].flatMap((fx, i) =>
    (Object.keys(fx) as ArmFx[]).map((k) => {
      const star = i ? SECOND : TRAIT;
      return { star, fx: k, n: (fx[k] ?? 0) * (UNIT[k] ?? 0.1), has: stars >= star };
    }),
  );
}

export interface Facts {
  id: CardId;
  stars: number;
  /** Plates past the sixth star (G22). */
  plates: number;
  owned: boolean;
  /** The next race takes it. */
  used: boolean;
  lines: Line[];
  traits: Trait[];
  extras: Extra[];
  /** Cards in hand, and what the next star or plate asks for (0: there is none). */
  have: number;
  need: number;
  /** Cash of it. */
  cash: number;
  /** It can be bought now. */
  can: boolean;
}

export function factsOf(save: Save, id: CardId): Facts {
  const stars = starsOf(save, id);
  const more = stars < MOST_STARS;
  const plates = platesOf(save, id);
  const plate = !more && plates < MOST_PLATES;
  // a number the next star raises is a number to show with six, though a plate leaves it alone
  const [now, after] = [addOf(id, stars, plates), more ? addOf(id, stars + 1) : addOf(id, stars, plates + 1)];
  const r = isRide(id) ? RIDES[numberOf(id)] : undefined;
  return {
    id,
    stars,
    plates,
    owned: owned(save, id),
    used: inUse(save).includes(id),
    lines: LINES.filter((k) => after[k]).map((key) => ({
      key,
      now: now[key] ?? 0,
      after: (after[key] ?? 0) > (now[key] ?? 0) && (more || plate) ? (after[key] ?? 0) : null,
    })),
    traits: r
      ? [
          { star: TRAIT, perk: r.perk, more: r.more, has: stars >= TRAIT },
          { star: SECOND, perk: r.second, more: 0, has: stars >= SECOND },
        ]
      : [],
    extras: extrasOf(id, stars),
    have: coreOf(save).cards[id] ?? 0,
    need: more ? STAR_CARDS[stars - 1] : plate ? PLATE.cards : 0,
    cash: more ? (costOf(id, stars + 1).cash ?? 0) : plate ? plateCash(save, plates + 1) : 0,
    can: raisable(save, id) || canPlate(save, id),
  };
}

/** What the page opens on: something that can be raised, what is in use first; else the ride in use. */
export function firstOf(save: Save, ids: readonly CardId[]): CardId {
  const use = inUse(save);
  const first = [...use, ...ids].find((id) => raisable(save, id) || canPlate(save, id)) ?? use[0];
  return ids.includes(first) ? first : ids[0];
}
