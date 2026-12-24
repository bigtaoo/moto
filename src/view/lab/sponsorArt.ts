// G08: the six sponsors' signs, drawn by hand, and how a contract reads: for the page and the results card's row.
// The names are signs, so they stay as they are in every language; the slogans under them are words.

import '../../style.sponsor.css';
import { num, t, type Key } from '../../i18n';
import { coreWord, wordsOf } from '../../i18n/lab';
import type { SponsorKey } from '../../i18n/lab/sponsor/en.sponsor';
import { tl } from '../../i18n/late';
import type { CardId } from '../../lab/core/state';
import type { Paid } from '../../lab/sponsor/pay';
import { CRASHES, type Deal, EXTRA, goalOf } from '../../lab/sponsor/terms';
import { WEAPON, type WeaponKind } from '../../sim/config';
import { gearText } from '../talk';
import { deptIcon } from './deptIcons';

export const w = wordsOf<SponsorKey>('sponsor');

export const NAMES = ['Mostly Tape', 'Klonk Helmets', 'Probably Fine', 'Soggy’s', 'Wobbly Bolt', 'Oof Foam'] as const;
/** The plate each mark stands on. */
const PLATE = ['#f2c14e', '#d7dde3', '#bfe0f0', '#fff1c9', '#f0b429', '#59d2c9'];
const INK = 'stroke="#1b1b1b" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"';
const MARK = [
  // a roll of tape with its end hanging loose
  `<g ${INK}><path d="M33 22v17l-3-2-3 2-3-2V30" fill="#d4d7da"/><circle cx="20" cy="20" r="14" fill="#9aa0a6"/><circle cx="20" cy="20" r="6" fill="#f2c14e"/></g>`,
  // a helmet with a dent, and what made it
  `<g ${INK}><path d="M5 27a15 15 0 0 1 21-14l3 5 5 2a15 15 0 0 1 1 7v5H5z" fill="#d7263d"/><path d="M20 25h15v5H20z" fill="#fff"/><path d="M29 11l1-7M33 14l6-4M35 18l4 0" fill="none"/></g>`,
  // an umbrella with a hole, and the drop that found it
  `<g ${INK}><path d="M20 19v14a4 4 0 0 0 8 0" fill="none"/><path d="M3 20a17 15 0 0 1 34 0l-5.700-2.500L25.700 20 20 17.500 14.300 20l-5.600-2.500z" fill="#2f6fa8"/><path d="M10 10l5-1-1 5z" fill="#bfe0f0"/></g><path d="M11 24q4 5 0 7-4-2 0-7z" fill="#2f6fa8"/>`,
  // a bowl, and one noodle that did not stay down
  `<g ${INK}><path d="M26 17L36 4M22 17L31 3" fill="none"/><path d="M8 18q3-6 6 0t6 0 6 0 6 0" fill="none" stroke="#f0a020"/><path d="M4 19h32q-1 13-10 15H14Q5 32 4 19z" fill="#d9402b"/><path d="M11 19v9q0 3 3 3" fill="none" stroke="#ffe08a"/></g>`,
  // a bolt that is not in straight
  `<g ${INK} transform="rotate(18 20 20)"><path d="M15 16h10v19l-5 3-5-3z" fill="#c8d0d8"/><path d="M15 22l10 3M15 27l10 3" fill="none"/><path d="M9 5h22v11H9z" fill="#8d98a3"/><path d="M16.500 5v11M23.500 5v11" fill="none"/></g>`,
  // a block of foam that has just been landed on
  `<g ${INK}><path d="M4 14q8 1 9 4 7 5 14 0 1-3 9-4v20H4z" fill="#ff8fc7"/><path d="M11 22l4 4M15 22l-4 4M25 22l4 4M29 22l-4 4M17 30q3-2.500 6 0" fill="none"/><path d="M20 3v8M16.500 8l3.500 4 3.500-4" fill="none"/></g>`,
];
/** A sponsor's sign: the mark on its plate. */
export const mark = (s: number): string =>
  `<svg class="spmark" viewBox="0 0 40 40" aria-hidden="true" style="background:${PLATE[s]}">${MARK[s]}</svg>`;

export const rideName = (i: number): string => t(`ride${i}` as Key);
function armName(k: WeaponKind): string {
  if (k === 'pan') return tl('carryPan');
  if (k === 'bat') return tl('carryBat');
  if (k === 'oil') return tl('carryOil');
  // the later four are in the rivals' words, which may still be on their way
  return gearText()?.weapon[k][0] ?? coreWord('cards');
}
function cardName(id: CardId): string {
  const i = Number(id.slice(1));
  return id[0] === 'r' ? rideName(i) : armName((Object.keys(WEAPON) as WeaponKind[])[i] ?? 'pan');
}

/** What contract `d` asks, in the day's and the week's own words where they have them. */
export function goalText(d: Deal): string {
  const n = goalOf(d);
  switch (d.k) {
    case 'kos':
      return t('dKos', { n });
    case 'podium':
      return t('dPodium', { n });
    case 'shoves':
      return t('dShoves', { n });
    case 'near':
      return t('dNear', { n });
    case 'races':
      return t('dRaces', { n });
    case 'chain':
      return t('dChain', { n });
    case 'grudge':
      return t('dGrudge', { n });
    case 'wins':
      return tl('wk_wins', { n });
    case 'pan':
      return tl('wk_pan', { n });
    case 'crash':
      return w('crash', { m: CRASHES, n });
    case 'falls':
      return w('falls', { n });
    case 'ride':
      return w('ride', { name: rideName(d.v ?? 0), n });
  }
}

/** What comes with the cash of a contract still to be done. */
export const extraText = (d: Deal): string =>
  d.x === 'iron'
    ? `${deptIcon('box')} ${w('iron')}`
    : d.x === 'cards'
      ? `${deptIcon('mods')} ${coreWord('cards')} ×${EXTRA.cards}`
      : `${deptIcon('research')} ${coreWord('data')} +${EXTRA.data}`;

/** What came with the cash of one that is done. */
export const paidText = (p: Paid): string[] => [
  ...(p.iron ? [`${deptIcon('box')} ${w('iron')}`] : []),
  ...p.cards.map(([id, n]) => `${deptIcon('mods')} ${w('cardsOf', { name: cardName(id), n })}`),
  ...(p.data ? [`${deptIcon('research')} ${coreWord('data')} +${num(p.data)}`] : []),
];

/** How far along: a bar that is a style and nothing else. */
export const spbar = (have: number, all: number): string =>
  `<i class="spbar"><i style="width:${Math.round((100 * have) / Math.max(1, all))}%"></i></i>`;
