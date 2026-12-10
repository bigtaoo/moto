// The garage: upgrades, rides and looks — everything cash buys — on a screen of its own, reached from the
// title card and from the results. Until 3.3.40 all three were stacked at the bottom of the results card:
// 673 px of a 1390 px card on a 719 px phone, with "next race" somewhere below them.
// This half is what the title card, the results and the stop need to know about it; the screen itself is
// ./garageScreen.ts, which loads the first time it is wanted (S03).

import { icon } from './icons';
import { t, type Key } from '../i18n';
import { upgradeCost, type WeaponKind } from '../sim/config';
import { UPGRADE_CAP, VEHICLES, careerGear } from '../sim/ladder';
import { rideState, upgradePrice, type UpKey } from '../garageRules';
import { PAINTS, HATS, wearState, wearPrice } from '../shop';
import { tunePrice, repairPrice, TUNE_MAX } from '../tune';
import type { Save } from '../meta';
import { TAB_AT } from '../unlocks';

export type Tab = 'up' | 'rides' | 'looks' | 'pit';

export interface GarageActions {
  buy: (k: UpKey) => void;
  /** Several levels of one upgrade on one tap: the garage stop's stack of top speed (3.3.83). */
  buyLevels: (k: UpKey, n: number) => void;
  ride: (v: number) => void;
  paint: (i: number) => void;
  hat: (i: number) => void;
  back: (i: number) => void;
  carry: (k: WeaponKind) => void;
  /** One race's levels, and beating the dents out of the ride (3.3.70). */
  tune: (k: UpKey) => void;
  repair: () => void;
  /** The pit tab's purchases (S13): pay, count `event`, save and redraw, as every button above does. */
  spend: (
    event: string,
    act: () => boolean,
    fields: (price: number) => Record<string, string | number | boolean>,
  ) => void;
  /** The career was rebuilt from scratch (S13): leave the garage for the title card of the new one. */
  rebuilt?: () => void;
  /** Leave: back to wherever the garage was opened from. */
  close: () => void;
  /** The garage stands between the results and the next race (3.3.62): its way out is the race. */
  next?: boolean;
}

export const UP_NAMES: Record<UpKey, Key> = { top: 'upTop', steer: 'upSteer', hp: 'upHp' };
/**
 * The level the race-1 stop recommends and its button fits. 3.3.72: the stop put three rows at the same
 * price in front of a player who had ridden once, named them and nothing else, and left the only button at
 * the foot disabled until one was picked -- 16 of 126 new players left on it. Toughness is the honest pick:
 * a race-1 loser falls seven times, and it is the one level that answers that.
 */
const FIRST_PICK: UpKey = 'hp';

/** A ride's name in the player's language. */
export const rideName = (i: number): string => t(`ride${i}` as Key);

/** How many things on the three tabs the player can afford right now (the badge on the way in). */
export function buyable(save: Save): number {
  // 3.3.70: the tune-up and the repair count too. They are what the badge is mostly lit by from the
  // middle of a season on, which is the point of them -- before this round 51 of a career's 63 races had
  // nothing on sale but paint.
  let n = upgradesBuyable(save);
  if (tuneOpen(save))
    n += (Object.keys(UP_NAMES) as UpKey[]).filter(
      (k) => save.tune[k] < TUNE_MAX && save.cash >= tunePrice(save, k),
    ).length;
  if (save.wear > 0 && save.cash >= repairPrice(save)) n++;
  if (save.races >= TAB_AT.rides)
    VEHICLES.forEach((v, i) => {
      if (rideState(save, i) === 'buy' && save.cash >= v.price) n++;
    });
  // the looks are bought with show money, not cash (3.3.79)
  if (save.races >= TAB_AT.looks) {
    PAINTS.forEach((_, i) => {
      if (wearState(save, 'paint', i) === 'buy' && save.show >= wearPrice('paint', i)) n++;
    });
    HATS.forEach((_, i) => {
      if (wearState(save, 'hat', i) === 'buy' && save.show >= wearPrice('hat', i)) n++;
    });
  }
  return n;
}

