// T03 (§3.3.119): the three side races' endings (src/sideRaces.ts) had no test. Each one settles, hands
// the race on to be counted and stored (once: raceStore.test.ts), sends its one event and puts its card up; the card's buttons go
// where they say. The settling itself is tested in free.test.ts, shift.test.ts and dailyRace.test.ts.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseSave, type Save } from './meta';
import type { World } from './sim/world';
import type { Free } from './free';
import type { SideCtx } from './sideRaces';

const host = vi.hoisted(() => ({
  saved: 0,
  events: [] as { name: string; data?: unknown }[],
  tallied: 0,
  lab: [] as unknown[],
  submitted: [] as unknown[][],
}));
vi.mock('./saveStore', async (orig) => {
  const m = await orig<typeof import('./saveStore')>();
  const store = new m.SaveStore();
  store.write = () => {
    host.saved++;
  };
  return { ...m, store };
});
vi.mock('./funnel', () => ({ event: (name: string, data?: unknown) => host.events.push({ name, data }) }));
vi.mock('./raceEnd', () => ({
  raceOver: (_s: unknown, kind: string, e: unknown) => {
    host.tallied++;
    host.lab.push(e);
    return Promise.resolve(kind);
  },
}));
vi.mock('./boardGuard', () => ({
  dailyWrong: () => null,
  submitSane: (...a: unknown[]) => host.submitted.push(a),
}));
// the save is read with the real modules; only the settling is stood in for
vi.mock('./free', async (orig) => ({
  ...(await orig<typeof import('./free')>()),
  settleFree: () => ({ place: 2, stake: 500, paid: 900 }),
}));
vi.mock('./shift', async (orig) => ({
  ...(await orig<typeof import('./shift')>()),
  settleShift: () => ({ caught: 3, of: 5, earned: 240 }),
}));
vi.mock('./dailyRace', async (orig) => ({
  ...(await orig<typeof import('./dailyRace')>()),
  settleDailyRace: () => ({ score: { total: 1234, place: 1 }, best: true, runs: 2, paid: 300, pts: 1234 }),
}));

const { finishFree, finishShift, finishDaily } = await import('./sideRaces');

const w = {} as World;
const free: Free = { div: 1, tier: 0, stake: 500 } as Free;

function ctx(save: Save) {
  const on: Record<string, Record<string, () => void>> = {};
  const card = (kind: string) => (_r: unknown, _s: Save, acts: Record<string, () => void>) => (on[kind] = acts);
  const c = {
    save,
    shifts: 4,
    pickFree: vi.fn((go: (f: Free) => void) => go(free)),
    results: { showFree: card('free'), showShift: card('shift'), showDailyRace: card('daily') },
    shown: vi.fn(),
    next: vi.fn(),
    home: vi.fn(),
    stake: vi.fn(),
  };
  return { c, on, sc: c as unknown as SideCtx };
}

beforeEach(() => {
  host.saved = 0;
  host.tallied = 0;
  host.lab.length = 0;
  host.events.length = 0;
  host.submitted.length = 0;
});

describe('side races', () => {
  it('tells the lab what a free race won, not the stake come back with it (§3.3.215)', () => {
    finishFree(ctx(parseSave(null)).sc, w, free, 0); // 900 back on 500
    finishFree(ctx(parseSave(null)).sc, w, { ...free, stake: 2000 }, 0); // and on 2000: a loss is no payment
    expect(host.lab).toMatchObject([{ paid: 400 }, { paid: 0 }]);
  });

  it('a free race: kept, tallied, reported, and its card offers the same stake again only if it is affordable', () => {
    const save = parseSave(null);
    const { c, on, sc } = ctx(save);
    finishFree(sc, w, free, 1);
    expect([host.saved, host.tallied]).toEqual([0, 1]);
    // S19: the day's first race also puts tomorrow's gift up (src/tomorrow.test.ts); the race's own event after it
    expect(host.events.map((e) => e.name)).toEqual(['gift_offer', 'free_end']);
    expect(host.events[1]).toEqual({ name: 'free_end', data: { place: 2, stake: 500, paid: 900, div: 1, tier: 0 } });
    expect(c.shown).toHaveBeenCalled();
    save.cash = 100;
    on.free.again();
    expect(c.next).not.toHaveBeenCalled();
    save.cash = 600;
    on.free.again();
    expect(c.stake).toHaveBeenCalledWith(free);
    on.free.again(); // §3.3.215: the second tap of a double one takes no second stake
    expect(c.stake).toHaveBeenCalledTimes(1);
    expect(c.next).toHaveBeenCalledWith('free_end');
    on.free.pick();
    expect(c.pickFree).toHaveBeenCalled();
    expect(c.stake).toHaveBeenCalledTimes(2);
    expect(on.free.home).toBe(c.home);
  });

  it('a security shift: its bounty reported with the session count, and another shift or the cup after', () => {
    const { c, on, sc } = ctx(parseSave(null));
    finishShift(sc, w, 0);
    expect([host.saved, host.tallied]).toEqual([0, 1]);
    expect(host.events.find((e) => e.name === 'shift_end')).toEqual({
      name: 'shift_end',
      data: { caught: 3, of: 5, cash: 240, n: 4 },
    });
    on.shift.again();
    expect(c.next).toHaveBeenLastCalledWith('shift_end');
    on.shift.shift();
    expect(c.next).toHaveBeenLastCalledWith('shift_end', true);
  });

  it("today's challenge: its points go to the board, and again is another run", () => {
    const { c, on, sc } = ctx(parseSave(null));
    finishDaily(sc, w, 2);
    expect([host.saved, host.tallied]).toEqual([0, 1]);
    expect(host.events.find((e) => e.name === 'drace_end')).toEqual({
      name: 'drace_end',
      data: { score: 1234, place: 1, best: true, runs: 2, paid: 300 },
    });
    expect(host.submitted).toEqual([['daily_points', 1234, null]]);
    on.daily.again();
    expect(c.next).toHaveBeenCalledWith('drace_end');
  });
});
