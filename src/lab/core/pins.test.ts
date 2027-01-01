// §3.3.213: what the seeded numbers and the growing prices came to while each department had its own copy of them
// (written down before the copies were put together). A save's next crate, the week's stages and a price a player has
// seen must not move when the code behind them is tidied. Change one here only when a number is changed on purpose.
import { describe, expect, it } from 'vitest';
import { dailyMutator } from '../../dailyDay';
import { eventOf } from '../../events';
import { parseSave, type Save } from '../../meta';
import { compose } from '../../view/composer';
import type { Bay } from '../box/bay';
import { draw } from '../box/draw';
import { rollPrice } from '../gear/rules';
import type { Piece } from '../gear/piece';
import { askedFor as huntAsks } from '../hunt/table';
import { fieldOf, meetOf } from '../league/field';
import { redrawCost } from '../market/rules';
import { stockAt } from '../market/stock';
import { plateCash } from '../mods/rules';
import { routeOf } from '../rally/route';
import { askedFor as rallyAsks, cellOf as rallyCell } from '../rally/table';
import { basicCost } from '../research/tree';
import { swapPrice } from '../sponsor/terms';
import { floorOf } from '../tower/floors';
import { askedFor as towerAsks, cellOf as towerCell } from '../tower/table';
import { washBase } from '../train/tree';
import { Lab } from './run';

/** FNV-1a of what `v` looks like as JSON: one number for a long table. */
function mark(v: unknown): number {
  let h = 0x811c9dc5;
  for (const c of JSON.stringify(v)) h = Math.imul(h ^ (c.codePointAt(0) ?? 0), 0x01000193);
  return h >>> 0;
}
const upTo = <T>(n: number, f: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => f(i));
const at = (reborn: number, more: object = {}): Save =>
  parseSave(
    JSON.stringify({ v: 7, races: 80, played: 80, cash: 1e6, tier: 2, reborn, lab: { core: { played: 0 } }, ...more }),
  );

describe('the seeded numbers', () => {
  it('give the crates what they gave', () => {
    const env = { cards: true, extra: 0, gear: true, crew: [] };
    const all = upTo(60, (no) =>
      (['paper', 'iron', 'safe'] as const).map((k) => draw(at(1), { seed: 77, no, dry: 0, arm: null } as Bay, k, env)),
    );
    // §3.3.273, on purpose: the first cardboard crate ever has the cards of the ride in use. It was 182268159; the
    // other 179 crates are what they were (checked against the old code).
    expect(mark(all)).toBe(1620802114);
  });

  it('give the market what it gave', () => {
    const lab = new Lab((['box', 'mods', 'crew', 'gear', 'market'] as const).map((id) => ({ id })));
    const day = Date.UTC(2026, 11, 24, 10);
    const all = upTo(
      40,
      (seed) => stockAt(at(1, { lab: { core: { played: 0 }, market: { seed, from: 60 } } }), day, lab).goods,
    );
    expect(mark(all)).toBe(3159929181);
  });

  it('give the rally, the league and the tower the week they gave', () => {
    expect(routeOf(2912, 5).map((s) => s.div)).toEqual([4, 2, 4, 1, 4, 0, 2, 0]);
    expect(mark(upTo(30, (lv) => upTo(20, (w) => routeOf(2900 + w, lv + 1))))).toBe(2407462036);
    expect(mark(upTo(10, (g) => [fieldOf(2912, g + 1), upTo(6, (n) => meetOf(2912, g + 1, n))]))).toBe(1229465375);
    expect(mark(upTo(210, (n) => floorOf(n + 1, 2912)))).toBe(690732344);
  });

  it('give the day its twist, the event its road and the band its tune', () => {
    expect(mark(upTo(200, (d) => dailyMutator(20800 + d)))).toBe(2051420903);
    expect(mark(upTo(100, (w) => eventOf(2900 + w)))).toBe(3626408547);
    // §3.3.256, on purpose: the piccolo rests six bars in eight and the banjo strums under it. It was 1908679054;
    // the bars that are still played are note for note what they were (checked against the old code, all 84 tunes).
    expect(mark(upTo(12, (seed) => compose({ seed, boss: seed % 2 === 1 })))).toBe(3982722255);
  });
});

describe('the prices that grow', () => {
  it('are what they were', () => {
    const cls = upTo(7, (c) => at(c));
    // §3.3.273, on purpose: a line's first roll is $800, each one after it 40% dearer. It was $900 and 25%.
    expect(upTo(6, (n) => rollPrice(cls[2], { washes: n * 4 } as Piece))).toEqual([
      2600, 9988, 38371, 147404, 566268, 2175375,
    ]);
    expect(upTo(6, (n) => redrawCost(cls[2], { paid: n * 20 } as never))).toEqual([
      325, 5319, 87056, 1424800, 23319036, 94338506,
    ]);
    expect(upTo(6, (n) => redrawCost(cls[6], { paid: n * 20 } as never))).toEqual([
      2500, 48652, 946803, 18425503, 358574290, 1581827200,
    ]);
    expect(upTo(6, (n) => plateCash(cls[2], 1 + n * 20))).toEqual([
      13000, 212765, 3482226, 56991984, 932761432, 15266074859,
    ]);
    expect(upTo(6, (n) => basicCost(1 + n * 40).cash)).toEqual([337500, 365580, 395997, 428944, 464632, 503290]);
    expect(upTo(6, (n) => swapPrice(1370, n * 5))).toEqual([210, 6580, 210430, 6733820, 215482370, 215482370]);
    expect(upTo(8, washBase)).toEqual([5000, 10000, 20000, 40000, 80000, 160000, 320000, 640000]);
    const all = cls.map((s) => [
      upTo(60, (n) => rollPrice(s, { washes: n } as Piece)),
      upTo(120, (n) => redrawCost(s, { paid: n } as never)),
      upTo(200, (n) => plateCash(s, n + 1)),
    ]);
    // §3.3.259, on purpose: new goods get 17% dearer each time in Legend, 15% everywhere else. It was 3155325516, and
    // still is with that one class put back to 15%.
    // §3.3.273, on purpose: rolling a line again, above. It was 432592946, and still is with that price put back.
    // §3.3.284, on purpose: new goods in Legend get 16% dearer each time, not 17%. It was 3359688436, and still is with
    // that one put back.
    expect(mark([all, upTo(400, (n) => basicCost(n + 1)), upTo(30, (n) => swapPrice(1234, n))])).toBe(4267388680);
  });
});

describe('the rivals that grow', () => {
  it('are what they were, level by level', () => {
    expect([1, 5, 9, 24, 25, 30].map(rallyAsks)).toEqual([1100, 1573, 2255, 8550, 9295, 12100]);
    expect([1, 28, 29, 169, 200, 201, 210].map(towerAsks)).toEqual([1000, 1412, 1430, 8450, 15400, 15708, 18480]);
    const all = [
      upTo(30, (n) => [rallyAsks(n + 1), rallyCell(n + 1)]),
      upTo(210, (n) => [towerAsks(n + 1), towerCell(n + 1)]),
    ];
    expect(mark([all, upTo(40, (n) => huntAsks(n + 1))])).toBe(493278820);
  });
});
