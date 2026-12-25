// G01: opening a department's page: its code, its rules, its words and its part of the save first, then the
// page. A page asked for by a tap: if a chunk does not come the player is told so and stays where they are,
// and the same button can be tapped again (src/lazy.ts). The way in is a plate in the lobby (G09,
// src/view/lab/lobbyPage.ts), or `__game.lab(id)` in a dev or bot build. The first time, a sign stands in front.

import type { Save } from '../../meta';
import { storeSave } from '../../meta';
import { load } from '../../lazy';
import { loadWords } from '../../i18n/lab';
import { loadLate } from '../../i18n/late';
import { money } from '../../i18n';
import { gameNow } from '../../clock';
import { event } from '../../funnel';
import type { DeptId } from './dept';
import { doorsOf, seenOf } from './doors';
import { setPage } from './pages';
import { lab as game, type Lab } from './run';

/** The page about to be laid over `app` is the player's screen, `lab_<name>`, until no more pages are up than now
 *  (§3.3.209). */
export function onPage(name: DeptId, app: HTMLElement): void {
  const up = app.getElementsByClassName('subpage');
  const under = up.length;
  setPage(`lab_${name}`, () => up.length > under);
}

/** Open the page of `id` over `app`; `redraw` when it has changed the save. False: it has no page, is not
 *  open to this save, or a chunk did not come. */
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
    const [m] = await Promise.all([
      page(),
      loadWords('core'),
      loadWords('lobby'),
      loadWords(id),
      loadLate(),
      lab.preload(true),
    ]);
    if (!lab.has(id)) throw new Error(`lab.${id}`); // `preload` is quiet, and this page cannot do without
    return m;
  };
  // §3.3.216: the sign with the page, not after it
  const door = lab.shell('lobby')?.sign;
  const sign = door && !seenOf(save).includes(id) ? load('lab.sign', door, { loud: false }) : null;
  const m = await load(`lab.${id}.page`, all);
  if (!m) return false;
  if (!lab.open(save, id, gameNow())) return false;
  // a page opened before the first race with the lab in: the departments' first pay comes first
  const paid = lab.enter(save, gameNow());
  const first = !doorsOf(save).seen.includes(id); // after `enter`: reading it makes the lobby's part
  const s = first ? await sign : null; // the page opens without its sign if that did not come
  if (first) doorsOf(save).seen.push(id);
  if (paid || first) storeSave(save);
  event('lab_open', { dept: id, new: first ? 1 : 0 });
  const enter = (): void =>
    m.open({
      app,
      save,
      changed() {
        storeSave(save);
        // opened from a results card: the cash on it is what is in the pocket now
        const cash = app.querySelector('.cashline > b');
        if (cash) cash.textContent = money(save.cash);
        redraw();
      },
      go: (to) => void openDept(to, save, app, redraw, lab),
    });
  onPage(id, app);
  if (s) s.sign(app, id, enter);
  else enter();
  if (first) redraw(); // its ring goes
  return true;
}

/** The lab as the lobby needs it: every department's rules in, if they come (`Lab.whole`), and those that open
 *  here for the first time given their part of the save. */
export async function readyLab(save: Save, lab: Lab = game): Promise<Lab> {
  await lab.preload(true);
  if (lab.enter(save, gameNow())) storeSave(save);
  return lab;
}
