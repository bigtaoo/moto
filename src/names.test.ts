import { afterEach, describe, expect, it } from 'vitest';
import { loadLang, setLang } from './i18n';
import * as C from './sim/config';
import * as L from './sim/ladder';
import { classRoad, riderLabel, ruleLine, stageLabel, stageName, tierName } from './names';
import { World } from './sim/world';
import { nameOf, setMe } from './view/me';

afterEach(() => setLang('en'));

describe('names (S05)', () => {
  it('reads in English exactly as the sim names things', () => {
    for (let tier = 0; tier < L.TIERS.length; tier++) {
      expect(tierName(tier)).toBe(L.TIERS[tier].name);
      for (let div = 0; div < L.DIVISIONS.length; div++) {
        expect(stageName(div, 0)).toBe(L.DIVISIONS[div].name);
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

  it('names the road a licence class rides, not the division it stands in for (G18a)', () => {
    for (let cls = 0; cls <= 6; cls++)
      for (let tier = 0; tier < L.TIERS.length; tier++)
        for (let div = 0; div < L.DIVISIONS.length; div++) {
          const st = L.stage(div, tier, 1, cls);
          expect(stageName(div, tier, 1, cls)).toBe(st.name);
          expect(stageLabel(st, div)).toBe(st.name);
        }
    expect(stageName(0, 0, 0, 1)).toBe('Crane Harbour');
    expect(stageName(0, 0, 0, 2)).toBe('Trolley Park');
    expect(stageName(1, 0, 0, 2)).toBe('Crane Harbour');
    expect(stageName(2, 0, 0, 0, 6)).toBe('Trolley Park');
    expect([3, 4, 5].map((cls) => stageName(0, 0, 0, cls))).toEqual(['Runway Nine', 'Dizzy Funfair', 'Proving Ground']);
    // a save past the last class, and a stage off the ladder, still have a name
    expect(stageName(0, 0, 0, 99)).toBe('Proving Ground');
    expect(stageName(-3, 9)).toBe(stageName(0, 2));
  });

  it('names a slot’s road without its season, and in Legend every road it has (G18b)', () => {
    expect(classRoad(0, 3)).toBe('Runway Nine');
    expect(classRoad(0, 6, 0)).toBe('Proving Ground');
    const all = classRoad(0, 6).split(' / ');
    expect(all).toHaveLength(3);
    expect(all[0]).toBe('Proving Ground');
  });

  it('writes a race’s rules out while there are two, and only their names past that (G18b)', () => {
    expect(ruleLine('', [])).toBe('');
    expect(ruleLine('', [false, 'Rain: puddles', undefined])).toBe('Rain: puddles');
    expect(ruleLine('This week: Rush hour', ['Rain: puddles'])).toBe('This week: Rush hour · Rain: puddles');
    expect(ruleLine('House rule: X', ['Rain: puddles', '夜战：混混成对'])).toBe('House rule: X · Rain · 夜战');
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

  it('names the seven as the league does for its race, and as ever for the next (G20)', () => {
    const { riders } = new World({ seed: 1, length: 400 });
    setMe(0, undefined, ['Quarry 3', 'Windmill 8']);
    expect([1, 2, 3].map((id) => nameOf(riders[id]))).toEqual(['Quarry 3', 'Windmill 8', riderLabel(riders[3].name)]);
    expect(nameOf(riders[0])).toBe(riderLabel('You'));
    setMe(0);
    expect(nameOf(riders[1])).toBe(riderLabel(riders[1].name));
  });
});
