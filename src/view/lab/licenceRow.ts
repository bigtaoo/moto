// G10: the results card's line on the licence: how the single race went, an exam that is due, a licence that
// waits, or a cup the player is strong enough to settle in one race. With the way to the office's page.

import '../../style.licence.css';
import { gameNow } from '../../clock';
import { t } from '../../i18n';
import { className, wordsOf } from '../../i18n/lab';
import type { LicenceKey } from '../../i18n/lab/licence/en.licence';
import type { RowCtx } from '../../lab/core/dept';
import { openDept } from '../../lab/core/open';
import { classOf } from '../../lab/core/price';
import { hasPart } from '../../lab/core/state';
import { type Marked, officeOf, paperOf, skipDue } from '../../lab/licence/rules';
import type { Save } from '../../meta';
import { examDue } from '../../rebirthRule';
import { deptIcon } from './deptIcons';

const w = wordsOf<LicenceKey>('licence');

/** What there is to say, and whether it is good news; null for an ordinary race. */
function says(save: Save, note: Marked | null): { text: string; good: boolean } | null {
  if (officeOf(save).passed) return { text: w('passed', { c: className(classOf(save) + 1) }), good: true };
  if (note?.paper === 'exam' && !note.won) return { text: w('rowFail'), good: false };
  if (examDue(save) && !paperOf(save)) return { text: `${t('rbTitle')} · ${t('rbTitleTip')}`, good: true };
  if (note?.paper === 'skip') return { text: w(note.won ? 'rowWon' : 'rowLost'), good: note.won };
  return skipDue(save, gameNow()) ? { text: w('rowSkip'), good: true } : null;
}

export function row(c: RowCtx): HTMLElement | null {
  const save = c.save as Save;
  if (!hasPart(save, 'licence')) return null; // it never opened: reading it would make it
  const s = says(save, (c.note as Marked | null | undefined) ?? null);
  if (!s) return null;
  let el: HTMLElement = document.createElement('div');
  el.className = `lablic${s.good ? ' got' : ''}`;
  el.innerHTML = `${deptIcon('licence')}<span>${s.text}</span><button class="shift">${w('open')}</button>`;
  const b = el.querySelector<HTMLButtonElement>('button');
  const app = document.getElementById('app');
  if (b && app)
    b.onclick = () => {
      b.disabled = true; // until the page is there: a second tap would open it twice
      const again = (): void => {
        const now = row(c);
        if (!now) return el.remove();
        el.replaceWith(now);
        el = now;
      };
      void openDept('licence', save, app, again).then(() => (b.disabled = false));
    };
  return el;
}
