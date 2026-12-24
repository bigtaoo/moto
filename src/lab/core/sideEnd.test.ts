// §3.3.213: the way out of each of the lab's own ways to race: what is stored before what, and what is handed on.
import { expect, it, vi } from 'vitest';
import { parseSave, type Save } from '../../meta';
import type { SideCtx } from '../../sideRaces';
import type { World } from '../../sim/world';

const h = vi.hoisted(() => ({ log: [] as unknown[] }));
vi.mock('../../meta', async (orig) => ({
  ...(await orig<typeof import('../../meta')>()),
  storeSave: () => h.log.push('store'),
}));
vi.mock('../../tomorrow', async (orig) => ({
  ...(await orig<typeof import('../../tomorrow')>()),
  raceDay: (_s: Save, _d: number, kind: string) => h.log.push(['day', kind]),
}));
vi.mock('../../raceEnd', () => ({
  tallyLater: (_s: Save, _w: World, falls: number) => h.log.push(['tally', falls]),
  labEnd: (_s: Save, kind: string, f: unknown) => (h.log.push(['lab', kind, f]), Promise.resolve(null)),
}));
const { sideOver } = await import('./sideEnd');

it('marks the day and stores the pay before the counts and the departments, and only then shows it', async () => {
  const w = {} as World;
  const home = vi.fn();
  const c = { save: parseSave(null), home, shown: () => h.log.push('shown') } as unknown as SideCtx;
  const done = { cash: 700, place: 2 };
  let end: Promise<unknown> | undefined;
  sideOver(c, 'hunt', done, { w, falls: 3, share: 1 }, (d, e, back) => {
    end = e;
    h.log.push(['show', d, back === home]);
  });
  expect(h.log).toEqual([
    ['day', 'event'],
    'store',
    ['tally', 3],
    ['lab', 'hunt', { w, falls: 3, share: 1, paid: 700 }],
    'shown',
    ['show', done, true],
  ]);
  expect(await end).toBeNull();
  expect(home).not.toHaveBeenCalled(); // the page's button does
});
