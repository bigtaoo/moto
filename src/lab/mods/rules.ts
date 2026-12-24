// G06: the mod bay. A ride or a weapon goes from one star to six for cards and cash, and every star is a number in
// the race: a ride's while it is ridden, a weapon's while it is packed. The numbers are ./table.ts, the stars in
// the save ./stars.ts. Pure but for `raise`, which pays through the ledger.
//
// A weapon's stars count for any of its kind, picked up off the road too (design §5.3): the race is given every
// weapon with stars (`arms`, G17) and asks the one in the hand. Power goes by the packed one (`packed`).

import { event } from '../../funnel';
import { rideName } from '../../rideText';
import { wordsOf } from '../../i18n/lab';
import type { ModsKey } from '../../i18n/lab/mods/en.mods';
import type { Save } from '../../meta';
import type { RaceIn } from '../../raceOpts';
import type { Adds, ArmAdds, Rules, Step } from '../core/dept';
import { classOf, priceAt } from '../core/price';
import { type CardId, isRec, part } from '../core/state';
import { can, type Purse, spend } from '../core/wallet';
import { fxOf } from './arms';
import { MOST_STARS, STAR_CARDS, starsOf } from './stars';
import { isRide, ITEMS, numberOf, RIDES, SECOND, STAR_CASH, TRAIT, WEAPON_STAR, WEAPONS } from './table';

const w = wordsOf<ModsKey>('mods');

/** What `id` adds with `stars` stars, when it is the one in use. A thing not in the table adds nothing. */
export function addOf(id: CardId, stars: number): Adds {
  const n = Math.min(MOST_STARS, stars) - 1;
  if (n <= 0) return {};
  if (!isRide(id)) return WEAPONS[numberOf(id)] ? { packed: WEAPON_STAR * n } : {};
  const r = RIDES[numberOf(id)];
  if (!r) return {};
  return {
    defence: r.defence * n,
    top: r.top * n,
    ...(r.steer ? { steer: r.steer * n } : {}),
    ...(r.accel ? { accel: r.accel * n } : {}),
    ...(stars >= TRAIT ? { knack: { [r.perk]: r.more } } : {}),
    ...(stars >= SECOND ? { perk2: r.second } : {}),
  };
}

/** What star `to` of `id` adds to the one before it. */
export function starOf(id: CardId, to: number): Adds {
  const [was, is] = [addOf(id, to - 1), addOf(id, to)];
  const out: Adds = {};
  for (const k of ['packed', 'defence', 'top', 'steer', 'accel'] as const) {
    const d = (is[k] ?? 0) - (was[k] ?? 0);
    if (d) out[k] = d;
  }
  if (is.knack && !was.knack) out.knack = is.knack;
  if (is.perk2 && !was.perk2) out.perk2 = is.perk2;
  return out;
}

/** The licence class a thing opens in. */
const classFor = (id: CardId): number => (isRide(id) ? RIDES : WEAPONS)[numberOf(id)].cls;

/** Every weapon with a star to its name, as the race takes them. */
export function armsOf(save: Save): ArmAdds | null {
  const out: ArmAdds = {};
  WEAPONS.forEach(({ kind }, i) => {
    const n = Math.min(MOST_STARS, starsOf(save, `w${i}`));
    if (n > 1) out[kind] = { attack: WEAPON_STAR * (n - 1), fx: fxOf(kind, n) };
  });
  return Object.keys(out).length ? out : null;
}

/** What star `to` of `id` costs: the class it unlocked in sets the cash, its own cards the rest. */
export function costOf(id: CardId, to: number, cls = classFor(id)): Purse {
  return { cash: priceAt(STAR_CASH[to - 2], cls), cards: { [id]: STAR_CARDS[to - 2] } };
}

/** Whether `id` can take stars: a ride has to be in the garage, a weapon's class reached (G17). */
export const owned = (save: Save, id: CardId): boolean =>
  isRide(id) ? save.garage.owned.includes(numberOf(id)) : classFor(id) <= classOf(save);

/** The ride and the weapon the next race takes, or the race given (G17): a lent ride has no stars of the one in
 *  the garage, and a shift packs no weapon. */
export const inUse = (save: Save, race?: RaceIn): CardId[] => {
  const weapon = race?.chase ? -1 : WEAPONS.findIndex((x) => x.kind === save.carry);
  return [`r${race?.ride ?? save.garage.cur}`, ...(weapon < 0 ? [] : [`w${weapon}` as const])];
};

/** Whether there is a next star for `id` and nothing but its price in the way. */
const next = (save: Save, id: CardId): boolean =>
  ITEMS.includes(id) && owned(save, id) && starsOf(save, id) < MOST_STARS;

/** Whether `id` can be raised right now. */
export const raisable = (save: Save, id: CardId): boolean =>
  next(save, id) && can(save, costOf(id, starsOf(save, id) + 1));

/** Buy `id` its next star: all of the price, or nothing and false. The caller stores the save. */
export function raise(save: Save, id: CardId): boolean {
  if (!raisable(save, id)) return false;
  const to = starsOf(save, id) + 1;
  const cost = costOf(id, to);
  if (!spend(save, cost, 'mods.star')) return false;
  const mine = part(save, 'mods');
  const stars = isRec(mine.stars) ? mine.stars : {};
  stars[id] = to;
  mine.stars = stars;
  event('star_up', { id, to, cash: cost.cash ?? 0, cards: STAR_CARDS[to - 2] });
  return true;
}

/** The next star of what the next race takes: only those raise the player's power today. */
function steps(save: Save): Step[] {
  return inUse(save)
    .filter((id) => next(save, id))
    .map((id) => {
      const to = starsOf(save, id) + 1;
      return {
        key: `${id}.${to}`,
        // a weapon's name is in the talk table, which the results card does not wait for
        name: () => w('step', { name: isRide(id) ? rideName(numberOf(id)) : w('packedOne'), n: to }),
        cost: costOf(id, to),
        add: starOf(id, to),
        open: true,
      };
    })
    .sort((a, b) => (a.cost.cash ?? 0) - (b.cost.cash ?? 0));
}

export const rules: Rules = {
  add: (save, _now, race) => {
    const arms = armsOf(save as Save);
    const all = inUse(save as Save, race).map((id) => addOf(id, starsOf(save as Save, id)));
    return Object.assign({}, ...all, arms ? { arms } : null) as Adds;
  },
  next: (save) => steps(save as Save),
  dot: (save) => ITEMS.filter((id) => raisable(save as Save, id)).length,
};
