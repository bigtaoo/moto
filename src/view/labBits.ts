// G01: the crash lab's rows on a results card. This is all of it that comes with the card; the rows, their
// words and their styles are fetched after the race (src/view/lab/rows.ts), and nothing is fetched or drawn
// while no department has settled the race.

import { load } from '../lazy';
import { t } from '../i18n';
import { tl } from '../i18n/late';
import type { LabEnd } from '../lab/core/run';

/** Put the lab's rows into a drawn card once they are in. The card is drawn again after a doubled prize or a
 *  purchase: rows that come in for a drawing that is gone are dropped, the new one asks for its own. Resolves when
 *  that is over, for the tests; the cards do not wait. */
export async function addLab(card: HTMLElement, end: Promise<LabEnd | null> | undefined): Promise<void> {
  const drawn = card.firstElementChild;
  const e = await end;
  if (e === null) soon();
  // X02: the lab's part of this race is not paid, now or later, and the card says so; it needs no chunk for that
  if (e?.base && drawn && card.contains(drawn)) {
    const p = document.createElement('p');
    p.className = 'labbase';
    p.setAttribute('role', 'status');
    p.textContent = tl('labBase') || `${t('lab')}: ${t('loadFail')}`;
    (card.querySelector('.cashline') ?? card.querySelector('.dayrow'))?.before(p);
  }
  if (!e || !('finish' in e) || !e.notes.some((n) => n.shell.row)) return;
  const m = await load('labRows', () => import('./lab/rows'), { loud: false });
  const rows = await m?.makeRows(e);
  // still in the card, first or not: the cup card's toasts go in front of it (src/view/resultBeat.ts)
  if (rows && drawn && card.contains(drawn)) m?.place(card, rows);
}

/** X02: the first race's card is up and the lab opens with the next: its code comes now, when nothing else wants the
 *  line. */
function soon(): void {
  const go = () => void load('lab', () => import('../lab/core/run'), { loud: false }).then((m) => m?.lab.preload());
  if (typeof requestIdleCallback === 'function') requestIdleCallback(go, { timeout: 3000 });
  else setTimeout(go, 1000);
}
