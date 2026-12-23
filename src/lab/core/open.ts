// G01: opening a department's page: its code, its rules, its words and its part of the save first, then the
// page. A page asked for by a tap: if a chunk does not come the player is told so and stays where they are,
// and the same button can be tapped again (src/lazy.ts). The way in is the lobby's (G09); until it is built,
// `__game.lab(id)` in a dev or bot build.

import type { Save } from '../../meta';
import { storeSave } from '../../meta';
import { load } from '../../lazy';
import { loadWords } from '../../i18n/lab';
import { loadLate } from '../../i18n/late';
import type { DeptId } from './dept';
import { lab as game, type Lab } from './run';

/** Open the page of `id` over `app`; `redraw` when it has changed the save. False: not built, or a chunk did
 *  not come. */
export async function openDept(
  id: DeptId,
  save: Save,
  app: HTMLElement,
  redraw: () => void = () => {},
  lab: Lab = game,
): Promise<boolean> {
  const page = lab.shell(id)?.page;
  if (!page) return false;
  const all = async () => {
    const [m] = await Promise.all([page(), loadWords('core'), loadWords(id), loadLate(), lab.preload()]);
    if (!lab.has(id)) throw new Error(`lab.${id}`); // `preload` is quiet, and this page cannot do without
    return m;
  };
  const m = await load(`lab.${id}.page`, all);
  if (!m) return false;
  // a page opened before the first race with the lab in: the departments' first pay comes first
  if (lab.enter(save)) storeSave(save);
  m.open({
    app,
    save,
    changed() {
      storeSave(save);
      redraw();
    },
    go: (to) => void openDept(to, save, app, redraw, lab),
  });
  return true;
}
