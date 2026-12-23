// The weekly boss hunt: three runs of ninety seconds (docs/养成系统方案.md §6.5). First numbers.

import { FAIR, foeOf } from './licence';
import { type Dept, give, own } from './model';

const RUNS = 3;
/** Each week whose lines were all passed: the boss is this much tougher. */
const STEP = 1.12;

interface Mine {
  level: number;
  runs: number;
  passed: number;
}

export const hunt: Dept = {
  dir: 'hunt',
  start(s) {
    s.at.hunt = { level: 0, runs: 0, passed: 0 } satisfies Mine;
  },
  open: (s) => s.races >= 80,
  day(s) {
    if (s.day % 7) return;
    const m = own<Mine>(s, 'hunt');
    if (m.passed)
      give(s, '悬赏', { data: 60 * m.passed, cards: 3 * m.passed, gear: m.passed === RUNS ? 1 : undefined });
    if (m.passed === RUNS) m.level++;
    m.runs = 0;
    m.passed = 0;
  },
  mode: {
    kind: 'hunt',
    share: 1,
    length: 1,
    offer(s) {
      const m = own<Mine>(s, 'hunt');
      return m.runs >= RUNS
        ? undefined
        : { weight: 1, cls: s.cls, tier: 1, div: s.day % 5, foe: foeOf(0, 0) * STEP ** m.level };
    },
    done(s, r) {
      const m = own<Mine>(s, 'hunt');
      m.runs++;
      if (r.ratio >= FAIR) m.passed++;
    },
  },
};
