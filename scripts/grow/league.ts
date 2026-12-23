// The dummy league: a week, eight groups, the best ten races (docs/养成系统方案.md §6.4). First numbers.

import { foeOf } from './licence';
import { type Dept, give, news, own } from './model';

const GROUPS = 8;
const BEST = 10;

interface Mine {
  group: number;
  top: number;
  races: number;
  podiums: number;
}

const cell = (group: number) => ({ cls: Math.min(6, group), tier: group > 6 ? 2 : 1 });

export const league: Dept = {
  dir: 'league',
  start(s) {
    s.at.league = { group: 0, top: 0, races: 0, podiums: 0 } satisfies Mine;
  },
  open: (s) => s.races >= 60,
  day(s) {
    if (s.day % 7) return;
    const m = own<Mine>(s, 'league');
    if (m.races >= BEST / 2) {
      const share = m.podiums / m.races;
      give(s, '联赛', { box: 'iron', gear: share >= 0.5 ? 2 : 1 });
      // top five of twenty go up, the last five down, from the fourth group on
      if (share >= 0.5) m.group = Math.min(GROUPS - 1, m.group + 1);
      else if (share < 0.25 && m.group > 3) m.group--;
      if (m.group > m.top) {
        m.top = m.group;
        news(s, `联赛 ${m.group + 1} 组`);
      }
    }
    m.races = 0;
    m.podiums = 0;
  },
  mode: {
    kind: 'league',
    share: 7,
    length: 1,
    offer(s) {
      const m = own<Mine>(s, 'league');
      if (m.races >= BEST) return undefined;
      const c = cell(m.group);
      return { weight: 1, ...c, div: s.runs % 5, foe: foeOf(c.cls, c.tier) };
    },
    done(s, r) {
      const m = own<Mine>(s, 'league');
      m.races++;
      if (r.place <= 3) m.podiums++;
    },
  },
  lines: (s) => [{ name: '联赛（组）', done: own<Mine>(s, 'league').top + 1, of: GROUPS }],
};
