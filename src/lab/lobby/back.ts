// P05: the lab's part of the return page (src/back.ts): the sponsors' purse and the league's week, read as they stand
// at a moment, and taken by their own rules. Fetched only for a player who has one of the two (`labMayTell`).

import type { LabBack, PurseRow, WeekRow } from '../../back';
import { gameNow } from '../../clock';
import type { Save } from '../../meta';
import { weekEnd, weekOf } from '../../weekly';
import { lab } from '../core/run';
import { hasPart } from '../core/state';
import { placeOf, turn } from '../league/rules';
import { type Last, leagueOf } from '../league/state';
import { moveOf, prizeOf } from '../league/table';
import { DOUBLE_FROM, purse, TAKE_FROM } from '../sponsor/idle';
import { idleMore, take } from '../sponsor/rules';

function purseAt(save: Save, at: number): PurseRow | null {
  if (!hasPart(save, 'sponsor') || !lab.open(save, 'sponsor', at)) return null;
  const { cash, hours, cap, full } = purse(save, at, idleMore(save, at));
  const due = hours >= TAKE_FROM && cash > 0;
  return { cash, hours, cap, full, due, twice: due && hours >= DOUBLE_FROM };
}

function weekAt(save: Save, at: number): WeekRow | null {
  if (!hasPart(save, 'league') || !lab.open(save, 'league', at)) return null;
  const p = leagueOf(save);
  if (!p.top.length || p.paid.includes(p.w)) return null;
  const over = p.w < weekOf(at);
  const place = placeOf(p, over ? weekEnd(p.w) : at);
  const { boxes, gear } = prizeOf(place);
  return { over, w: p.w, g: p.g, place, boxes, gear, move: moveOf(p.g, place) };
}

/** The two rows at `at`. The rules of every department have to be in (`lab.preload`): some let the purse run on. */
export const labBack = (save: Save, at: number): LabBack => ({ purse: purseAt(save, at), week: weekAt(save, at) });

/** Empty the purse as it stood at `at`, doubled for an ad. What it paid; nothing the second time. */
export const takeIdle = (save: Save, at: number, twice = false): number => take(save, twice, at);

/** Close the league's finished week, now: a week is never closed by a clock that has gone back. Null when it is paid. */
export const closeWeek = (save: Save): Last | null => turn(save, gameNow());
