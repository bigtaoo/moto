// T06: what each system in the unlock table (src/opens.ts) is called, with its icon: the results' beat on
// the race that opens it and the title's "new" mark on the More button. First-screen words only (the title
// reads them); what each one is for is a late-table line the beat reads (src/view/resultBeat.ts).

import { icon, type IconName } from './icons';
import { t, type Key } from '../i18n';
import type { Sys } from '../opens';

/** The systems that are tabs of the garage: their beat says "new in the garage". */
export const GARAGE_TAB: Sys[] = ['rides', 'looks', 'pit'];

const NAME: Record<Sys, Key> = {
  daily: 'daily',
  rides: 'rides',
  shift: 'shiftGo',
  launch: 'launchGo',
  free: 'freeRace',
  week: 'nmWeek',
  looks: 'looks',
  pit: 'nmPit',
  book: 'nmBook',
  track: 'nmTrack',
  events: 'nmEvents',
};

const ICON: Record<Sys, IconName> = {
  daily: 'bang',
  rides: 'wrench',
  shift: 'target',
  launch: 'burst',
  free: 'flag',
  week: 'flag',
  looks: 'wrench',
  pit: 'wrench',
  book: 'star',
  track: 'up',
  events: 'flame',
};

/** The system's name, with its icon. */
export const sysName = (s: Sys): string => `${icon(ICON[s])} ${t(NAME[s])}`;
