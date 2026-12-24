// G13: the crew drawn by hand: each one's head and shoulders in his own colours (C.ROSTER) with the piece he is
// known by (src/view/looks.ts), in the crew's teal and bib once he is one of them; and how each signs his name.
// For the page, the contract and the results card's row.

import '../../style.crew.css';
import { getLang, num, t } from '../../i18n';
import { coreWord, wordsOf } from '../../i18n/lab';
import type { CrewKey } from '../../i18n/lab/crew/en.crew';
import type { Add } from '../../lab/core/dept';
import { supportOf, wingPower } from '../../lab/crew/rules';
import type { Save } from '../../meta';
import { ROSTER } from '../../sim/config';
import { icon } from '../icons';

export const w = wordsOf<CrewKey>('crew');

const INK = '#1b1b1b';
const TEAL = '#2f8f83';
const MATE_RIDE = 0x16302c;
const hex = (n: number): string => `#${n.toString(16).padStart(6, '0')}`;
const eyes = (l = 26, r = 38, y = 29): string =>
  `<g fill="${INK}" stroke="none"><circle cx="${l}" cy="${y}" r="2.4"/><circle cx="${r}" cy="${y}" r="2.4"/></g>`;
const line = (d: string): string => `<path d="${d}" fill="none"/>`;

/** The face, and the piece in front of it, by rider id: 0 is Mate. */
const FACE: readonly string[] = [
  // Mate: a plain smile
  `${eyes()}${line('M26 37q6 5 12 0')}`,
  // Bumper: brows down, shoulder pads
  `${eyes()}${line('M21 24l8 3M43 24l-8 3M27 39h10')}<g fill="#d23c3c"><path d="M4 57q1-12 13-10l3 7-9 6z"/><path d="M60 57q-1-12-13-10l-3 7 9 6z"/></g>`,
  // Wobbles: eyes that do not agree, all grin, a springy antenna
  `<g fill="#fff"><circle cx="26" cy="28" r="4.500"/><circle cx="39" cy="28" r="4.500"/></g>${eyes(27.5, 36.5, 28)}<path d="M23 36h18q-2 7-9 7t-9-7z" fill="#fff"/>${line('M32 11l-3-2 6-2-6-2')}<circle cx="32" cy="4" r="3" fill="#ff5fb0"/>`,
  // Dent: a bandage round the head, a plaster, and a grudge
  `<path d="M16.500 22q15-9 31-4l.5 6q-16-5-31 5z" fill="#f6f2e6"/>${eyes(26, 38, 31)}${line('M27 41q5-5 11 0')}<g fill="#e8b088" stroke-width="1.400"><path d="M39 34l7 5-1.500 2-7-5z"/></g>`,
  // Sticker: a sideways smile, a backpack full of stickers over the shoulders
  `${eyes()}${line('M27 38q7 2 11-3')}<path d="M8 46h9v17H6zM47 46h9l2 17H47z" fill="#6b3fa0"/><g stroke="none"><path d="M9 50h5v5H9z" fill="#f4d23c"/><circle cx="53" cy="53" r="2.800" fill="#5fd0ff"/><path d="M50 58h5v3h-5z" fill="#ff5fb0"/></g>`,
  // Nugget: all helmet, with someone small in it
  `<circle cx="32" cy="28" r="22" fill="#18a39a"/><path d="M14 26q18-9 36 0-1 14-18 14T14 26z" fill="#d9a6e0"/>${eyes(27, 37, 30)}<circle cx="32" cy="35.500" r="1.800" fill="${INK}"/>${line('M22 12q5-3 10-3')}`,
  // Torque: half-shut eyes, a sure mouth, twin pipes with a flame each
  `${eyes(26, 38, 30)}${line('M21 27h10M33 27h10M27 38l10-2')}<g fill="#c8ccd4"><path d="M7 26h6v24H7zM51 26h6v24h-6z"/></g><g fill="#ff8a1e"><path d="M6 26l4-10 4 10zM50 26l4-10 4 10z"/></g>`,
  // Crumple: a greedy grin with a tooth out, a long scarf
  `${eyes()}<path d="M25 35h14q-1 6-7 6t-7-6z" fill="#fff"/>${line('M31 35v5M34 35v5')}<path d="M16 46q16 7 32 0l1 6q-17 7-34 0z" fill="#f4d23c"/><path d="M40 51l9 1 3 12H42z" fill="#d23c3c"/>`,
];

