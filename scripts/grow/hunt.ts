// The weekly boss hunt: the best three runs of ninety seconds, three lines (docs/养成系统方案.md §6.5), by the game's
// own numbers (src/lab/hunt/table.ts). What a run knocks off is the bot's (./huntProbe.ts).

import { shareOf } from '../../src/lab/core/run';
import { runPay } from '../../src/lab/hunt/rules';
import {
  askedFor,
  BOSSES,
  bossIn,
  cellOf,
  floorAt,
  KEEP,
  LINES,
  over,
  PRIZES,
  startAt,
} from '../../src/lab/hunt/table';
import { DEPT_AT } from '../../src/opens';
import { type Dept, give, news, own } from './model';
import { measured } from './stamp';

/** The points of a run by the player's strength next to the boss's: ./huntProbe.ts, all levels. */
const WORTH = measured<readonly [ratio: number, pts: number][]>(59, 'scripts/grow/huntProbe.ts', [
  [0.6, 1100],
  [0.8, 2800],
  [0.9, 6200],
  [1, 11_700],
  [1.1, 21_000],
  [1.25, 45_400],
  [1.45, 101_500],
]);
function worth(ratio: number): number {
  const i = WORTH.findIndex(([r]) => r >= ratio);
  if (i < 0) return WORTH[WORTH.length - 1][1];
  if (!i) return (WORTH[0][1] * ratio) / WORTH[0][0];
  const [[a, lo], [b, hi]] = [WORTH[i - 1], WORTH[i]];
  return lo + ((hi - lo) * (ratio - a)) / (b - a);
}

interface Mine {
  lv: number;
  /** This week's runs, and the lines they are over. */
  runs: number[];
  got: number;
}

export const hunt: Dept = {
  dir: 'hunt',
  start(s) {
    s.at.hunt = { lv: 0, runs: [], got: 0 } satisfies Mine;
  },
  open: (s) => s.cups >= (DEPT_AT.hunt ?? 0),
  day(s) {
    if (s.day % 7) return;
    const m = own<Mine>(s, 'hunt');
    if (m.got === LINES.length) news(s, `悬赏 ${++m.lv} 级`);
    Object.assign(m, { runs: [], got: 0 });
  },
  mode: {
    kind: 'hunt',
    share: 1,
    length: 1,
    offer(s) {
      const m = own<Mine>(s, 'hunt');
      m.lv = Math.max(m.lv || startAt(s.cls, 0), floorAt(s.cls));
      if (m.runs.length >= KEEP) return undefined;
      const { div } = BOSSES[bossIn(Math.floor(s.day / 7))];
      return { weight: 1, share: shareOf('hunt'), ...cellOf(m.lv), div, foe: askedFor(m.lv) / 1000 };
    },
    pay: (s, o, _, ratio) => runPay(own<Mine>(s, 'hunt').lv, o.div, worth(ratio)),
    done(s, r) {
      const m = own<Mine>(s, 'hunt');
      m.runs.push(worth(r.ratio));
      // each of the six fights its own way, on its own road
      news(s, `悬赏的头目 ${bossIn(Math.floor(s.day / 7)) + 1}`);
      const to = over(m.runs.reduce((a, b) => a + b, 0));
      for (; m.got < to; m.got++) {
        const { data, cards, gear } = PRIZES[m.got];
        give(s, '悬赏', { data, cards, gear: gear || undefined, cls: cellOf(m.lv).cls });
      }
    },
  },
};
