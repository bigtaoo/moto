import { describe, expect, it } from 'vitest';
import type { RaceStart } from '../../server/mpProtocol';
import type { RaceRun } from '../app/race';
import { mpPay } from '../mpPrize';
import { TICK_HZ } from '../sim/config';
import { seatRider } from '../sim/seats';
import { World } from '../sim/world';
import { standings } from './mpResults';
import { NetRace } from './netRace';
import { netOpts } from './opts';

const NOBODY: ReadonlySet<number> = new Set();
const CAREER = { div: 0, tier: 0, endless: 0, reborn: 0 };

/** The race of `seed` between two people on a 500 m road, hands off, as seat `seat`'s client steps it. */
function client(seed: number, seat: number) {
  const start = {
    seed,
    seat,
    humans: [0, 1],
    tags: [11, 22],
    fpb: 3,
    hashEvery: 0,
  } as unknown as RaceStart;
  const live = new World(netOpts(start, 500));
  const race = {
    live,
    world: new World(netOpts(start, 500)),
    recorder: { capture: () => {} },
    view: {},
  };
  const net = new NetRace(race as unknown as RaceRun, start, {
    input: () => {},
    hash: () => {},
    done: () => {},
    racing: () => true,
  });
  /** The relay's pulses, until `done`. */
  const ride = (done: () => boolean): void => {
    while (!done()) net.add({ to: live.tick + 3, ins: [] }, 0);
  };
  return { net, live, start, ride };
}

// §3.3.277: with every rival home the race is called on the people still out (SWEEP_S) and they are placed by
// distance; the world steps on under the finish line's beat, and one who rolls over the line in it was counted
// in again as 9th of eight, which pays nothing.
describe('the places of an online race', () => {
  const pays = (c: ReturnType<typeof client>): number[] =>
    standings(c.net.placeOf.bind(c.net), c.start, NOBODY)
      .sort((a, b) => a.seat - b.seat)
      .map((r) => mpPay(CAREER, r.place, r.beat));

  it.each([
    [230, [4, 8]],
    [29, [7, 8]],
  ])('stay what they were as the race ended (seed %i)', (seed, places) => {
    const c = client(seed, 1);
    c.ride(() => c.net.liveOver >= 0);
    const at = pays(c);
    expect([0, 1].map((k) => c.net.placeOf(k))).toEqual(places);
    expect(Math.min(...at)).toBeGreaterThan(0);

    const end = c.live.tick + 2.5 * TICK_HZ;
    c.ride(() => c.live.tick >= end);
    // the case itself: the world has counted the one behind in again
    expect(c.live.placeOf(seatRider(c.live, 1))).toBe(9);
    expect([0, 1].map((k) => c.net.placeOf(k))).toEqual(places);
    expect(pays(c)).toEqual(at);
  });

  it('are the standings of the moment before the end', () => {
    const c = client(21, 0);
    c.ride(() => c.live.tick >= 300);
    for (const k of [0, 1]) expect(c.net.placeOf(k)).toBe(c.live.placeOf(seatRider(c.live, k)));
  });
});
