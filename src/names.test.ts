import { afterEach, describe, expect, it } from 'vitest';
import { loadLang, setLang } from './i18n';
import * as C from './sim/config';
import * as L from './sim/ladder';
import { divName, riderLabel, stageLabel, stageName, tierName } from './names';

afterEach(() => setLang('en'));

describe('names (S05)', () => {
  it('reads in English exactly as the sim names things', () => {
    for (let tier = 0; tier < L.TIERS.length; tier++) {
      expect(tierName(tier)).toBe(L.TIERS[tier].name);
      for (let div = 0; div < L.DIVISIONS.length; div++) {
        expect(divName(div)).toBe(L.DIVISIONS[div].name);
        for (const plus of [0, 3]) {
          const st = L.stage(div, tier, plus);
          expect(stageName(div, tier, plus)).toBe(st.name);
          expect(stageLabel(st, div)).toBe(st.name);
        }
      }
    }
    for (const r of C.ROSTER) expect(riderLabel(r.name)).toBe(r.name);
    expect(riderLabel(C.GANG.name)).toBe(C.GANG.name);
  });

  it('shows no English zone or season name in Chinese', async () => {
    await loadLang('zh');
    const st = L.stage(4, 2, 2);
    expect(stageLabel(st, 4)).toBe(stageName(4, 2, 2));
    expect(stageLabel(st, 4)).not.toMatch(/Neon|Coast|Legend/);
    expect(stageLabel(st, 4)).toMatch(/ \+2$/);
    expect(riderLabel('You')).toBe('你');
    expect(riderLabel(C.GANG.name)).not.toBe(C.GANG.name);
  });
});
