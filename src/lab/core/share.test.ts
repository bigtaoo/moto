// P12: the parts of the power on its page come to the power in the lobby, whatever the career has.
import { expect, it, vi } from 'vitest';
import { parseSave, type Save } from '../../meta';
import type { Adds, DeptId } from './dept';
import { power } from './power';
import { Lab, lab as game } from './run';
import { BARE, shares } from './share';
import { rolls } from '../../dice';

vi.mock('../../funnel', () => ({ event: () => {} }));
await game.preload();

const NOW = 1_766_000_000_000;
/** The growth model's one-hour-a-day life after 5, 20 and 50 hours (scripts/ui_audit/lives.ts), what counts of it. */
const LIFE = (hours: 5 | 20 | 50): Save => {
  const all = {
    5: [90, 0, 4, { r4: 3, w1: 3 }, 5, 3, [337728, 15430464, 26435584, 41842752, 53162304, 57249920], 40, '333333', []],
    20: [
      382,
      2,
      5,
      { r5: 4, w1: 4 },
      5,
      5,
      [652160, 13858304, 27064448, 40270592, 44358208, 57564352],
      130,
      '33333333333331',
      [5],
    ],
    50: [
      1055,
      3,
      5,
      { r5: 5, w1: 5 },
      5,
      7,
      [966592, 14172736, 27378880, 40585024, 44672640, 55992192],
      240,
      '33333333333333333333',
      [5, 2, 3],
    ],
  } as const;
  const [races, reborn, cur, stars, lv, row, worn, at, fight, signed] = all[hours];
  const tree = Array(row).fill(lv);
  return parseSave(
    JSON.stringify({
      v: 7,
      races,
      reborn,
      carry: 'bat',
      garage: { cur, owned: [0, 1, 2, 3, 4, 5] },
      lab: {
        core: { played: 4 },
        licence: { earned: reborn },
        archive: { xp: { 5: 12523, 20: 38533, 50: 84135 }[hours] },
        mods: { stars, plates: {} },
        research: { structure: tree, drive: tree, strike: tree, business: tree, basic: {} },
        gear: { worn, bag: [], lv: Array(6).fill(at) },
        train: { fight, ride: '', stunt: '' },
        crew: { signed, mate: true, sup: signed.slice(-2), feuds: Array(8).fill(3) },
      },
    }),
  );
};
const sum = (l: Lab, s: Save): number => shares(l, s, NOW).reduce((n, x) => n + x.n, BARE);

it('comes to the power of careers as they are played', () => {
  expect(BARE).toBe(1000);
  for (const hours of [5, 20, 50] as const) {
    const s = LIFE(hours);
    const of = shares(game, s, NOW).map((x) => x.of);
    expect(of).toEqual(
      expect.arrayContaining(['ride', 'weapon', 'gear', 'research', 'train', ...(hours > 20 ? ['crew'] : [])]),
    );
    expect(power(game, s, NOW)).toBeGreaterThan(1300);
    expect(sum(game, s)).toBe(power(game, s, NOW));
  }
});

it('has nothing to show for a career that has bought nothing', () => {
  const s = parseSave(JSON.stringify({ v: 7, races: 9, lab: { core: { played: 4 } } }));
  expect(shares(game, s, NOW)).toEqual([]);
  expect(power(game, s, NOW)).toBe(BARE);
});

/** A lab of departments that add what they are told to. */
async function labOf(adds: Partial<Record<DeptId, Adds>>): Promise<Lab> {
  const l = new Lab(
    (Object.keys(adds) as DeptId[]).map((id) => ({
      id,
      rules: () => Promise.resolve({ rules: { add: () => adds[id] ?? {} } }),
    })),
  );
  await l.preload();
  return l;
}

it('comes to the power whatever the numbers, and in every class', async () => {
  const IDS = ['mods', 'gear', 'research', 'train', 'crew', 'trophy'] as const;
  for (let seed = 0; seed < 300; seed++) {
    const r = rolls(seed, 1);
    const n = (most: number): number => (r() < 0.3 ? 0 : r() < 0.3 ? Math.floor(r() * 9) : Math.floor(r() * most));
    const some = (): Adds => ({
      attack: n(3000),
      defence: n(3000),
      top: n(4000),
      accel: n(200),
      push: n(200),
      steer: n(200),
      cash: n(100),
    });
    const l = await labOf(
      Object.fromEntries(
        IDS.slice(0, 1 + Math.floor(r() * 6)).map((id) => [
          id,
          { ...some(), ...(id === 'mods' ? { packed: n(2000) } : null) },
        ]),
      ),
    );
    const s = parseSave(JSON.stringify({ v: 7, races: 99, reborn: seed % 7, lab: { core: { played: 4 } } }));
    expect(sum(l, s), `seed ${seed}`).toBe(power(l, s, NOW));
  }
});

it('gives the same for the same numbers, whichever comes first, and nothing for money', async () => {
  const s = parseSave(JSON.stringify({ v: 7, races: 99, lab: { core: { played: 4 } } }));
  const add = { attack: 700, defence: 300 };
  const got = shares(
    await labOf({ crew: { cash: 50, data: 9 }, gear: add, train: add, mods: { packed: 500 } }),
    s,
    NOW,
  );
  expect(got.map((x) => x.of).sort()).toEqual(['gear', 'train', 'weapon']);
  const of = (id: string): number => got.find((x) => x.of === id)?.n ?? 0;
  expect(Math.abs(of('gear') - of('train'))).toBeLessThanOrEqual(1);
});

it('is the root’s own halves for one of attack and one of defence', async () => {
  const s = parseSave(JSON.stringify({ v: 7, races: 99, lab: { core: { played: 4 } } }));
  // alone each makes 2000 of 1000 x 4000; together they make 4000: 1000 then 2000, or 2000 then 1000
  const l = await labOf({ gear: { attack: 3000 }, train: { defence: 3000 } });
  expect(shares(l, s, NOW)).toEqual([
    { of: 'gear', n: 1500 },
    { of: 'train', n: 1500 },
  ]);
});
