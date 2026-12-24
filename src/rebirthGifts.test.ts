import { describe, it, expect } from 'vitest';
import { frameOf, metalOf } from './rebirthGifts';
import { rebornPay } from './career';
import { upgradePrice, HP_COST } from './garageRules';
import { carryPrice, CARRY } from './shop';
import { parseSave } from './meta';
import * as L from './sim/ladder';
import * as C from './sim/config';
import { CLASS_PRICE } from './lab/core/price';

// T07 (§3.3.127): the frame goes up in metal, and the hp and weapon prices follow the career.
describe('the badge and the frame', () => {
  it('go up in metal with every class from A on, and stay diamond past the last', () => {
    const metals = ['plain', 'plain', 'plain', 'bronze', 'silver', 'gold', 'diamond', 'diamond'];
    expect([0, 1, 2, 3, 4, 5, 6, 14].map(metalOf)).toEqual(metals);
    expect([0, 2, 3, 6].map(frameOf)).toEqual([null, null, 'bronze', 'diamond']);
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

  // §3.3.208: the plan had the three lines go up with the licence (docs/养成系统方案.md §4.1), and they did not.
  it('prices all three lines up with the licence class, and leaves D as it was', () => {
    const at = (reborn: number, k: 'top' | 'steer' | 'hp', lv: number) => {
      const s = parseSave(null);
      Object.assign(s, { reborn, tier: 2, div: 1 });
      s.up[k] = lv;
      return upgradePrice(s, k)!;
    };
    for (const k of ['top', 'steer'] as const)
      for (const lv of [0, 3, 6]) {
        expect(at(0, k, lv)).toBe(C.upgradeCost(lv));
        for (let r = 0; r < 9; r++)
          expect(at(r, k, lv)).toBe(Math.round(C.upgradeCost(lv) * CLASS_PRICE[Math.min(6, r)]));
      }
    for (const lv of [0, 1, 2])
      for (let r = 1; r < 9; r++)
        expect(at(r, 'hp', lv)).toBe(Math.round(at(0, 'hp', lv) * CLASS_PRICE[Math.min(6, r)]));
    // The first garage stop is held open for this one (§3.3.64).
    for (const k of ['top', 'steer', 'hp'] as const) expect(upgradePrice(parseSave(null), k)).toBe(250);
  });

  it('prices a carried weapon up with the class too', () => {
    const s = parseSave(null);
    expect(carryPrice(s, 'bat')).toBe(CARRY.bat);
    s.reborn = 3;
    expect(carryPrice(s, 'bat')).toBe(Math.round((CARRY.bat * rebornPay(3)) / 10) * 10);
  });
});
