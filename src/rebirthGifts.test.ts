import { describe, it, expect } from 'vitest';
import { frameOf, giftsAt, metalOf, sealHtml, starsOf } from './rebirthGifts';
import { rebornPay } from './career';
import { upgradePrice, HP_COST } from './garageRules';
import { carryPrice, CARRY } from './shop';
import { parseSave } from './meta';
import * as L from './sim/ladder';

// T07 (§3.3.127): the rebuilds never run out of gifts, and the hp and weapon prices follow the career.
describe('the rebuilds from the fifth on', () => {
  it('raise the pay every time, by less each time but never by under a tenth', () => {
    expect([0, 1, 2, 3, 4].map(rebornPay)).toEqual([1, 1.2, 1.45, 1.75, 2.1]);
    let step = Infinity;
    for (let k = 5; k <= 40; k++) {
      const d = Math.round((rebornPay(k) - rebornPay(k - 1)) * 100) / 100;
      expect(d).toBeGreaterThanOrEqual(0.1);
      expect(d).toBeLessThanOrEqual(step);
      step = d;
    }
    expect(rebornPay(5)).toBe(2.4);
    expect(rebornPay(-3)).toBe(1);
  });

  it('put the seal and the frame up in metal, then a star a rebuild on diamond', () => {
    expect([1, 4, 5, 6, 7, 9, 10, 11, 14].map(metalOf)).toEqual([
      'plain',
      'plain',
      'bronze',
      'bronze',
      'silver',
      'gold',
      'gold',
      'diamond',
      'diamond',
    ]);
    expect([4, 10, 11, 14, 30].map(starsOf)).toEqual([0, 0, 1, 4, 20]);
    expect(frameOf(4)).toBeNull();
    expect(frameOf(5)).toBe('bronze');
    const fresh = Array.from({ length: 30 }, (_, i) => giftsAt(i + 1))
      .filter((g) => g.newFrame)
      .map((g) => g.n);
    expect(fresh).toEqual([5, 7, 9, 11]);
    expect(sealHtml(3)).toContain('m-plain');
    expect(sealHtml(12)).toContain('<i>+2</i>');
  });
});

describe('the prices that follow the career (T07)', () => {
  it('prices toughness off the stage it is bought at, dearer each level', () => {
    const at = (tier: number, div: number, hp: number) => {
      const s = parseSave(null);
      Object.assign(s, { tier, div });
      s.up.hp = hp;
      return upgradePrice(s, 'hp');
    };
    expect(at(0, 0, 0)).toBe(HP_COST[0]);
    expect(at(0, 0, 1)).toBeNull(); // the season's cap
    expect(at(0, L.DIVISIONS.length - 1, 0)!).toBeGreaterThan(HP_COST[0]);
    const all = at(0, 0, 0)! + at(1, 0, 1)! + at(2, 0, 2)!;
    expect(all).toBeGreaterThan(5_000); // it was 1,290 for all three, against 45,395 for top speed
  });

  it('prices a carried weapon up with the rebuilds too', () => {
    const s = parseSave(null);
    expect(carryPrice(s, 'bat')).toBe(CARRY.bat);
    s.reborn = 3;
    expect(carryPrice(s, 'bat')).toBe(Math.round((CARRY.bat * rebornPay(3)) / 10) * 10);
  });
});
