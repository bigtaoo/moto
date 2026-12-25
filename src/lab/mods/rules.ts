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
import { ahead, type Bulk } from '../core/bulk';
import { climb } from '../core/climb';
import { classOf, price, priceAt } from '../core/price';
import { type CardId, isRec, part } from '../core/state';
import { can, type Purse, spend } from '../core/wallet';
import { fxOf } from './arms';
import { MOST_PLATES, MOST_STARS, platesOf, STAR_CARDS, starsOf } from './stars';
import { isRide, ITEMS, numberOf, PLATE, RIDES, SECOND, STAR_CASH, TRAIT, WEAPON_STAR, WEAPONS } from './table';

const w = wordsOf<ModsKey>('mods');

/** What `id` adds with `stars` stars and `plates` plates, when it is the one in use. A thing not in the table adds nothing. */
export function addOf(id: CardId, stars: number, plates = 0): Adds {
  const n = Math.min(MOST_STARS, stars) - 1;
  if (n <= 0) return {};
  if (!isRide(id)) return WEAPONS[numberOf(id)] ? { packed: WEAPON_STAR * n + PLATE.adds * plates } : {};
  const r = RIDES[numberOf(id)];
  if (!r) return {};
  return {
    defence: r.defence * n + PLATE.adds * plates,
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
    if (n > 1) out[kind] = { attack: addOf(`w${i}`, n, platesOf(save, `w${i}`)).packed ?? 0, fx: fxOf(kind, n) };
  });
  return Object.keys(out).length ? out : null;
}

/** What star `to` of `id` costs: the class it unlocked in sets the cash, its own cards the rest. */
export function costOf(id: CardId, to: number, cls = classFor(id)): Purse {
  return { cash: priceAt(STAR_CASH[to - 2], cls), cards: { [id]: STAR_CARDS[to - 2] } };
}

/** What plate `to` of any ride or weapon costs in cash, at the player's own class. */
export const plateCash = (save: Save, to: number): number =>
  Math.round(climb(price(save, PLATE.cash), PLATE.grows, to - 1, MOST_PLATES - 1));

/** What plate `to` of `id` costs: its own cards, and the cash. */
export const plateCost = (save: Save, id: CardId, to: number): Purse => ({
  cash: plateCash(save, to),
  cards: { [id]: PLATE.cards },
});

/** What one more plate on `id` adds. */
export const plateAdd = (id: CardId): Adds => (isRide(id) ? { defence: PLATE.adds } : { packed: PLATE.adds });

/** Whether `id` can take stars: a ride has to be in the garage, a weapon's class reached (G17). */
export const owned = (save: Save, id: CardId): boolean =>
  isRide(id) ? save.garage.owned.includes(numberOf(id)) : classFor(id) <= classOf(save);

/** The weapon the player is measured by with none packed (§3.3.207): the best of the stars, since every race uses up
 *  the packed one and the player is no weaker for having ridden. The one last ridden with settles a tie and no
 *  more: it may have been picked up on the road. */
function bestArm(save: Save): number {
  const { arm } = (save.lab.box ?? {}) as { arm?: unknown };
  const worth = WEAPONS.map(({ kind }, i) => {
    const id: CardId = `w${i}`;
    const last = kind === arm ? 0.5 : 0;
    return owned(save, id) ? (addOf(id, starsOf(save, id), platesOf(save, id)).packed ?? 0) + last : 0;
  });
  const most = Math.max(...worth);
  return most > 0 ? worth.indexOf(most) : -1;
}

/** The ride and the weapon the player is measured by, or those the race given takes (G17): a lent ride has no stars
 *  of the one in the garage, and a shift packs no weapon. */
export const inUse = (save: Save, race?: RaceIn): CardId[] => {
  const packed = race?.chase ? -1 : WEAPONS.findIndex((x) => x.kind === save.carry);
  const weapon = packed < 0 && !race ? bestArm(save) : packed;
  return [`r${race?.ride ?? save.garage.cur}`, ...(weapon < 0 ? [] : [`w${weapon}` as const])];
};

