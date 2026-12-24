// G12: how the rally's things look: a mod's plate, the eight stages, the repair slips. The weapons are the garage's own
// pictures, the gear and the crates their departments'; the rest is drawn with the interface's icons.

import { getLang, t } from '../../i18n';
import { wordsOf } from '../../i18n/lab';
import type { GearKey } from '../../i18n/lab/gear/en.gear';
import type { RallyKey } from '../../i18n/lab/rally/en.rally';
import { tl } from '../../i18n/late';
import type { Add } from '../../lab/core/dept';
import type { Mod } from '../../lab/rally/mods';
import { type cellOf, GEAR_AT, SLIPS } from '../../lab/rally/table';
import type { Stage } from '../../lab/rally/route';
import { classRoad } from '../../names';
import { knackText } from '../../rideText';
import type { WeaponKind } from '../../sim/config';
import { icon } from '../icons';
import { rivals } from '../rivalsLoad';
import { weaponThumb } from '../thumbs';
import { shy } from './shy';

const w = wordsOf<RallyKey>('rally');
const gear = wordsOf<GearKey>('gear');

const CARRY = { pan: 'carryPan', bat: 'carryBat', oil: 'carryOil' } as const;
function weaponName(k: WeaponKind): string {
  if (k === 'pan' || k === 'bat' || k === 'oil') return tl(CARRY[k]);
  return rivals()?.talk.gearText()?.weapon[k][0] ?? '';
}

/** A number of an Add as the player reads it, with its sign: permille as percent, top speed as km/h. */
export function signed(key: string, n: number): string {
  const f = new Intl.NumberFormat(getLang(), { maximumFractionDigits: 1, signDisplay: 'always' });
  return key === 'top' ? `${f.format(n * 0.0036)} ${t('kmh')}` : `${f.format(n / 10)}%`;
}

const LINES = [
  'attack',
  'defence',
  'top',
  'accel',
  'steer',
  'push',
  'chain',
  'bowl',
  'wingAttack',
  'wingDefence',
] as const;
/** What the numbers of an Add say, a line each; two that are the same thing twice as one. */
export function linesOf(a: Add): { text: string; bad: boolean }[] {
  const both = a.attack && a.attack === a.defence;
  return LINES.flatMap((k) => {
    const n = a[k];
    if (!n || (both && k === 'defence') || (k === 'wingDefence' && n === a.wingAttack)) return [];
    const name = k === 'top' ? t('upTop') : k === 'steer' ? t('upSteer') : gear(both && k === 'attack' ? 'both' : k);
    return [{ text: `${name} <b>${signed(k, n)}</b>`, bad: n < 0 }];
  });
}

/** A mod's picture, name and what it does. */
export function face(m: Mod): { pic: string; name: string; does: string } {
  const perk = m.add?.perk2;
  if (perk) {
    const k = knackText(perk, rivals()?.talk.gearText()?.perk);
    return { pic: icon('star'), name: k?.[0] ?? '', does: k?.[1] ?? '' };
  }
  if (m.weapon) {
    const pic = rivals()?.gear ? weaponThumb(m.weapon) : '';
    return { pic: pic || icon('bang'), name: weaponName(m.weapon), does: w('armed') };
  }
  if (m.curse)
    return {
      pic: icon('skull'),
      name: t(`mut_${m.curse}`),
      does: `<span>${w('curse')}</span><span><b>${w('double')}</b></span>`,
    };
  const own = m.id as RallyKey;
  const pic = { stat: 'up', kit: 'user', wild: 'bang' } as const;
  const wrench = m.deed === 'tape' || m.deed === 'slip';
  const lines = m.add && !m.add.knack && !m.add.wingAttack ? linesOf(m.add) : [];
  return {
    pic: icon(wrench ? 'wrench' : m.deed === 'crate' ? 'bag' : pic[m.kind]),
    name: w(own),
    does: lines.length
      ? lines.map((l) => `<span${l.bad ? ' class="bad"' : ''}>${l.text}</span>`).join('')
      : w(`${m.id}What` as RallyKey),
  };
}

/** One of the three on offer. */
export function offerHtml(m: Mod, i: number): string {
  const f = face(m);
  return `<button class="ramod ${m.curse ? 'curse' : m.kind}" data-mod="${i}"><i class="rapic">${f.pic}</i><b>${f.name}</b><small>${f.does}</small></button>`;
}

/** What the run has picked up, small. */
export const chipHtml = (m: Mod, spent: boolean): string =>
  `<span class="rachip ${m.curse ? 'curse' : m.kind}${spent ? ' spent' : ''}">${face(m).name}</span>`;

/** The eight stages of a level (its licence class and season), `at` of them behind the run (-1: none under way). */
export function routeHtml(route: readonly Stage[], { cls, tier }: ReturnType<typeof cellOf>, at: number): string {
  return `<ol class="raroute">${route
    .map((s, i) => {
      const now = i < at ? 'done' : i === at ? 'here' : '';
      const mark = i < at ? icon('star') : GEAR_AT.includes(i + 1) ? icon('bag') : '';
      return `<li class="${now}"${i === at ? ' aria-current="step"' : ''}><b>${i + 1}${mark}</b><span>${shy(classRoad(s.div, cls, tier))}</span></li>`;
    })
    .join('')}</ol>`;
}

/** The slips left, a wrench each. */
export const slipsHtml = (n: number): string =>
  `<span class="raslips" role="img" aria-label="${w('slips')}: ${n}"><span>${w('slips')}</span>${Array.from(
    { length: Math.max(SLIPS, n) },
    (_, i) => `<i class="${i < n ? '' : 'gone'}">${icon('wrench')}</i>`,
  ).join('')}</span>`;
