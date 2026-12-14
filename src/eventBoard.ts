// T11 (§3.3.134): the events' public board. Playgama's boards keep each player's best score ever, so an
// event's own score would be beaten once and never again; what goes up instead is every event's best added
// up (src/live.ts `ept`), which only grows -- the daily's board works the same way. The board has to be made
// in the Playgama console first, which this session may not do: until it is, `EVENT_BOARD` stays false and
// nothing is sent. Turning it on is that constant and BOARDS in src/platform.ts.

import { submitSane, DAILY_RUN_MAX } from './boardGuard';
import { liveOf } from './live';
import { gameNow } from './clock';
import type { Save } from './meta';

export const EVENT_BOARD = false;

/** Why the events' total can't be right, or null: at most one run's cap a week since the events opened. */
export function eventWrong(total: number, weeks: number): string | null {
  return total > Math.max(1, weeks) * DAILY_RUN_MAX ? 'total' : null;
}

/** Send the events' total, once the board exists. */
export function submitEvent(save: Save): void {
  if (!EVENT_BOARD) return;
  const l = liveOf(save, gameNow());
  const weeks = save.firstDay > 0 ? Math.ceil((Math.floor(gameNow() / 86_400_000) - save.firstDay + 1) / 7) : 1;
  submitSane('event_points', l.ept, eventWrong(l.ept, weeks));
}
