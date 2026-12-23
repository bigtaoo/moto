// G01: the crash lab's rows on a results card. This is all of it that comes with the card; the rows, their
// words and their styles are fetched after the race (src/view/lab/rows.ts), and nothing is fetched or drawn
// while no department has settled the race.

import { load } from '../lazy';
import type { LabEnd } from '../lab/core/run';

/** Put the lab's rows into a drawn card once they are in. The card is drawn again after a doubled prize or a
 *  purchase: rows that come in for a drawing that is gone are dropped, the new one asks for its own. Resolves when
 *  that is over, for the tests; the cards do not wait. */
export async function addLab(card: HTMLElement, end: Promise<LabEnd | null> | undefined): Promise<void> {
  const drawn = card.firstElementChild;
  const e = await end;
  if (!e?.notes.some((n) => n.shell.row)) return;
  const m = await load('labRows', () => import('./lab/rows'), { loud: false });
  const rows = await m?.makeRows(e);
  // still in the card, first or not: the cup card's toasts go in front of it (src/view/resultBeat.ts)
  if (rows && drawn && card.contains(drawn)) m?.place(card, rows);
}
