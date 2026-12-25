// §3.3.216: who rides beside the player, out of the crew's record (./record.ts): all that the race's paint shop
// (src/view/looks.ts) and the garage's pit tab ask of it. A new player's first race asks too, so this file imports
// nothing of the lab's: with the record it brought six of the lab's chunks to a race three before the lab opens.

import type { Save } from '../../meta';
import { riderLabel } from '../../names';
import { ROSTER } from '../../sim/config';
import type { LabSave } from '../core/dept';

/** A rival's id: 1 to 7 (`RIVALS`, ./table.ts). */
export const rival = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 7;

const raw = (s: LabSave): { signed?: unknown; wing?: unknown } => {
  const crew: unknown = (s as Save).lab.crew;
  return typeof crew === 'object' && crew !== null ? crew : {};
};

/** The rivals under contract, in the order they signed. */
export const signedIn = (s: LabSave): number[] => {
  const { signed } = raw(s);
  return [...new Set(Array.isArray(signed) ? signed : [])].filter(rival);
};

/** Who rides beside the player when a wingman is hired: 0 is Mate. */
export const wingOf = (s: LabSave): number => {
  const { wing } = raw(s);
  return rival(wing) && signedIn(s).includes(wing) ? wing : 0;
};

/** What a rival's twin goes by on the road, where the rival himself is about too. Mate has no twin: ''. */
export const twinName = (id: number): string => (id ? `${riderLabel(ROSTER[id - 1].name)} #2` : '');
