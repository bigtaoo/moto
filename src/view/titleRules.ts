// T06 (§3.3.123): the title card's choices, apart from its HTML so the tests can hold them: which one thing
// the card offers today, which entries carry a dot (only something to take or spend), and which system this
// race opened that lives on the More page.

import type { Save } from '../meta';
import { rows } from '../daily';
import { dailyRaceOpen } from '../dailyRace';
import { isOpen, openedBy, type Sys } from '../opens';
import { colOf } from '../col';
import { weekRows } from '../weekly';
import { PAGES, pageDone } from '../book';

/** Today's challenges: how many are done, and whether today's race is still to ride. */
export function dailyTile(save: Save): { done: number; of: number; race: boolean } {
  const rs = rows(save.daily);
  return { done: rs.filter((r) => r.done).length, of: rs.length, race: dailyRaceOpen(save) && save.drace.runs === 0 };
}

/** The week's tasks: how many are done, of how many. */
export function weekLeft(save: Save): { done: number; of: number } {
  const rs = weekRows(colOf(save).wk);
  return { done: rs.filter((r) => r.done).length, of: rs.length };
}

export type Today = 'race' | 'daily' | 'week' | null;

/** The one thing on the card: today's race not ridden, else challenges not done, else week tasks not done. */
export function todayPick(save: Save): Today {
  if (!isOpen(save, 'daily')) return null;
  const d = dailyTile(save);
  if (d.race) return 'race';
  if (d.done < d.of) return 'daily';
  if (!isOpen(save, 'week')) return null;
  const w = weekLeft(save);
  return w.done < w.of ? 'week' : null;
}

/** A finished page of the book whose prize has not been taken. */
export function bookHas(save: Save): boolean {
  if (!isOpen(save, 'book')) return false;
  const c = colOf(save);
  return PAGES.some((p) => !c.book.includes(p) && pageDone(save, c, p));
}

/** The systems that live on the More page (the rest are the garage's tabs, or the card's own today tile). */
const ON_MORE: Sys[] = ['shift', 'launch', 'free', 'week', 'book', 'track', 'events'];

/** The More-page system the race just finished opened (and an older save did not have already), if any. */
export function freshSys(save: Save): Sys | null {
  const s = openedBy(save.races);
  return s && ON_MORE.includes(s) && !save.open.includes(s) ? s : null;
}
