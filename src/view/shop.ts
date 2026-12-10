// The results screen's shop: paint jobs and hats for the dummy (bought once; the dearest go on sale in a later
// season) and a weapon to bring to the next race (bought per race). The rules live in src/shop.ts; this is
// only the HTML.

import type { Save } from '../meta';
import { PAINTS, HATS, wearState, wearPrice, wearTier, carryPrice } from '../shop';
import { hatThumb, weaponThumb } from './thumbs';
import type { WeaponKind } from '../sim/config';
import { icon } from './icons';
import { rivals } from './rivalsLoad';
import { tierName } from '../names';
import { t, money, type Key } from '../i18n';
import { tl, type LateKey } from '../i18n/late';
import { TIERS } from '../sim/ladder';

/** A paint's name: the first six are in the main tables, the rebuild paints (S13) in the late one. */
export const paintName = (i: number): string =>
  PAINTS[i]?.reborn ? tl(`paint${i}` as LateKey) : t(`paint${i}` as Key);

const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');
const CARRY_KEY = { pan: 'carryPan', bat: 'carryBat', oil: 'carryOil' } as const;
/** §3.3.110's four join the three once their names are here (the lazy text, src/view/talk.ts gearText). */
const MORE = ['noodle', 'chicken', 'cone', 'foam'] as const;

/** A paint's or hat's button state: disabled or not, and what its tag says. */
function tag(save: Save, k: 'paint' | 'hat', i: number): { st: string; off: boolean; label: string } {
  const st = wearState(save, k, i);
  const price = wearPrice(k, i);
  const off = st === 'on' || st === 'locked' || (st === 'buy' && save.show < price);
  const label =
    st === 'on'
      ? t('wearing')
      : st === 'owned'
        ? t('wearIt')
        : st === 'locked'
          ? `${icon('lock')} ${k === 'paint' && PAINTS[i].reborn ? tl('rbLock', { n: PAINTS[i].reborn ?? 0 }) : tierName(wearTier(k, i))}`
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

export function shopHtml(save: Save): string {
  // the rebuild paints show from the last season on, locked until the rebuild that gives them (S13)
  const late = save.tier === TIERS.length - 1 || save.reborn > 0;
  const paints = PAINTS.map((p, i) => {
    if (p.reborn && !late) return '';
    const { st, off, label } = tag(save, 'paint', i);
    const sw = `<span class="sw" style="background:linear-gradient(135deg, ${hex(p.body)} 0 55%, ${hex(p.ride)} 55%)"><i style="background:${hex(p.mark)}"></i></span>`;
    return wearCard('paint', `data-p="${i}" title="${paintName(i)}"`, off, sw, paintName(i), st, label);
  }).join('');
  const hats = HATS.map((h, i) => {
    const { st, off, label } = tag(save, 'hat', i);
    // the bare head has nothing to draw: a dash keeps its card the same shape as the six with hats on
    const art = hatThumb(h) || '<span class="sw none">—</span>';
    return wearCard('paint hat', `data-h="${i}"`, off, art, t(`hat${i}` as Key), st, label);
  }).join('');
  const g = rivals()?.talk.gearText();
  const kinds: WeaponKind[] = g ? ['pan', 'bat', 'oil', ...MORE] : ['pan', 'bat', 'oil'];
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
        k === 'pan' || k === 'bat' || k === 'oil' ? t(CARRY_KEY[k]) : g!.weapon[k][0],
        mine ? 'on' : 'buy',
        mine ? t('packed') : money(price),
      );
    })
    .join('');
  return `<div class="shop"><div class="cuphead">${t('paintShop')}</div><div class="paints">${paints}</div>
    <div class="cuphead">${t('hatShop')}</div><div class="paints">${hats}</div>
    <small class="tip">${t('showTip')}</small>
    <div class="cuphead">${t('bringWeapon')}</div><div class="carries">${carry}</div><small class="tip">${t('carryTip')}</small></div>`;
}

/** Wire the shop's buttons; `guard` holds taps until the screen can be read. */
export function bindShop(
  card: HTMLElement,
  guard: (f: () => void) => () => void,
  on: { paint: (i: number) => void; hat: (i: number) => void; carry: (k: WeaponKind) => void },
): void {
  card.querySelectorAll<HTMLButtonElement>('.hat').forEach((b) => {
    b.onclick = guard(() => on.hat(Number(b.dataset.h)));
  });
  card.querySelectorAll<HTMLButtonElement>('.paint:not(.hat)').forEach((b) => {
    b.onclick = guard(() => on.paint(Number(b.dataset.p)));
  });
  card.querySelectorAll<HTMLButtonElement>('.carry').forEach((b) => {
    b.onclick = guard(() => on.carry(b.dataset.w as WeaponKind));
  });
}
