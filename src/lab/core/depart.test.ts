// §3.3.219: the tower, the hunt and the league each say that a race of theirs began, and only when it did.
import { beforeEach, expect, it, vi } from 'vitest';
import type { Free } from '../../free';
import { parseSave } from '../../meta';

const events: [string, object][] = [];
vi.mock('../../funnel', async (real) => ({
  ...(await real<typeof import('../../funnel')>()),
  event: (n: string, p: object) => events.push([n, p]),
}));

const { freeHook } = await import('../../free');
const tower = await import('../tower/flow');
const hunt = await import('../hunt/flow');
const league = await import('../league/flow');

const save = () => parseSave(JSON.stringify({ v: 7, races: 80, cash: 1000 }));
const show = () => {};
type On<F extends (...a: never[]) => unknown> = Parameters<F>[1];
const RIDES = {
  tower: () => tower.ride(save(), 1, { name: () => '', rule: () => '', show }),
  hunt: () =>
    hunt.ride(save(), { name: '', rule: '', who: '', bar: () => ({ off: () => {} }), show } as unknown as On<
      typeof hunt.ride
    >),
  league: () => league.ride(save(), { name: '', who: () => '', show }),
};

let gone: Free[] = [];
beforeEach(() => {
  events.length = 0;
  gone = [];
});

it.each(Object.entries(RIDES))('%s says so once it is on the road, and a restart is the same race', (mode, ride) => {
  freeHook.go = (f) => gone.push(f) > 0;
  expect(ride()).toBe(true);
  expect(events).toEqual([['side_start', { mode }]]);
  const next = vi.fn();
  const r = gone[0].rally;
  r?.opts(save(), 100);
  r?.again?.({ next } as never);
  expect(next).toHaveBeenCalledWith('restart');
  expect(events).toHaveLength(1);
});

it.each(Object.entries(RIDES))('%s says nothing when the game is elsewhere', (_, ride) => {
  freeHook.go = () => false;
  expect(ride()).toBe(false);
  freeHook.go = undefined;
  expect(ride()).toBe(false);
  expect(events).toEqual([]);
});
