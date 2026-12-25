// G09: the lobby's rules -- it only says which doors opened. A new door is named once, on the results card of
// the race that opened it (src/view/lab/lobbyRow.ts); after that the ring round its plate says so until the
// player has been in.

import type { Save } from '../../meta';
import { gameNow } from '../../clock';
import { DEPT_AT, LOBBY_AT } from '../../opens';
import type { DeptId, Finish, Rules, Shell } from '../core/dept';
import { doorsOf, readNews } from '../core/doors';
import { lab } from '../core/run';

/** The most doors one card names (docs/养成系统方案.md §8.4); the others wait for the next race. */
export const MOST_NEW = 2;

/** The doors to name after a race, now told: `open` in registry order. */
export function newDoors(save: Save, open: readonly DeptId[]): DeptId[] {
  const d = doorsOf(save);
  const fresh = open.filter((id) => !d.told.includes(id));
  // what opened while there was no lobby spoke for itself (the box, on the card it came on)
  const early = fresh.filter((id) => (DEPT_AT[id] ?? LOBBY_AT) < LOBBY_AT);
  const now = fresh.filter((id) => !early.includes(id)).slice(0, MOST_NEW);
  d.told.push(...early, ...now);
  return now;
}

const ids = (shells: readonly Shell[]): DeptId[] => shells.map((s) => s.id);

export const rules: Rules = {
  // a career older than the lab finds its doors open and ringed, and no roll of names on its next card.
  // P15: one that never saw the game without it has no news to read; the next version's will be
  first(save, played) {
    if (played < LOBBY_AT) readNews(save as Save);
    if (save.races > LOBBY_AT) doorsOf(save as Save).told = ids(lab.doors(save as Save, gameNow()));
  },
  settle: (save, f: Finish) => newDoors(save as Save, ids(lab.doors(save as Save, f.now))),
};
