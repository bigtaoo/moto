// G01: the crash lab's rows on a results card, one a department at most, in registry order. Each comes from
// its department's own chunk (`Shell.row`) with that department's words; one that does not come leaves its
// place empty and the others stand. In a chunk of its own, fetched after the race (src/view/labBits.ts).

import '../../style.lab.css';
import { load } from '../../lazy';
import { loadWords } from '../../i18n/lab';
import type { LabEnd } from '../../lab/core/run';
import { deptOn } from '../../remote';

/** The rows of `e` in a box, or null when no department has anything to say. */
export async function makeRows(e: LabEnd): Promise<HTMLElement | null> {
  if (!('finish' in e)) return null; // X02: a race the lab did not settle
  // P13: a department that is switched off has paid as ever, and says nothing: its row has a button to its page. Those
  // without a page (`core`, `lobby`) have no switch
  const notes = e.notes.filter(({ shell }) => !shell.page || deptOn(shell.id));
  // a row may name another department's upgrade (Step.name), so all their words are in before any is drawn
  const words = Promise.all(['core' as const, ...notes.map((n) => n.shell.id)].map((id) => loadWords(id)));
  const mods = await Promise.all(
    notes.map(({ shell, note }) =>
      shell.row
        ? load(`lab.${shell.id}.row`, shell.row, { loud: false }).then((m) => m && { row: m.row, note })
        : Promise.resolve(null),
    ),
  );
  await words;
  const box = document.createElement('div');
  box.className = 'labrows';
  for (const m of mods) {
    try {
      const el = m?.row({ save: e.save, finish: e.finish, note: m.note, changed: e.changed });
      if (el) box.append(el);
    } catch (err) {
      // reported by the window's handler (src/errorReport.ts), and the other rows go on
      queueMicrotask(() => {
        throw err;
      });
    }
  }
  return box.childElementCount ? box : null;
}

/** Under the cup card's row of plates; over the cash line of the others. */
export function place(card: HTMLElement, rows: HTMLElement): void {
  const plates = card.querySelector('.dayrow');
  if (plates) plates.after(rows);
  else card.querySelector('.cashline')?.before(rows);
}