/** Whether there is a next star for `id` and nothing but its price in the way. */
const next = (save: Save, id: CardId): boolean =>
  ITEMS.includes(id) && owned(save, id) && starsOf(save, id) < MOST_STARS;

/** Whether `id` can be raised right now. */
export const raisable = (save: Save, id: CardId): boolean =>
  next(save, id) && can(save, costOf(id, starsOf(save, id) + 1));

/** The next stars of `id` there is cash and cards for, `most` at most (P12). */
export function starsAhead(save: Save, id: CardId, most = MOST_STARS): Bulk {
  const has = starsOf(save, id);
  return ahead(save, next(save, id) ? Math.min(most, MOST_STARS - has) : 0, (k) => costOf(id, has + k));
}

/** Buy `id` its next `n` stars: all of them, or nothing and false. The caller stores the save. */
export function raise(save: Save, id: CardId, n = 1): boolean {
  const { n: got, cost } = starsAhead(save, id, n);
  if (!got || got < n || !spend(save, cost, 'mods.star')) return false;
  const to = starsOf(save, id) + n;
  const mine = part(save, 'mods');
  const stars = isRec(mine.stars) ? mine.stars : {};
  stars[id] = to;
  mine.stars = stars;
  event('star_up', { id, to, cash: cost.cash ?? 0, cards: cost.cards?.[id] ?? 0, ...(n > 1 && { n }) });
  return true;
}

/** Whether `id` has its six stars, and so can be plated for a price. */
export const plateable = (save: Save, id: CardId): boolean =>
  ITEMS.includes(id) && owned(save, id) && starsOf(save, id) >= MOST_STARS && platesOf(save, id) < MOST_PLATES;

/** Whether `id` can have a plate right now. */
export const canPlate = (save: Save, id: CardId): boolean =>
  plateable(save, id) && can(save, plateCost(save, id, platesOf(save, id) + 1));

/** The next plates on `id` there is cash and cards for, `most` at most (P12). */
export function platesAhead(save: Save, id: CardId, most = MOST_PLATES): Bulk {
  const has = platesOf(save, id);
  return ahead(save, plateable(save, id) ? Math.min(most, MOST_PLATES - has) : 0, (k) => plateCost(save, id, has + k));
}

/** Put `n` more plates on `id`: all of them, or nothing and false. The caller stores the save. */
export function plate(save: Save, id: CardId, n = 1): boolean {
  const { n: got, cost } = platesAhead(save, id, n);
  if (!got || got < n || !spend(save, cost, 'mods.plate')) return false;
  const to = platesOf(save, id) + n;
  const mine = part(save, 'mods');
  const plates = isRec(mine.plates) ? mine.plates : {};
  plates[id] = to;
  mine.plates = plates;
  event('plate_up', { id, to, cash: cost.cash ?? 0, cards: cost.cards?.[id] ?? 0, ...(n > 1 && { n }) });
  return true;
}

/** A weapon's name is in the talk table, which the results card does not wait for. */
const called = (id: CardId): string => (isRide(id) ? rideName(numberOf(id)) : w('packedOne'));

/** The next star or plate of what the next race takes: only those raise the player's power today. */
function steps(save: Save): Step[] {
  return inUse(save)
    .filter((id) => next(save, id) || plateable(save, id))
    .map((id): Step => {
      if (plateable(save, id)) {
        const n = platesOf(save, id) + 1;
        return {
          key: `${id}.p${n}`,
          name: () => w('plateStep', { name: called(id), n }),
          cost: plateCost(save, id, n),
          add: plateAdd(id),
          open: true,
        };
      }
      const to = starsOf(save, id) + 1;
      return {
        key: `${id}.${to}`,
        name: () => w('step', { name: called(id), n: to }),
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
    const all = inUse(save as Save, race).map((id) => addOf(id, starsOf(save as Save, id), platesOf(save as Save, id)));
    return Object.assign({}, ...all, arms ? { arms } : null) as Adds;
  },
  next: (save) => steps(save as Save),
  // a plate counts on what is in use alone: on the rest it is worth nothing until they are
  dot: (save) =>
    ITEMS.filter((id) => raisable(save as Save, id)).length +
    inUse(save as Save).filter((id) => canPlate(save as Save, id)).length,
};
