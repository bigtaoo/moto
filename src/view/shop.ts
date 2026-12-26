// The results screen's shop: paint jobs and hats for the dummy (bought once; the dearest go on sale in a later
// season) and a weapon to bring to the next race (bought per race). The rules live in src/shop.ts; this is
// only the HTML.

import type { Save } from '../meta';
import {
  armOpen,
  PAINTS,
  HATS,
  BACKS,
  NOT_SOLD,
  wearState,
  wearPrice,
  wearTier,
  carryPrice,
  freeCarry,
  type Wardrobe,
} from '../shop';
import { rarity, source } from '../wardrobe';
import { LEVEL_PAINTS } from '../wardrobeMore';
import { weaponThumb } from './thumbs';
import { lookArt, lookName } from './lookArt';
import { NEW_KINDS, type WeaponKind } from '../sim/config';
import { icon } from './icons';
import { rivals } from './rivalsLoad';
import { tierName } from '../names';
import { money } from '../i18n';
import { tl, type LateKey } from '../i18n/late';
import { classLetter } from './licenceName';
import { TIERS } from '../sim/ladder';
import '../style.collect.css';

const CARRY_KEY = { pan: 'carryPan', bat: 'carryBat', oil: 'carryOil' } as const;
/** §3.3.110's four join the three once their names are here (the lazy text, src/view/talk.ts gearText). */
const MORE = ['noodle', 'chicken', 'cone', 'foam', ...NEW_KINDS] as const;

/** Why a look is locked: the licence that gives it, where a look that is never sold comes from (S14), or
 *  the season it goes on sale in. */
function why(k: Wardrobe, i: number): string {
  if (k === 'paint' && PAINTS[i].reborn) return classLetter(PAINTS[i].reborn ?? 0);
  if (wearTier(k, i) === NOT_SOLD) return tl(`src_${source(k, i)}` as LateKey);
  return tierName(wearTier(k, i));
}

/** A paint's, hat's or back item's button state: disabled or not, and what its tag says. */
function tag(save: Save, k: Wardrobe, i: number): { st: string; off: boolean; label: string } {
  const st = wearState(save, k, i);
  const price = wearPrice(k, i);
  const off = st === 'on' || st === 'locked' || (st === 'buy' && save.show < price);
  const label =
    st === 'on'
      ? tl('wearing')
      : st === 'owned'
        ? tl('wearIt')
        : st === 'locked'
          ? `${icon('lock')} ${why(k, i)}`
          : money(price);
  return { st, off, label };
}

/**
 * 3.3.66: every card is name over tag, both rows always there, so the eye reads down one column instead
 * of hunting for where "On" sits against "$1,000" on the card beside it. The tag's own class says which
 * of the three it is, so owning something looks nothing like paying for it.
 */
const wearCard = (
  cls: string,
  data: string,
  off: boolean,
  art: string,
  name: string,
  st: string,
  label: string,
): string =>
  `<button class="${cls} ${st}" ${data} ${off ? 'disabled' : ''}>${art}<b>${name}</b><i class="tagline ${st}">${label}</i></button>`;

/** One kind of look's cards; the rarity colours the card's edge (style.collect.css). */
function looks(save: Save, k: Wardrobe, n: number, skip: (i: number) => boolean): string {
  let out = '';
  for (let i = 0; i < n; i++) {
    if (skip(i)) continue;
    const { st, off, label } = tag(save, k, i);
    // the bare head and the bare back have nothing to draw: a dash keeps their cards the same shape
    const art = lookArt({ k, i }) || '<span class="sw none">—</span>';
    // `wback`, not `back`: .back is every page's Back button
    const cls = `paint${k === 'paint' ? '' : k === 'hat' ? ' hat' : ' wback'} r${rarity(k, i)}`;
    const name = lookName(k, i);
    out += wearCard(cls, `data-${k[0]}="${i}" title="${name}"`, off, art, name, st, label);
  }
  return out;
}

export function shopHtml(save: Save): string {
  // the promotions' paints show from the last season on, locked until the class that gives them (S13, G10)
  const late = save.tier === TIERS.length - 1 || save.reborn > 0;
  // T11: a progress-track paint only shows once owned -- it is a period's prize, not a goal on the rack. Of the
  // level's ninety-four only the next one waits there (§3.3.203): a wall of locks is no goal either
  const next = LEVEL_PAINTS.find((i) => !save.paint.owned.includes(i));
  const paints = looks(save, 'paint', PAINTS.length, (i) => {
    if (PAINTS[i].reborn && !late) return true;
    if (save.paint.owned.includes(i)) return false;
    const from = source('paint', i);
    return from === 'track' || (from === 'level' && i !== next);
  });
  const hats = looks(save, 'hat', HATS.length, () => false);
  const backs = looks(save, 'back', BACKS.length, () => false);
  const g = rivals()?.talk.gearText();
  const kinds: WeaponKind[] = g
    ? ['pan', 'bat', 'oil', ...MORE.filter((k) => armOpen(save, k))]
    : ['pan', 'bat', 'oil'];
  const carry = kinds
    .map((k) => {
      const price = carryPrice(save, k);
      const mine = save.carry === k;
      const off = save.carry !== null || save.cash < price;
      return wearCard(
        'carry',
        `data-w="${k}"`,
        off,
        weaponThumb(k),
        k === 'pan' || k === 'bat' || k === 'oil' ? tl(CARRY_KEY[k]) : (g?.weapon[k][0] ?? k),
        mine ? 'on' : 'buy',
        mine ? tl('packed') : price ? money(price) : `${money(0)} ×${freeCarry(save, k)}`,
      );
    })
    .join('');
  return `<div class="shop"><div class="cuphead">${tl('paintShop')}</div><div class="paints">${paints}</div>
    <div class="cuphead">${tl('hatShop')}</div><div class="paints">${hats}</div>
    <div class="cuphead">${tl('backShop')}</div><div class="paints">${backs}</div>
    <small class="tip">${tl('showTip')}</small>
    <div class="cuphead">${tl('bringWeapon')}</div><div class="carries">${carry}</div><small class="tip">${tl('carryTip')}</small></div>`;
}

/** Wire the shop's buttons; `guard` holds taps until the screen can be read. */
export function bindShop(
  card: HTMLElement,
  guard: (f: () => void) => () => void,
  on: {
    paint: (i: number) => void;
    hat: (i: number) => void;
    back: (i: number) => void;
    carry: (k: WeaponKind) => void;
  },
): void {
  card.querySelectorAll<HTMLButtonElement>('.hat').forEach((b) => {
    b.onclick = guard(() => on.hat(Number(b.dataset.h)));
  });
  card.querySelectorAll<HTMLButtonElement>('.wback').forEach((b) => {
    b.onclick = guard(() => on.back(Number(b.dataset.b)));
  });
  card.querySelectorAll<HTMLButtonElement>('.paint:not(.hat):not(.wback)').forEach((b) => {
    b.onclick = guard(() => on.paint(Number(b.dataset.p)));
  });
  card.querySelectorAll<HTMLButtonElement>('.carry').forEach((b) => {
    b.onclick = guard(() => on.carry(b.dataset.w as WeaponKind));
  });
}