/** One of them, by rider id. `ours`: in the crew's teal and bib, a 2 on it for the twin that he is. */
export function portrait(id: number, ours: boolean): string {
  const [body, ride] = id ? [hex(ROSTER[id - 1].body), hex(ROSTER[id - 1].ride)] : [TEAL, hex(MATE_RIDE)];
  const bib = id
    ? line('M28.500 55q3.500-3 6 0 1 2.500-6 6.500h7')
    : `<path d="M25 56h14v4H25z" fill="${TEAL}" stroke="none"/>`;
  return (
    `<svg class="crface" viewBox="0 0 64 64" aria-hidden="true"><g stroke="${INK}" stroke-width="2.200" stroke-linejoin="round" stroke-linecap="round">` +
    `<path d="M7 65q0-18 25-18t25 18z" fill="${ours ? TEAL : ride}"/>` +
    `<path d="M32 11q15 0 15 17 0 9-5 14-4 4-10 4t-10-4q-5-5-5-14 0-17 15-17z" fill="${body}"/>` +
    // a crash dummy's own mark, on the forehead
    `<circle cx="32" cy="18" r="4" fill="#fff" stroke-width="1.400"/><path d="M32 18v-4a4 4 0 0 1 4 4zM32 18v4a4 4 0 0 1-4-4z" fill="${INK}" stroke="none"/>` +
    `${FACE[id]}${ours ? `<path d="M23 51h18v14H23z" fill="#fff"/>${bib}` : ''}</g></svg>`
  );
}

/** How each signs, on a line of 120 by 40. */
const HAND: readonly string[] = [
  'M6 26q20-20 40 0t60-8',
  // Bumper: block capitals, pressed hard
  'M8 8v24M8 8h12v11H8h14v13H8M34 8v24h14V8M60 32V8l8 14 8-14v24M88 8v24M88 8h14v11H88',
  // Wobbles: up, down, and off the line
  'M4 20q6-22 12 0t12 0 12 0 12 0 12 0 12 0 12 0 12 0 14 18',
  // Dent: a name with a hole knocked in it
  'M8 32V8q22 0 22 12T8 32M40 26h14q0-10-8-10t-7 9 14 6M66 32V16q12-4 13 4v12M94 6l-4 26 14-3M92 15h12',
  // Sticker: stuck to the end of the last letter, a star
  'M26 10Q8 6 10 15t14 9-16 7M36 8v20q3 6 10 3M32 16h14M92 6l4 9 10 1-8 6 3 10-9-6-9 6 3-10-8-6 10-1z',
  // Nugget: as small as it goes
  'M50 24v-6l5 6v-6M59 19v4q3 2 4 0v-4M71 19q-5 0-4 3t4 1v-1M80 22a2 2 0 1 0 .1 0',
  // Torque: one long stroke, very sure of itself
  'M6 10h44M28 10q2 20-12 24M40 28q30-26 34-8t44-14M54 36L114 28',
  // Crumple: an X, and a second one because the pen is his now
  'M20 8l24 24M44 8L20 32M70 8l24 24M94 8L70 32',
];
export const hand = (id: number): string =>
  `<svg class="crhand" viewBox="0 0 120 40" aria-hidden="true"><path pathLength="100" d="${HAND[id]}"/></svg>`;

export const starRow = (n: number, most: number, fresh = 0): string =>
  `<span class="crstars" role="img" aria-label="${num(n)}/${num(most)}">${Array.from(
    { length: most },
    (_, i) => `<i class="${i < n ? 'on' : ''}${i + 1 === fresh ? ' fresh' : ''}">${icon('star')}</i>`,
  ).join('')}</span>`;

const one = (n: number): string => new Intl.NumberFormat(getLang(), { maximumFractionDigits: 1 }).format(n);

const LABEL: Partial<Record<keyof Add, () => string>> = {
  attack: () => w('attack'),
  defence: () => w('defence'),
  top: () => t('upTop'),
  push: () => w('push'),
  cash: () => w('cash'),
  data: () => w('data'),
  chain: () => w('chain'),
};
/** A supporter's numbers as [what, how much]: permille as percent, thousandths of a m/s as km/h. */
export function supportLines(save: Save, id: number, stars: number): [string, string][] {
  const out: [string, string][] = [];
  const add = supportOf(save, id, stars);
  for (const [k, n] of Object.entries(add))
    if (typeof n === 'number')
      out.push([LABEL[k as keyof Add]?.() ?? '', k === 'top' ? `+${one(n * 0.0036)} ${t('kmh')}` : `+${one(n / 10)}%`]);
  return out;
}
/** The same as a wingman: what he hits with and stands up to, of what the season's rivals do. */
export function wingLines(id: number, stars: number): [string, string][] {
  const [hit, tough] = wingPower(id, stars);
  return [
    [w('attack'), `${one(hit * 100)}%`],
    [w('defence'), `${one(tough * 100)}%`],
  ];
}
export const cardWord = (): string => coreWord('cards');
