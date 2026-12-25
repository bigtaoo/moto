// The dummy league: a week, eight groups, the best ten races (docs/养成系统方案.md §6.4), by the game's own numbers
// (src/lab/league/table.ts) against the game's own field (src/lab/league/field.ts).

import { bestSum, fieldOf, ptsAt } from '../../src/lab/league/field';
import { askedFor, cellOf, KEEP, moveOf, PAR, prizeOf, TOP_GROUP } from '../../src/lab/league/table';
import { racePay } from '../../src/lab/league/rules';
import { shareOf } from '../../src/lab/core/run';
import { DEPT_AT } from '../../src/opens';
import { weekEnd } from '../../src/weekly';
import { type Box, type Dept, give, news, own, power, strength } from './model';
import { measured } from './stamp';

/** What a race is worth by its place, next to the group's `PAR`, at so many times the power the group is about: the
 *  bot's own, all eight groups (./leagueRace.ts prints them). Past the last row more power brings nothing more. */
const WORTH = measured<readonly { at: number; by: readonly number[] }[]>(58, 'scripts/grow/leagueRace.ts', [
  { at: 0.8, by: [0.62, 0.52, 0.51, 0.4, 0.27, 0.27, 0.21, 0.18] },
  { at: 1, by: [1.09, 0.99, 0.81, 0.73, 0.73, 0.6, 0.51, 0.49] },
  { at: 1.15, by: [1.45, 1.35, 1.28, 1.14, 1.14, 1.1, 0.8, 0.8] },
  { at: 1.3, by: [1.68, 1.61, 1.39, 1.39, 1.3, 1.3, 1.1, 1.1] },
  { at: 1.6, by: [1.85, 1.79, 1.67, 1.62, 1.34, 1.34, 1.2, 1.2] },
]);
function worth(place: number, times: number): number {
  const i = WORTH.findIndex((w) => w.at >= times);
  const to = WORTH[i < 0 ? WORTH.length - 1 : i];
  if (i <= 0) return to.by[place - 1] ?? 0;
  const from = WORTH[i - 1];
  const part = (times - from.at) / (to.at - from.at);
  return from.by[place - 1] * (1 - part) + to.by[place - 1] * part;
}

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
  open: (s) => s.cups >= (DEPT_AT.league ?? 0),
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
      return {
        weight: 1,
        share: shareOf('league'),
        ...cellOf(m.group),
        div: s.runs % 5,
        foe: askedFor(m.group) / 1000,
      };
    },
    pay: (s, o, place) => racePay(own<Mine>(s, 'league').group, o.div, place),
    done(s, r) {
      const m = own<Mine>(s, 'league');
      m.pts.push(PAR[m.group] * worth(r.place, (1000 * strength(power(s))) / askedFor(m.group)));
    },
  },
  lines: (s) => [{ name: '联赛（组）', done: own<Mine>(s, 'league').top + 1, of: TOP_GROUP + 1 }],
};
