// §3.3.207: the cup of a single race, the exam's or a skipped one, pays no crew cards. Through the real career and
// the licence office, which is what tells the crew: the career has put the next cup up by the time the crew settles.
import { describe, expect, it, vi } from 'vitest';
import { type RaceSummary, settleRace } from '../../career';
import { parseSave, type Save } from '../../meta';
import { ROSTER } from '../../sim/config';
import { DIVISIONS } from '../../sim/ladder';
import type { World } from '../../sim/world';
import { coreOf } from '../core/state';

vi.mock('../../funnel', () => ({ event: () => {} }));
const { Lab } = await import('../core/run');
const licence = await import('../licence/rules');
const { rules } = await import('./rules');
const { crewOf } = await import('./record');

const lab = new Lab([
  { id: 'research', rules: () => Promise.resolve({ rules: { add: () => ({ attack: 50_000, defence: 50_000 }) } }) },
  { id: 'licence', rules: () => Promise.resolve({ rules: licence.rules }) },
  { id: 'crew', rules: () => Promise.resolve({ rules }) },
]);
await lab.preload();

const make = (more: object): Save =>
  parseSave(
    JSON.stringify({
      v: 7,
      races: 200,
      reborn: 2,
      ...more,
      lab: { core: { played: 0 }, licence: { earned: 2 }, crew: { signed: [1, 2], mate: true, wing: 0, sup: [1, 2] } },
    }),
  );
const champion = () => make({ tier: 2, div: DIVISIONS.length - 1, reach: DIVISIONS.length - 1, endless: 1 });
const BOSS = 3;

/** One cup race, the wingman in it and rivals 1 and 2 knocked off; the crew cards it paid. */
async function race(s: Save, place: number, busy = true): Promise<number> {
  const places = [place];
  for (let p = 1; places.length <= ROSTER.length; p++) if (p !== place) places.push(p);
  const none = Array(ROSTER.length + 1).fill(0);
  const pay = { kos: 0, grudgeKos: 0, shoves: 0, nearPay: 0, chainPay: 0, fines: 0, grudges: [] };
  const w = {
    boss: BOSS,
    riders: [
      ...Array.from({ length: 8 }, (_, id) => ({ id, koByPlayer: busy && (id === 1 || id === 2) ? 1 : 0 })),
      ...(busy ? [{ id: 8, ally: true, koByPlayer: 0 }] : []),
    ],
    placeOf: (r: { id: number }) => (r.id === BOSS ? 2 : 9),
    div: { tier: s.tier },
    divIndex: s.div,
    player: { place, weapon: null },
  } as unknown as World;
  const had = cards(s);
  settleRace(s, { place, places, ...pay, koPlayer: none, koByPlayer: none } as RaceSummary);
  await lab.settle(s, 'cup', { w, falls: 0, paid: 0 }, 1);
  return cards(s) - had;
}
const cards = (s: Save): number =>
  Object.entries(coreOf(s).cards).reduce((a, [id, n]) => a + (id[0] === 'm' ? (n ?? 0) : 0), 0);
const EMPTY = { ko: Array(8).fill(0), rode: false };

describe('the crew cards of a cup of one race', () => {
  it.each([
    ['exam', 1],
    ['exam', 5],
    ['skip', 1],
    ['skip', 5],
  ] as const)('%s, placed %i: none, and nothing left for the next cup', async (paper, place) => {
    const s = paper === 'exam' ? champion() : make({});
    expect(licence.sit(s, paper, 1, lab)).toBe(true);
    expect(await race(s, place)).toBe(0);
    expect(crewOf(s).cup).toEqual(EMPTY);
    // the next one is an ordinary cup, and pays for itself alone
    for (let i = 0; i < 4; i++) expect(await race(s, 5, false)).toBe(0);
  });

  it('nor for the races of the endless cup the exam broke off', async () => {
    const s = champion();
    for (let i = 0; i < 3; i++) expect(await race(s, 5)).toBe(0);
    licence.sit(s, 'exam', 1, lab);
    expect(await race(s, 5)).toBe(0);
    expect(crewOf(s).cup).toEqual(EMPTY);
  });

  it('while the ordinary cup after it pays as ever', async () => {
    const s = champion();
    licence.sit(s, 'exam', 1, lab);
    await race(s, 5);
    const paid = [];
    for (let i = 0; i < 4; i++) paid.push(await race(s, 5));
    expect(paid).toEqual([0, 0, 0, 3]);
  });
});
