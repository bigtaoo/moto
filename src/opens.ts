// T06 (§3.3.123): which race opens which system, in one table. Before this the gates were spread over five
// files and a new player's race 2 and race 3 each opened four or five things at once. The upgrades are in the
// garage from the start and are not in the table.
//
// G09 (§3.3.181): the crash lab's departments open by the same count, so the order was laid out again around
// them (docs/养成系统方案.md §8.4): at most one of the systems a race, and at most two departments. A career
// that had a system open under an older table keeps it (`keptAt`, src/saveVersions.ts).
//
// §3.3.212: the day's tasks come with race 1 (nothing else did) and the flea market with race 21, between the
// ramp-up's last systems and the gear store: something new in each of the first twelve races, within the hour after.
//
// §3.3.273: the lobby and the mod bay came with race 4, and more than half of those who finished race 2 were gone by
// then. Both are open from race 2, where the first crate has the cards for a star; the book took the place of what
// used to be new in race 5.
//
// The races counted are cup races finished (`save.races`), which a rebuild keeps.

import type { Save } from './meta';
import type { DeptId } from './lab/core/dept';

/** Cup races finished before each system opens. */
export const OPEN_AT = {
  daily: 1,
  rides: 3,
  book: 5,
  shift: 7,
  looks: 9,
  pit: 10,
  launch: 11,
  week: 12,
  free: 16,
  track: 20,
  events: 22,
} as const;

/** From here on the title's More button is the lab's lobby (src/view/lab/lobbyPage.ts): not before, a new
 *  player's first race is its results and the next race, and nothing in between. */
export const LOBBY_AT = 2;

/** A career with this many races behind it when the lab first came is older than the lab: it is eased into it
 *  (src/lab/core/build.ts) and has news to read (src/lab/lobby/rules.ts). A count of its own (§3.3.273): the doors
 *  opening earlier made nobody's career older. */
export const OLD_FROM = 4;

/** Whether the More button is the lab's door for this save. */
export const labOpen = (save: Pick<Save, 'races'>): boolean => save.races >= LOBBY_AT;

/** The same for the departments of the lab. One that is not here opens by a rule of its own (`Rules.open`,
 *  src/lab/core/dept.ts); one without a page has no place anywhere (src/lab/core/run.ts `open`). */
export const DEPT_AT: Partial<Record<DeptId, number>> = {
  box: 2,
  lobby: LOBBY_AT,
  archive: 4,
  mods: 2,
  research: 6,
  sponsor: 8,
  crew: 14,
  trophy: 18,
  gear: 25,
  rally: 25,
  market: 21,
  tower: 35,
  league: 45,
  hunt: 60,
};

export type Sys = keyof typeof OPEN_AT;
export const SYSTEMS = Object.keys(OPEN_AT) as Sys[];

/** The table before T06 (saves up to v5). */
export const OLD_AT: Record<Sys, number> = {
  daily: 1,
  rides: 2,
  shift: 3,
  launch: 2,
  free: 3,
  week: 3,
  looks: 3,
  pit: 6,
  book: 1,
  // not in the old table: no older save had them
  track: 99,
  events: 99,
};

/** T06's table (save v6). */
export const T06_AT: Record<Sys, number> = {
  daily: 2,
  rides: 3,
  shift: 4,
  launch: 5,
  free: 6,
  week: 7,
  looks: 8,
  pit: 9,
  book: 10,
  track: 11,
  events: 12,
};

/** What the table `was` had open at `races` that today's does not yet: the systems an older save keeps. */
export const keptAt = (races: number, was: Record<Sys, number>): Sys[] =>
  SYSTEMS.filter((s) => races >= was[s] && races < OPEN_AT[s]);

/** Whether `sys` is open for this save. */
export const isOpen = (save: Pick<Save, 'races' | 'open'>, sys: Sys): boolean =>
  save.races >= OPEN_AT[sys] || save.open.includes(sys);

/** The system this race opened (`races` just finished), if any: at most one by construction. */
export const openedBy = (races: number): Sys | null => SYSTEMS.find((s) => OPEN_AT[s] === races) ?? null;

/** Whether a player can be welcomed back at all. G09: on a count of its own, it used to open with the week,
 *  and what greets a player who was away does not wait for that one's new place. */
export const WB_FROM = 7;
export const welcomeOpen = (save: Pick<Save, 'races' | 'open'>): boolean =>
  save.races >= WB_FROM || isOpen(save, 'week');
