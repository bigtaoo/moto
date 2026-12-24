// G20: the results card's line on the league: the week turned over at this race, and how it ended. Nothing to
// press; what it gave is on the league's page.

import '../../style.leaguerow.css';
import { ord, t } from '../../i18n';
import { wordsOf } from '../../i18n/lab';
import type { LeagueKey } from '../../i18n/lab/league/en.league';
import type { RowCtx } from '../../lab/core/dept';
import type { Last } from '../../lab/league/state';
import { deptIcon } from './deptIcons';

const w = wordsOf<LeagueKey>('league');

export function row(c: RowCtx): HTMLElement | null {
  const l = c.note as Last | undefined;
  if (!l) return null;
  const g = w('group', { g: w(`g${l.g + l.move}` as LeagueKey) });
  const el = document.createElement('div');
  el.className = `lableague${l.move > 0 ? ' rose' : ''}`;
  el.innerHTML = `${deptIcon('league')}<span>${w('last')}: <b>${t('place', { o: ord(l.place) })}</b></span><span>${
    l.move > 0 ? w('rose', { g }) : l.move < 0 ? w('fell', { g }) : w('stay')
  }</span>`;
  return el;
}
