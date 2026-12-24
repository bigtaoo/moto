// The lobby: doors, no numbers of its own (docs/养成系统方案.md §8.1). And what is older than the lab and comes
// with the calendar: the systems of src/opens.ts, the week's rule, the weeks' looks and the periods' paints.

import { LOBBY_AT, OPEN_AT } from '../../src/opens';
import { PTS, SEASON_WEEKS, TIER_PTS, TIERS } from '../../src/season';
import { MUTATORS } from '../../src/sim/fun';
import { EPIC, TRACK_PAINTS } from '../../src/wardrobe';
import { PER_WEEK, WGOALS } from '../../src/weekly';
import { type Dept, news, own, type State } from './model';

/** Cup races and others a week's six tasks take. A guess: the tasks count every fall and every win, and a week's
 *  hardest is a hundred and twenty riders down. */
const TASKS = { cups: 40, side: WGOALS.side };

interface Mine {
  week: number;
  cups: number;
  side: number;
  /** Weeks with all six done, and periods with the track full. */
  looks: number;
  paints: number;
  pts: number;
}

/** What comes with the calendar rather than with a result. */
function calendar(s: State, main: boolean): void {
  const m = own<Mine>(s, 'lobby');
  const week = Math.floor(s.day / 7);
  if (week !== m.week) {
    if (Math.floor(week / SEASON_WEEKS) !== Math.floor(m.week / SEASON_WEEKS)) m.pts = 0;
    Object.assign(m, { week, cups: 0, side: 0 });
  }
  if (s.cups >= OPEN_AT.week) news(s, `本周规则 ${1 + (week % MUTATORS.length)}`);
  const all = () => m.cups >= TASKS.cups && m.side >= TASKS.side;
  const had = all();
  m[main ? 'cups' : 'side']++;
  if (s.cups >= OPEN_AT.week && !had && all()) {
    if (s.cups >= OPEN_AT.track) m.pts += PER_WEEK * PTS.week;
    if (m.looks < EPIC.length) news(s, `周任务的外观 ${++m.looks}`);
  }
  if (s.cups < OPEN_AT.track) return;
  const full = TIERS * TIER_PTS;
  const before = m.pts;
  m.pts += PTS.race;
  if (before < full && m.pts >= full && m.paints < TRACK_PAINTS.length) news(s, `进度条的涂装 ${++m.paints}`);
}

export const lobby: Dept = {
  dir: 'lobby',
  start(s) {
    s.at.lobby = { week: 0, cups: 0, side: 0, looks: 0, paints: 0, pts: 0 } satisfies Mine;
  },
  open: () => true, // the systems below are older than its door
  race(s, r) {
    // the systems that are older than the lab, by the game's own table
    for (const [sys, at] of Object.entries(OPEN_AT)) if (s.cups === at) news(s, `开了 ${sys}`);
    // each door that opens is something new
    const door = (d: Dept) => (d.dir === 'lobby' ? s.cups >= LOBBY_AT : d.open(s));
    for (const d of s.depts) if (d.dir !== 'garage' && d.dir !== 'ladder' && door(d)) news(s, `部门 ${d.dir}`);
    calendar(s, r.kind === 'main');
  },
};
