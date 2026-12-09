// Pieces the results cards share with the title card: a bill row, the shift button and the day's
// challenges. Split out of results.ts in S09.

import { icon } from './icons';
import { stage } from '../sim/ladder';
import { bountyPay } from '../shift';
import type { Save } from '../meta';
import type { DailyRow, Kind } from '../daily';
import { t, money, type Key } from '../i18n';

/** The secondary button that starts a security shift. */
export const shiftButton = (save: Save, cls = 'shift'): string =>
  `<button class="${cls}"><span>${icon('target')} ${t('shiftGo')}</span><small>${t('shiftTip', { n: bountyPay(stage(save.div, save.tier, save.endless).prize) })}</small></button>`;

const DAILY_NAMES: Record<Kind, Key> = {
  kos: 'dKos',
  shoves: 'dShoves',
  podium: 'dPodium',
  near: 'dNear',
  races: 'dRaces',
  chain: 'dChain',
  grudge: 'dGrudge',
};

/** The day's challenges as a list: done ones ticked, the others with their progress. */
export function dailyHtml(rows: DailyRow[], fresh: Kind[] = [], pay = 0, extra = ''): string {
  const items = rows
    .map((r) => {
      const cls = r.done ? (fresh.includes(r.kind) ? 'done new' : 'done') : '';
      const right = fresh.includes(r.kind) ? `+${money(pay)}` : r.done ? icon('star') : `${r.prog}/${r.goal}`;
      return `<div class="dc ${cls}"><span>${t(DAILY_NAMES[r.kind], { n: r.goal })}</span><b>${right}</b></div>`;
    })
    .join('');
  return `<div class="daily"><div class="cuphead">${t('daily')}</div>${items}${extra}</div>`;
}

/** One line of a bill: what, and what it paid. */
export const row = (a: string, b: string, cls = '') => `<div class="row ${cls}"><span>${a}</span><b>${b}</b></div>`;
