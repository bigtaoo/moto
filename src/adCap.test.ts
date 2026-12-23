import { describe, expect, it } from 'vitest';
import { parseSave } from './meta';
import { today } from './daily';
import { DOUBLE_CAP, LAB_AD_CAP, adsToday, countAd, doubleLeft, labAdLeft, type LabAd } from './adCap';
import { CAP } from './adSlots';

// T13 (§3.3.133): the two "double it" offers have a cap a UTC day, counted in `mon.ads` beside S16's slots,
// and the count survives a save round trip (src/meta.ts `readMon`).

describe('daily caps on the double offers', () => {
  it('each offer runs out after its cap, separately, and a new day starts afresh', () => {
    const save = parseSave(null);
    for (const slot of ['double_cash', 'launch_double'] as const) {
      expect(doubleLeft(save, slot)).toBe(true);
      for (let i = 0; i < DOUBLE_CAP[slot]; i++) countAd(save, slot);
      expect(adsToday(save, slot)).toBe(DOUBLE_CAP[slot]);
      expect(doubleLeft(save, slot)).toBe(false);
    }
    countAd(save, 'tune'); // S16's slots share the day's record
    expect(adsToday(save, 'tune')).toBe(1);
    const back = parseSave(JSON.stringify(save));
    expect(doubleLeft(back, 'double_cash')).toBe(false);
    (back.mon.ads as { day: number }).day = today() - 1;
    expect(doubleLeft(back, 'double_cash')).toBe(true);
    expect(doubleLeft(back, 'launch_double')).toBe(true);
  });

  it('the caps are small whole numbers: a bonus for the first races of a day, not a doubled curve', () => {
    for (const n of [...Object.values(DOUBLE_CAP), ...Object.values(LAB_AD_CAP)])
      expect(Number.isInteger(n) && n >= 1 && n <= 8).toBe(true);
  });

  it("the lab's five offers run out each on its own, and none shares a name with another slot (G01)", () => {
    const save = parseSave(null);
    const slots = Object.keys(LAB_AD_CAP) as LabAd[];
    expect(slots).toHaveLength(5);
    for (const s of slots) expect([...Object.keys(DOUBLE_CAP), ...Object.keys(CAP)]).not.toContain(s);
    for (const s of slots) {
      for (let i = 0; i < LAB_AD_CAP[s]; i++) {
        expect(labAdLeft(save, s)).toBe(true);
        countAd(save, s);
      }
      expect(labAdLeft(save, s)).toBe(false);
    }
  });
});
