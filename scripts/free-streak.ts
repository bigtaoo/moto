// §3.3.215: twenty free races won in a row from $100,000, the biggest stake on offer each time, against the same
// twenty races won in the cup at the same stage. What a winning streak can take out of the free race, at every
// stage and three garages: just what the stage asks (`careerGear`), the first ride with nothing bought, and the
// last with everything. No race is run: every one is a win, which is the most there is to take. The cup's side is
// the game's own settlement (career.ts), without knockdowns or feuds and with the career held at the stage, so it
// is on the low side.
// Usage: npx tsx scripts/free-streak.ts [wins] [cash]

import { settleRace, type RaceSummary } from '../src/career';
import { freeOdds, freePay, STAKES } from '../src/free';
import { freeStakes } from '../src/freeTracks';
import { reached } from '../src/garageRules';
import { parseSave, type Save } from '../src/meta';
import * as L from '../src/sim/ladder';

const WINS = Number(process.argv[2]) || 20;
const CASH = Number(process.argv[3]) || 100_000;

const FIRST: RaceSummary = {
  place: 1,
  kos: 0,
  grudgeKos: 0,
  shoves: 0,
  nearPay: 0,
  chainPay: 0,
  fines: 0,
  places: [1, 2, 3, 4, 5, 6, 7, 8],
  koPlayer: [],
  koByPlayer: [],
  grudges: [],
};

type Gear = 'just' | 'none' | 'all';

function at(div: number, tier: number, cls: number, gear: Gear): Save {
  const s = parseSave(null);
  Object.assign(s, { div, tier, reach: div, reborn: cls, cash: CASH, races: 40 });
  const g = L.careerGear(div, tier);
  const cur = gear === 'all' ? 5 : gear === 'none' ? 0 : g.vehicle;
  s.garage = { cur, owned: [0, cur] };
  s.up = gear === 'all' ? { ...L.UPGRADE_MAX } : gear === 'none' ? { top: 0, steer: 0, hp: 0 } : { ...g.up };
  return s;
}

/** What the streak nets. */
function free(s: Save): number {
  const track = { div: reached(s), tier: s.tier };
  for (let i = 0; i < WINS; i++) {
    const stake = Math.max(...freeStakes(s));
    s.cash += freePay(stake, 1, freeOdds(s, track)) - stake;
  }
  return s.cash - CASH;
}

/** The same wins in the cup, the career put back to the stage after each race. */
function cup(s: Save): number {
  const { div, tier, reach, endless } = s;
  for (let i = 0; i < WINS; i++) {
    settleRace(s, FIRST);
    Object.assign(s, { div, tier, reach, endless });
  }
  return s.cash - CASH;
}

const k = (n: number): string => `$${Math.round(n / 100) / 10}k`.padStart(9);
let old = CASH;
for (let i = 0; i < WINS; i++) old += old * STAKES[2] * 0.8;
console.log(`${WINS} wins from $${CASH}; before §3.3.215: $${Math.round(old)} (x${(old / CASH).toFixed(1)}), anywhere`);
console.log('class stage |   cup won | just right      | nothing bought  | everything');
const kinds: Gear[] = ['just', 'none', 'all'];
const worst = kinds.map(() => 0);
for (const cls of [0, 3, 6])
  for (let tier = 0; tier < L.TIERS.length; tier++)
    for (let div = 0; div < L.DIVISIONS.length; div++) {
      const c = cup(at(div, tier, cls, 'just'));
      const f = kinds.map((g) => free(at(div, tier, cls, g)));
      f.forEach((x, i) => {
        worst[i] = Math.max(worst[i], x / c);
      });
      console.log(
        `${cls}     ${tier}-${div}   | ${k(c)} |${f.map((x) => `${k(x)} ${(x / c).toFixed(2)}x`).join(' |')}`,
      );
    }
console.log(`most, against the cup: ${worst.map((w) => `${w.toFixed(2)}x`).join(', ')}`);