/**
 * The tune-up (3.3.70) waits until the player owns a level outright. Race 1 has a garage that holds the
 * race back until the first upgrade is bought (3.3.64), and a second, cheaper-looking button on those rows
 * could take the money that stop is waiting for -- and would be the second new idea on a screen that is
 * teaching its first.
 */
export const tuneOpen = (save: Save): boolean => upLevels(save) > 0;

/** How many upgrade levels the player can pay for right now. */
const upgradesBuyable = (save: Save) =>
  (Object.keys(UP_NAMES) as UpKey[]).filter((k) => {
    const cost = upgradePrice(save, k);
    return cost !== null && save.cash >= cost;
  }).length;

/** No upgrade bought yet, and one is affordable: the moment 3.3.59's nudge and 3.3.62's garage stop are for. */
export const firstUpInReach = (save: Save): boolean =>
  (Object.keys(UP_NAMES) as UpKey[]).every((k) => !save.up[k]) && upgradesBuyable(save) > 0;

/**
 * 3.3.83: the levels of top speed the player is short of what this division's rivals are pitched against.
 * `careerGear` is the same function the ladder reads to set `TIERS[].top`, so asking it here ties "how
 * fast is the field" and "when does the garage stand in the way" to one number: they cannot drift apart
 * again. They had. On r53 the first promotion stepped the field from -2.5 to +4.6 m/s in one race while
 * the median new player owned one level and it was toughness, and the median finish went 1st to 7th.
 */
export const gearGap = (save: Save): number => Math.max(0, careerGear(save.div, save.tier).up.top - save.up.top);

/**
 * The stack of top-speed levels the stop fits: the gap, as far as the cash and the season's cap go.
 * Priced without touching the save, because the button says the total before anything is bought.
 */
export function stopStack(save: Save): { n: number; cost: number } {
  const cap = UPGRADE_CAP[Math.min(save.tier, UPGRADE_CAP.length - 1)].top;
  const want = gearGap(save);
  let n = 0;
  let cost = 0;
  for (let lvl = save.up.top; n < want && lvl < cap; lvl++) {
    const c = upgradeCost(lvl);
    if (cost + c > save.cash) break;
    cost += c;
    n++;
  }
  return { n, cost };
}

/** What the stop in front of the next race is selling, or null when it has nothing to sell (3.3.83). */
export const stopPick = (save: Save): UpKey | null =>
  stopStack(save).n > 0 ? 'top' : firstUpInReach(save) ? FIRST_PICK : null;

/** How many upgrade levels the player owns (analytics). */
export const upLevels = (save: Save): number => save.up.top + save.up.steer + save.up.hp;

/** The button into the garage, with what is affordable under it. */
export function garageButton(save: Save, cls = 'shift garagego'): string {
  const n = buyable(save);
  // 3.3.59: on the sandbox only the long sessions ever bought anything, and the players who bought stayed.
  // So the first time an upgrade is in reach, the tile says so outright and draws the eye to itself.
  // Only an upgrade counts: a paint or a ride in reach is not what the line promises (3.3.60).
  const first = firstUpInReach(save);
  // 3.3.70: a ride dented past half has lost a level of everything, and nothing else on the lobby says so.
  // It goes above the count, because it is the one thing here that is costing the player a race.
  const hurt = save.wear >= 0.5 ? `${t('cond')} ${Math.round((1 - save.wear) * 100)}%` : '';
  return `<button class="${cls}${n ? ' has' : ''}${first ? ' nudge' : ''}"><span>${icon('wrench')} ${t('garage')}</span>
    <small>${first ? t('firstUp') : hurt || (n ? t('canBuy', { n }) : t('garageTip'))}</small></button>`;
}
