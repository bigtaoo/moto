// The lobby: doors, no numbers of its own (docs/养成系统方案.md §8.1).

import { type Dept, news } from './model';

/** The looks page (hats, paint, horns) has no numbers; it opens on this race. */
const LOOKS = 9;

export const lobby: Dept = {
  dir: 'lobby',
  start(s) {
    s.at.lobby = {};
  },
  open: (s) => s.runs >= 1,
  race(s) {
    if (s.runs === LOOKS) news(s, '外观');
    // each door that opens is something new
    for (const d of s.depts) if (d.dir !== 'garage' && d.dir !== 'ladder' && d.open(s)) news(s, `部门 ${d.dir}`);
  },
};
