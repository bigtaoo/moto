// G01: opening a department's page: its code, its rules, its words and its part of the save first, then the
// page. A page asked for by a tap: if a chunk does not come the player is told so and stays where they are,
// and the same button can be tapped again (src/lazy.ts). The way in is a plate in the lobby (G09,
// src/view/lab/lobbyPage.ts), or `__game.lab(id)` in a dev or bot build. The first time, a sign stands in front.

import type { Save } from '../../meta';
import { storeSave } from '../../meta';
import { load, renew, stuck } from '../../lazy';
import { loadWords } from '../../i18n/lab';
import { loadLate } from '../../i18n/late';
import { gameNow } from '../../clock';
import { fill, num } from '../../i18n';
import { event } from '../../funnel';
import { deptOn } from '../../remote';
import { Around } from './around';
import type { DeptId } from './dept';
import { doorsOf, NEWS_N, readNews, seenOf } from './doors';
import { setPage } from './pages';
import { lab as game, type Lab } from './run';

/** X06: a task to itself for what follows. */
const apart = (): Promise<void> => new Promise((r) => setTimeout(r));

/** The page about to be laid over `app` is the player's screen, `lab_<name>`, until no more pages are up than now
 *  (§3.3.209). */
export function onPage(name: DeptId, app: HTMLElement): void {
  const up = app.getElementsByClassName('subpage');
  const under = up.length;
  setPage(`lab_${name}`, () => up.length > under);
}

/** P15: the "what's new" page is up (src/view/lab/newsPage.ts), and that is reading it. */
export function newsOpened(save: Save): void {
  const unread = readNews(save);
  if (unread) storeSave(save);
  event('news_open', { ver: NEWS_N, new: unread ? 1 : 0 });
}

/** P08: the starter pack's line has had its one visit to the lobby (src/view/lab/storeDoor.ts). */
export function starterTold(save: Save): void {
  save.mon.starterTold = true;
  storeSave(save);
}

/** X02: what says that a tap is still waiting, and takes it back: the view's (src/view/lab/lobbyPage.ts sets it). */
export const waitNote = { say: () => {}, off: () => {} };

/** `p`, with the note up from the first moment the wait can be noticed until it is through. */
async function waiting<T>(p: Promise<T>): Promise<T> {
  const say = (): void => {
    waitNote.say();
    shown = true;
  };
  let shown = false;
  const first = setTimeout(say, 400);
  const more = setInterval(say, 4000); // the note goes by itself after a while
  const got = await p;
  clearTimeout(first);
  clearInterval(more);
  if (shown && got) waitNote.off(); // or it says by now what went wrong (src/lazy.ts)
  return got;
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
  // P13: switched off since its button was drawn (the title's licence plate is up before the switches are in): the button
  // goes, by the player's own tap
  if (!deptOn(id)) {
    redraw();
    return false;
  }
  await apart(); // the tap itself is done with
  const all = async () => {
    // to ask for a chunk costs time by itself, and each is asked for in a task of its own (X06)
    const more: Promise<unknown>[] = [];
    const ask = <T>(p: Promise<T>): Promise<T> => {
      p.catch(() => {}); // `Promise.all` is what hears of it
      more.push(p);
      return p;
    };
    const m = ask(page());
    for (const words of ['core', 'lobby', id] as const) {
      await apart();
      ask(loadWords(words));
    }
    await apart();
    ask(loadLate());
    await apart();
    ask(lab.preload(true));
    await Promise.all(more);
    if (!lab.has(id)) throw new Error(`lab.${id}`); // `preload` is quiet, and this page cannot do without
    return await m;
  };
  // §3.3.216: the sign with the page, not after it
  const door = lab.shell('lobby')?.sign;
  const sign = door && !seenOf(save).includes(id) ? load('lab.sign', door, { loud: false }) : null;
  const m = await waiting(load(`lab.${id}.page`, all));
  if (!m) return false;
  await apart(); // the chunks have just been run
  if (!lab.open(save, id, gameNow())) return false;
  // a page opened before the first race with the lab in: the departments' first pay comes first
  const paid = lab.enter(save, gameNow());
  const first = !doorsOf(save).seen.includes(id); // after `enter`: reading it makes the lobby's part
  const s = first ? await sign : null; // the page opens without its sign if that did not come
  if (first) doorsOf(save).seen.push(id);
  if (paid || first) storeSave(save);
  await apart();
  // what every page asks for first, and costs the most the first time: the way numbers and plurals are written here, and
  // all that is on in the lab. Each in a task of its own, before the page's own (X06)
  num(0);
  await apart();
  fill('{n|a|b}', { n: 0 });
  await apart();
  lab.adds(save, gameNow());
  await apart();
  event('lab_open', { dept: id, new: first ? 1 : 0 });
  const around = new Around(app, save, redraw);
  const changed = (): void => {
    storeSave(save);
    around.changed();
  };
  const enter = (): void =>
    around.open(() => m.open({ app, save, changed, go: (to) => void openDept(to, save, app, redraw, lab) }), first);
  onPage(id, app);
  // the first time its ring goes: drawn when the page goes
  if (s) around.open(() => s.sign(app, id, enter), first, true);
  else enter();
  return true;
}

/** The lab as the lobby needs it: every department's rules in, if they come (`Lab.whole`), and those that open
 *  here for the first time given their part of the save. */
export async function readyLab(save: Save, lab: Lab = game): Promise<Lab> {
  if (stuck()) renew(); // X02: a tap
  await lab.preload(true);
  if (lab.enter(save, gameNow())) storeSave(save);
  return lab;
}
