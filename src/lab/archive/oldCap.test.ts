// X05: a level past the eighth used to go on up to 1,200 xp and now stops at 1,000, and the last looks moved with it.
// What a career had by then stays: its level only rises, the levels it rose by are paid once, and no paint is lost.
import { describe, expect, it } from 'vitest';
import { parseSave, type Save } from '../../meta';
import { levelOf } from './levels';
import { lend, payAll, waiting } from './pay';
import { giftAt, LAST_LOOK, totalTo } from './road';

/** The xp to level `n` as it was: 40 more a level up to 1,200, from level 32 on. */
const COST = [40, 60, 80, 100, 130, 160, 200, 240];
const was = (n: number): number => {
  let sum = 0;
  for (let i = 1; i < n; i++) sum += COST[i - 1] ?? Math.min(1200, 240 + (i - 8) * 40);
  return sum;
};
/** The levels past 65 that gave paints 57..69, 84..93 and 95..106 (what is at 65 and below has not moved). */
const WAS_AT: readonly [first: number, levels: readonly number[]][] = [
  [57, [99, 102, 105, 108, 111, 114, 117, 120, 123, 126, 129, 132, 135]],
  [84, [67, 69, 71, 73, 75, 79, 83, 87, 91, 95]],
  [95, [77, 81, 85, 89, 93, 97, 101]],
  [102, [138, 141, 144, 147, 150]],
];
const hadBy = (lv: number): number[] => {
  const got = WAS_AT.flatMap(([first, at]) => at.flatMap((n, i) => (n <= lv ? [first + i] : [])));
  for (let n = 2; n <= Math.min(65, lv); n++) {
    const { look } = giftAt(n, 0);
    if (look?.k === 'paint' && !got.includes(look.i)) got.push(look.i);
  }
  return got;
};
/** A career that stood on level `lv` with half of the next one in hand, everything up to there claimed. */
const old = (lv: number): Save => {
  const xp = Math.round((was(lv) + was(lv + 1)) / 2);
  return parseSave(
    JSON.stringify({
      v: 7,
      races: 900,
      played: 900,
      cash: 0,
      paint: { cur: hadBy(lv).pop() ?? 0, owned: [0, ...hadBy(lv)] },
      lab: { core: { played: 0 }, archive: { xp, got: lv } },
    }),
  );
};

describe('a career from before the lower cap', () => {
  it.each([
    ['below the cap', 20, 20],
    ['just past it', 33, 34],
    ['half way up', 100, 114],
    ['near the old last look', 149, 173],
  ])('%s: the level only rises, and what it rose by is paid once', (_, lv, now) => {
    const s = old(lv);
    expect(levelOf(s)).toBeGreaterThanOrEqual(lv);
    expect(levelOf(s)).toBe(now);
    expect(waiting(s)).toBe(now - lv);
    const loot = payAll(s);
    expect(loot !== null).toBe(now > lv);
    const after = JSON.stringify([s.cash, s.lab, s.paint]);
    expect(payAll(s)).toBeNull();
    expect(JSON.stringify([s.cash, s.lab, s.paint])).toBe(after);
    // and not after the store either
    const again = parseSave(JSON.stringify(s));
    expect([levelOf(again), waiting(again), payAll(again)]).toEqual([now, 0, null]);
  });

  // src/accountSave.ts keeps one copy whole and never adds two up, so either one has been paid once
  it('is paid the same on another device, whether that has the copy from before or the one from after', () => {
    const paid = old(100);
    const before = JSON.stringify(paid);
    payAll(paid);
    const other = parseSave(before);
    payAll(other);
    const carried = parseSave(JSON.stringify(paid));
    expect(payAll(carried)).toBeNull();
    for (const s of [other, carried])
      expect([s.cash, levelOf(s), waiting(s), [...s.paint.owned].sort()]).toEqual([
        paid.cash,
        levelOf(paid),
        0,
        [...paid.paint.owned].sort(),
      ]);
  });

  it('never stands lower than it did, on any level', () => {
    for (let n = 1; n <= 400; n++) expect(totalTo(n), `${n}`).toBeLessThanOrEqual(was(n));
  });
});

describe('the paints a career had from its levels', () => {
  it.each([64, 77, 100, 135, 150])('are all still there on level %i, once each, and the one worn stays on', (lv) => {
    const s = old(lv);
    const had = [...s.paint.owned];
    const cur = s.paint.cur;
    payAll(s);
    lend(s);
    for (const i of had) expect(s.paint.owned, `${i}`).toContain(i);
    expect(new Set(s.paint.owned).size).toBe(s.paint.owned.length);
    expect(s.paint.cur).toBe(cur);
  });

  it('a career that had all seventy-four has those of the levels it stands on now, and the rest ahead', () => {
    const s = old(150);
    expect(s.paint.owned).toHaveLength(75); // the first screen's own one, and 21, 22, 37..108
    payAll(s);
    const ahead = Array.from({ length: LAST_LOOK - levelOf(s) }, (_, i) => giftAt(levelOf(s) + 1 + i, 0).look);
    expect(s.paint.owned.length + ahead.filter((l) => l && !s.paint.owned.includes(l.i)).length).toBe(95);
    expect(ahead.length).toBeGreaterThan(0);
  });
});

describe('a race run in the version before, in between (§3.3.266)', () => {
  /** What its settle() writes: it pays up to its own level and no further, and what it does not know stays. */
  const raced = (s: Save): Save => {
    const r = s.lab.archive as { xp: number; got: number };
    let lv = 1;
    while (was(lv + 1) <= r.xp) lv++;
    r.got = Math.min(lv, r.got);
    return parseSave(JSON.stringify(s));
  };

  for (const lv of [38, 87, 278])
    it(`the levels past ${lv} were paid here once and are not paid again`, () => {
      const s = old(lv);
      expect(payAll(s)).not.toBeNull();
      const back = raced(s);
      expect((back.lab.archive as { got: number }).got).toBe(lv);
      const had = JSON.stringify([back.cash, back.lab.core]);
      expect(waiting(back)).toBe(0);
      expect(payAll(back)).toBeNull();
      expect(JSON.stringify([back.cash, back.lab.core])).toBe(had);
    });

  it('and the next level is still paid', () => {
    const s = old(87);
    payAll(s);
    const back = raced(s);
    (back.lab.archive as { xp: number }).xp += 1000;
    expect(waiting(back)).toBe(1);
    expect(payAll(back)).not.toBeNull();
    expect(waiting(back)).toBe(0);
  });
});
