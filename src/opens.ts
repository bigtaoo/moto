// T06 (§3.3.123): which race opens which system, in one table. Before this the gates were spread over five
// files and a new player's race 2 and race 3 each opened four or five things at once; now every race up to
// the tenth opens at most one, in the order of what brings a player back (docs/设计.md). The upgrades are in
// the garage from the start and are not in the table.
//
// The races counted are cup races finished (`save.races`), which a rebuild keeps.

import type { Save } from './meta';

/** Cup races finished before each system opens. */
export const OPEN_AT = {
  daily: 2,
  rides: 3,
  shift: 4,
  launch: 5,
  free: 6,
  week: 7,
  looks: 8,
  pit: 9,
  book: 10,
  // T11 (§3.3.134): the progress track and the timed events, late enough that a new player's first ten races
  // stay as T06 laid them out; the welcome back rides on the week (it is about coming back too)
  track: 11,
  events: 12,
} as const;

export type Sys = keyof typeof OPEN_AT;
export const SYSTEMS = Object.keys(OPEN_AT) as Sys[];

/** The table before T06: an older save that had a system open keeps it (save v6, src/saveVersions.ts). */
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

/** What the old table had open at `races` that the new one does not yet: the systems an older save keeps. */
export const keptAt = (races: number): Sys[] => SYSTEMS.filter((s) => races >= OLD_AT[s] && races < OPEN_AT[s]);

/** Whether `sys` is open for this save. */
export const isOpen = (save: Pick<Save, 'races' | 'open'>, sys: Sys): boolean =>
  save.races >= OPEN_AT[sys] || save.open.includes(sys);

/** The system this race opened (`races` just finished), if any: at most one by construction. */
export const openedBy = (races: number): Sys | null => SYSTEMS.find((s) => OPEN_AT[s] === races) ?? null;
