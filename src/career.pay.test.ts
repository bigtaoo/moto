// §3.3.219: the edges of what a race and a class pay.
import { describe, expect, it } from 'vitest';
import { rebornPay, settleRace, type RaceSummary } from './career';
import { priceAt } from './lab/core/price';
import { parseSave } from './meta';
import * as C from './sim/config';

const none = () => Array(C.ROSTER.length + 1).fill(0);
const last = (more: Partial<RaceSummary>): RaceSummary => ({
  place: 8,
  kos: 0,
  grudgeKos: 0,
  shoves: 0,
  nearPay: 0,
  chainPay: 0,
  fines: 0,
  grudges: [],
  places: [8, 1, 2, 3, 4, 5, 6, 7],
  koPlayer: none(),
  koByPlayer: none(),
  ...more,
});

describe('the fines', () => {
  it('take the race’s pay and never a dollar of what the player had', () => {
    const s = parseSave(JSON.stringify({ v: 7, races: 20, cash: 777 }));
    const gross = settleRace(structuredClone(s), last({ kos: 1 })).earned;
    expect(gross).toBeGreaterThan(0);
    for (const [fines, left] of [
      [gross - 1, 1],
      [gross, 0],
      [gross + 1, 0],
      [1e6, 0],
    ]) {
      const one = structuredClone(s);
      expect(settleRace(one, last({ kos: 1, fines })).earned, `${fines}`).toBe(left);
      expect(one.cash, `${fines}`).toBe(777 + left);
    }
  });
});

describe('a class that is no whole number', () => {
  it('pays as the one under it, and one past Legend as Legend', () => {
    expect([0, 1, 1.9, 5.99, 6, 6.5, 40].map(rebornPay)).toEqual([1, 1.7, 1.7, 12, 19, 19, 19]);
    expect([-1, -0.5, Number.NaN].map(rebornPay)).toEqual([1, 1, 1]);
  });

  it('charges as the one under it', () => {
    expect([0, 1, 1.9, 5.99, 6, 6.5, 40].map((c) => priceAt(1000, c))).toEqual([
      1000, 1800, 1800, 14_800, 25_000, 25_000, 25_000,
    ]);
    expect(priceAt(1000, -1)).toBe(1000);
  });
});
