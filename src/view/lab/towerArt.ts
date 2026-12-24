// G19: how the tower looks: a picture for each condition, and ten windows of the building at a time. All of it is
// drawn here, as SVG and CSS (src/style.tower.css).

import { num, t } from '../../i18n';
import { wordsOf } from '../../i18n/lab';
import type { TowerKey } from '../../i18n/lab/tower/en.tower';
import type { Floor, Kind } from '../../lab/tower/floors';
import { floorOf } from '../../lab/tower/floors';
import { bits, cleared, starsIn, type Tower, weekly } from '../../lab/tower/run';
import { BOSS_EVERY, FALLS, FLOORS } from '../../lab/tower/table';
import { icon } from '../icons';

const w = wordsOf<TowerKey>('tower');

const BAT =
  '<path d="M8 32l3 3 5-6c6-3 14-9 17-15 2-4-3-9-7-7-6 3-12 11-15 17z" fill="var(--orange)"/><path d="M6 31l6 6" fill="none"/>';
const PICS: Record<Kind, string> = {
  cone: '<path d="M17 5h6l8 26H9z" fill="var(--orange)"/><path d="M14 15h12l3 8H11z" fill="var(--paper)"/><path d="M4 31h32v5H4z" fill="var(--orange)"/>',
  heads:
    '<path d="M14 28h12l3 9H11z" fill="var(--blue)"/><circle cx="20" cy="17" r="14" fill="var(--yellow)"/><path d="M14 13v3M26 13v3M12 21c4 6 12 6 16 0" fill="none"/>',
  steady:
    '<g transform="rotate(-35 20 20)"><rect x="3" y="12" width="34" height="16" rx="8" fill="var(--orange)"/><path d="M14 12h12v16H14z" fill="var(--paper)"/><path d="M18 17v.1M22 17v.1M18 23v.1M22 23v.1" stroke-linecap="round"/></g>',
  down: '<path d="M20 2l4 8 9-4-3 9 8 5-8 5 3 9-9-4-4 8-4-8-9 4 3-9-8-5 8-5-3-9 9 4z" fill="var(--yellow)"/><path d="M20 11v13M14 19l6 7 6-7" fill="none"/>',
  shake:
    '<path d="M9 30V20a11 11 0 0 1 22 0v10z" fill="var(--blue)"/><path d="M5 30h30v6H5z" fill="var(--paper)"/><path d="M20 2v4M4 9l4 3M36 9l-4 3" fill="none"/>',
  bat: BAT,
  push: '<path d="M27 4h9v32h-9zM27 14h9M27 25h9" fill="var(--orange)"/><path d="M4 16h10V9l11 11-11 11v-7H4z" fill="var(--yellow)"/>',
  near: '<path d="M6 21l4-10h20l4 10v11H6z" fill="var(--red)"/><path d="M12 14h16l2 7H10z" fill="var(--paper)"/><path d="M8 32v4h5v-4M27 32v4h5v-4M10 26h4M26 26h4" fill="var(--ink)"/>',
  jump: '<path d="M4 35h20V21z" fill="var(--orange)"/><path d="M8 17C14 5 26 4 32 17M26 14l6 4 4-7" fill="none"/>',
  chain:
    '<g fill="none"><rect x="3" y="14" width="16" height="12" rx="6"/><rect x="21" y="14" width="16" height="12" rx="6"/><path d="M14 20h12"/></g>',
  bats: `${BAT}<g transform="matrix(-1 0 0 1 40 0)">${BAT}</g>`,
  first:
    '<path d="M10 5h20v11a10 10 0 0 1-20 0z" fill="var(--yellow)"/><path d="M10 8H4c0 7 3 10 7 10M30 8h6c0 7-3 10-7 10M20 26v5M12 35h16v-4H12z" fill="none"/>',
  boss: '<path d="M4 32L3 11l9 8 8-13 8 13 9-8-1 21z" fill="var(--yellow)"/><path d="M12 26h16" fill="none"/>',
};
export const kindPic = (k: Kind): string =>
  `<svg class="topic" aria-hidden="true" viewBox="0 0 40 40"><g stroke="var(--ink)" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${PICS[k]}</g></svg>`;

/** Floor `no`'s name; past the top, 1 to 10 of the week's. */
export const floorName = (no: number): string => (no > FLOORS ? w('week', { n: no - FLOORS }) : w('floor', { n: no }));

/** The condition in words, without the place it takes besides. */
function condition(f: Floor): string {
  const n = f.want;
  switch (f.kind) {
    case 'cone':
      return w('cone');
    case 'heads':
      return w('top', { n });
    case 'steady':
      return w('falls', { n });
    case 'down':
    case 'bats':
      return w('downs', { n });
    case 'first':
      return w('win');
    case 'shake':
      return w('shake');
    case 'boss':
      return w('boss');
    default:
      return w(f.kind, { n });
  }
}

/** Whether the place is the condition itself. */
export const placeOnly = (f: Floor): boolean => f.kind === 'heads' || f.kind === 'first';

/** What a floor takes to be cleared: its first star. The plate in the race says it too. */
export const ruleOf = (f: Floor): string =>
  [condition(f), ...(placeOnly(f) || f.kind === 'boss' ? [] : [w('top', { n: f.place })])].join(' · ');

/** The three stars in words. */
export const starRules = (f: Floor): string[] => [ruleOf(f), w('falls', { n: FALLS }), w('downs', { n: f.downs })];

/** What is out of the ordinary on the floor's road. */
export const twist = (f: Floor): string => (f.mutator ? t(`mut_${f.mutator}`) : '');

const pips = (b: number): string =>
  `<i class="topips">${[0, 1, 2].map((k) => `<i${k < starsIn(b) ? ' class="on"' : ''}></i>`).join('')}</i>`;

/** Block `b`'s ten floors, the higher five over the lower; `next` is the floor to clear, `at` the one looked at. */
export function windowsHtml(t: Tower, b: number, at: number, next: number | null, week: number): string {
  const one = (no: number): string => {
    const top = no > FLOORS;
    const won = top ? no <= FLOORS + weekly(t, week) : no <= cleared(t);
    const f = floorOf(no, week);
    const how = won ? 'won' : no === next ? 'next' : 'shut';
    const mark = how === 'shut' && f.kind !== 'boss' ? icon('lock') : kindPic(f.kind);
    return `<button class="towin ${how}${no === at ? ' at' : ''}" data-no="${no}" aria-pressed="${no === at}" aria-label="${floorName(no)}">${mark}<b>${num(top ? no - FLOORS : no)}</b>${won && !top ? pips(bits(t, no)) : ''}</button>`;
  };
  const row = (from: number): string => Array.from({ length: 5 }, (_, i) => one(from + i)).join('');
  const first = b * BOSS_EVERY + 1;
  return `<div class="towins">${row(first + 5)}${row(first)}</div>`;
}
