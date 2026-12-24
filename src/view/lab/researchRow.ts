// G07: what the race was worth in crash data, on the results card, and what it was made of -- the falls first.
// Nothing to press; the spending is on the department's page.

import '../../style.research.css';
import { num, t } from '../../i18n';
import { coreWord } from '../../i18n/lab';
import { tl } from '../../i18n/late';
import type { RowCtx } from '../../lab/core/dept';
import type { Note } from '../../lab/research/rules';
import { deptIcon } from './deptIcons';

export function row(c: RowCtx): HTMLElement | null {
  const note = c.note as Note | undefined;
  if (!note?.data) return null;
  const d = note.deeds;
  const made = [
    d.falls ? tl('dRaceFalls', { n: d.falls }) : '',
    d.kos ? t('kos', { n: d.kos }) : '',
    d.shoves ? t('shoves', { n: d.shoves }) : '',
    d.near ? tl('nearMisses', { n: d.near }) : '',
  ].filter(Boolean);
  const el = document.createElement('div');
  el.className = 'labdata';
  el.innerHTML =
    `<b>${deptIcon('research')} +${num(note.data)} ${coreWord('data')}</b>` +
    made.map((s) => `<span>${s}</span>`).join('');
  return el;
}
