// The dummy league: a week, eight groups, the best ten races (docs/养成系统方案.md §6.4), by the game's own numbers
// (src/lab/league/table.ts) against the game's own field (src/lab/league/field.ts).

import { bestSum, fieldOf, ptsAt } from '../../src/lab/league/field';
import { askedFor, cellOf, KEEP, moveOf, PAR, prizeOf, TOP_GROUP } from '../../src/lab/league/table';
import { DEPT_AT } from '../../src/opens';
import { weekEnd } from '../../src/weekly';
import { type Box, type Dept, give, news, own } from './model';

/** What a race is worth by its place, next to the group's `PAR`: the bot's own (./leagueRace.ts prints them). */
const WORTH = [1.14, 1.02, 0.87, 0.85, 0.85, 0.7, 0.7, 0.42];

interface Mine {
  group: number;
  top: number;
  pts: number[];
}

export const league: Dept = {
  dir: 'league',
  start(s) {
    s.at.league = { group: 0, top: 0, pts: [] } satisfies Mine;
  },
  open: (s) => s.races >= (DEPT_AT.league ?? 0),
  day(s) {
    if (s.day % 7) return;
    const m = own<Mine>(s, 'league');
    if (m.pts.length) {
      const w = 2900 + s.day / 7;
      const place = 1 + fieldOf(w, m.group).filter((d) => ptsAt(d, w, weekEnd(w)) > bestSum(m.pts)).length;
      const { boxes, gear } = prizeOf(place);
      const { cls } = cellOf(m.group);
      give(s, '联赛', { gear, cls });
      for (const [box, n] of Object.entries(boxes))
        for (let i = 0; i < n; i++) give(s, '联赛', { box: box as Box, cls });
      m.group += moveOf(m.group, place);
      if (m.group > m.top) {
        m.top = m.group;
        news(s, `联赛 ${m.group + 1} 组`);
      }
    }
    m.pts = [];
  },
  mode: {
    kind: 'league',
    share: 7,
    length: 1,
    offer(s) {
      const m = own<Mine>(s, 'league');
      if (m.pts.length >= KEEP) return undefined;
      return { weight: 1, ...cellOf(m.group), div: s.runs % 5, foe: askedFor(m.group) / 1000 };
    },
    done(s, r) {
      const m = own<Mine>(s, 'league');
      m.pts.push(PAR[m.group] * (WORTH[r.place - 1] ?? 0));
    },
  },
  lines: (s) => [{ name: '联赛（组）', done: own<Mine>(s, 'league').top + 1, of: TOP_GROUP + 1 }],
};
