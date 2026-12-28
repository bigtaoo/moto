// §3.3.207: what the wingman is worth on the road, through the block the race is really given. A star is the same
// star in every class: he was measured by the sim's table and then cut down by the licence's harder rivals.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { newCup } from '../../cup';
import { parseSave, type Save } from '../../meta';
import { LAST_CLASS } from '../../rebirthRule';
import { blockOf, foeNow, foeOf, raceClass, SETTLING, steep } from '../core/build';
import { lab } from '../core/run';

vi.mock('../../funnel', () => ({ event: () => {} }));

const { rules, wingPower } = await import('./rules');
const { CREW, STYLE } = await import('./table');

await (await import('../testRules')).allRules();

let mine = 1000;
/** The lab with nothing in it but the player's own strength and the crew. */
vi.spyOn(lab, 'adds').mockImplementation((s) => [
  { id: 'research', add: { attack: mine - 1000, defence: mine - 1000 } },
  { id: 'crew', add: rules.add?.(s, 0) ?? {} },
]);
afterEach(() => {
  mine = 1000;
});

const RACES = 200;
const earned = (cls: number, tier: number, more: object = {}) => ({
  reborn: cls,
  tier,
  ...more,
  lab: { core: { played: 0 }, licence: { earned: cls } },
});
const withCrew = (more: object, stars: number, wing = 0): Save => {
  const s = parseSave(JSON.stringify({ v: 7, races: RACES, ...more }));
  s.lab.crew = { signed: wing ? [wing] : [], mate: true, wing };
  s.lab.mods = { stars: { [`m${wing}`]: stars } };
  return s;
};

/** His blow and his toughness as the race feels them, by the strength of the rivals in that race. */
function felt(s: Save): [number, number] {
  const b = blockOf(lab, s, s.tier, 1);
  const foe = foeOf(raceClass(lab, s), s.tier);
  if (!b?.build) throw new Error('no block');
  return [b.build.wing.dealt / foe, 1e9 / b.build.wing.taken / foe];
}
/** Within a hundredth of what `stars` are worth against a rival of the same strength. */
function same(s: Save, stars: number, wing: number, at: string): void {
  const [hit, tough] = wingPower(wing, stars);
  const [a, b] = felt(s);
  expect(Math.abs(a / steep(hit) - 1), `${at}: hits ${a.toFixed(3)}`).toBeLessThan(0.01);
  expect(Math.abs(b / steep(tough) - 1), `${at}: stands ${b.toFixed(3)}`).toBeLessThan(0.01);
}

describe('the wingman on the road', () => {
  const STARS = [1, 2, 3, 4, 5, 6];

  it('is worth the same star for star in every class and season, and at every endless level', () => {
    for (let cls = 0; cls <= LAST_CLASS; cls++)
      for (const tier of [0, 1, 2])
        for (const endless of cls === LAST_CLASS && tier === 2 ? [0, 1, 10] : [0])
          for (const n of STARS)
            same(withCrew(earned(cls, tier, { endless }), n), n, 0, `class ${cls}.${tier}+${endless}, ${n} stars`);
  });

  it('whoever he is', () => {
    expect(STYLE).toHaveLength(CREW.length);
    for (const wing of CREW) same(withCrew(earned(3, 1), 4, wing), 4, wing, `rider ${wing}`);
  });

  it('is measured by the examiner in the exam', () => {
    const s = withCrew(earned(2, 2, { endless: 1 }), 3);
    s.cup = newCup(1);
    expect(foeNow(s, raceClass(lab, s), 2)).toBe(foeOf(3, 0));
    same(s, 3, 0, 'the exam');
  });

  it('is measured by the rivals a career held back really meets', () => {
    const met = new Set<number | undefined>();
    for (mine of [1000, 1300, 2300, 3200, 20_000]) {
      const s = withCrew({ ...earned(4, 1), lab: { core: { played: 0 } } }, 2);
      met.add(raceClass(lab, s));
      same(s, 2, 0, `held back at ${mine}`);
    }
    expect(met.size).toBeGreaterThan(3);
  });

  it('and by the old rivals and the ones between, for a career older than the lab', () => {
    for (let n = 0; n < SETTLING + 40; n += 4) {
      const s = withCrew({ ...earned(0, 2), lab: { core: { played: RACES - n } } }, 2);
      same(s, 2, 0, `race ${n + 1} with the lab`);
    }
  });
});
