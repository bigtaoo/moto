// X02: the garage's labels when neither the player's late words nor the English ones came (src/i18n/late.ts): the
// nearest word of the first screen, in the player's own language, so that no tab, button or price stands without one.

import { t } from '..';
import { BACKS, HATS, PAINTS } from '../../shop';
import { VEHICLES } from '../../sim/ladder';
import { lateReady, spare } from '../late';

export function bareGarage(): void {
  if (lateReady()) return;
  // a thing without its name still has its picture and its price: the page's name and a number tell it apart
  const no = (key: string, name: string, n: number) =>
    Object.fromEntries(Array.from({ length: n }, (_, i) => [`${key}${i}`, `${name} ${i + 1}`]));
  Object.assign(spare, no('paint', t('looks'), PAINTS.length), no('hat', t('looks'), HATS.length));
  Object.assign(spare, no('back', t('looks'), BACKS.length), no('ride', t('rides'), VEHICLES.length), {
    upgrades: t('garage'),
    pitTab: t('nmPit'),
    nextRace: t('race'),
    firstBuy: '{s} · {n}',
    unlocks: '{s}',
    repair: t('cond'),
    mint: t('max'),
    tuneOn: t('on'),
    rideIt: t('swap'),
    rbOpen: t('rbTitle'),
    gearUp: t('firstUp'),
    showCash: t('cash'),
    tough: t('upHp'),
    baseline: t('paint0'),
    rideCls: '{c}',
    rbBadge: '{n}',
    kick: '↗',
    recUp: '★',
    adTune: t('garage'),
    adTry: t('rides'),
    adTrying: '{r}',
    // the looks
    paintShop: t('looks'),
    hatShop: t('looks'),
    backShop: t('looks'),
    wearing: t('on'),
    wearIt: t('swap'),
    bringWeapon: t('nextStop'),
    packed: t('on'),
    carryPan: t('fryingPan'),
    carryBat: t('baseballBat'),
    carryOil: t('oilCan'),
    showTip: t('loadFail'), // why the words are so few
    // the pit
    pitHead: t('nmPit'),
    dealHead: t('freeStake'),
    showHead: t('looks'),
    booked: t('on'),
    insure: t('cond'),
    bribe: t('security'),
    mate: t('mateName'),
    fx: `${t('looks')} 1`,
    intro: `${t('looks')} 2`,
    plate: `${t('looks')} 3`,
    dealPodium: t('goalHold'),
    dealKos: t('dKos'),
    dealClean: t('security'),
    dealTerms: '${s} → ${p}',
    dealSign: t('go'),
  } satisfies typeof spare);
}
