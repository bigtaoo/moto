// The crew: eight people to sign, two of them in support (docs/养成系统方案.md §5.7). First numbers.

import { level } from './archive';
import { starsOf } from './mods';
import { type Buy, type Dept, news, own, PRICE, type State } from './model';

/** Signing on: price in class D, and the class each one's third settled feud comes in. */
const SIGN = 14_000;
const FROM: [string, number][] = [
  ['cBumper', 1],
  ['cDent', 1],
  ['cTorque', 1],
  ['cNugget', 2],
  ['cWobbles', 2],
  ['cCrumple', 3],
  ['cSticker', 4],
];
/** What a supporter at six stars gives: attack from Bumper, defence from Dent. */
const SUPPORT = 0.1;

interface Mine {
  signed: string[];
}

const support = (s: State, id: string): number =>
  own<Mine>(s, 'crew').signed.includes(id) ? (SUPPORT * starsOf(s, id)) / 6 : 0;

export const crew: Dept = {
  dir: 'crew',
  start(s) {
    s.at.crew = { signed: [] } satisfies Mine;
  },
  open: (s) => s.runs >= 18,
  race(s) {
    const m = own<Mine>(s, 'crew');
    if (level(s) >= 8 && !m.signed.includes('cMate')) {
      m.signed.push('cMate');
      news(s, '队员 cMate');
    }
  },
  power: (s) => ({ atk: support(s, 'cBumper'), def: support(s, 'cDent') }),
  buys(s) {
    const m = own<Mine>(s, 'crew');
    const next = FROM.find(([id, c]) => c <= s.cls && !m.signed.includes(id));
    if (!next) return [];
    const buy: Buy = {
      sink: '签队员',
      cash: SIGN * PRICE[next[1]],
      power: true,
      rank: 1,
      goal: true,
      take: () => {
        m.signed.push(next[0]);
        news(s, `队员 ${next[0]}`);
      },
    };
    return [buy];
  },
  room: (_, cls) => ({ 签队员: FROM.filter(([, c]) => c === cls).length * SIGN * PRICE[cls] }),
  left(s) {
    const m = own<Mine>(s, 'crew');
    return FROM.reduce((n, [id, c]) => n + (c <= s.cls && !m.signed.includes(id) ? SIGN * PRICE[c] : 0), 0);
  },
};
