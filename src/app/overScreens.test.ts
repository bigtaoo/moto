// T02 item 6 (§3.3.118): the pit's settlement (src/career.ts `hooks.pit`) is registered by the garage chunk,
// so every race start must fetch it, and a fetch that failed must be tried again at the next one.
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { LazySlot } from '../lazySlot';
import { GameFlow } from '../gameFlow';

const lab = vi.hoisted(() => ({ asked: 0 }));
vi.mock('../lab/core/run', () => ({ lab: { preload: () => (lab.asked++, Promise.resolve()), whole: false } }));
vi.mock('../view/showcase', () => ({}));
vi.mock('../view/podium', () => ({}));
vi.mock('../view/highlight', () => ({}));

const { OverScreens } = await import('./overScreens');
type Ctx = ConstructorParameters<typeof OverScreens>[0];

function over(make: () => Promise<object>, races = 0) {
  const garage = new LazySlot('garage', make);
  const hud = {
    loadGarage: vi.fn((loud = true) => garage.get(loud)),
    results: { preload: vi.fn(() => Promise.resolve()) },
    menu: { preload: vi.fn(() => Promise.resolve()) },
  };
  const ctx = { flow: new GameFlow(), hud, save: () => ({ races }) } as unknown as Ctx;
  return { o: new OverScreens(ctx), hud, garage };
}

const settle = () => new Promise((r) => setTimeout(r, 0));

describe('race-start prefetch (T02 item 6)', () => {
  it('fetches the garage, quietly, with the results and the menu', async () => {
    const make = vi.fn(() => Promise.resolve({}));
    const { o, hud, garage } = over(make);
    o.prefetch();
    await settle();
    expect(hud.loadGarage).toHaveBeenCalledWith(false);
    expect(hud.results.preload).toHaveBeenCalled();
    expect(hud.menu.preload).toHaveBeenCalled();
    expect(garage.value).not.toBeNull();
    expect(make).toHaveBeenCalledTimes(1);
  });

  it('a garage that failed at one race start is fetched again at the next', async () => {
    vi.useFakeTimers();
    let fail = true;
    const make = vi.fn(() => (fail ? Promise.reject(new Error('net')) : Promise.resolve({})));
    const { o, garage } = over(make);
    o.prefetch();
    await vi.advanceTimersByTimeAsync(600);
    expect([make.mock.calls.length, garage.value]).toEqual([2, null]); // tried twice (src/lazy.ts), reported, not shown
    fail = false;
    await vi.advanceTimersByTimeAsync(60_000); // a race later
    o.prefetch();
    await vi.advanceTimersByTimeAsync(0);
    expect(garage.value).not.toBeNull();
    vi.useRealTimers();
  });

  it("leaves the crash lab alone in a new player's first race, and has it for the one that opens it (§3.3.216, X02)", async () => {
    for (const [races, asked] of [
      [0, 0],
      [1, 1],
      [3, 1],
      [60, 1],
    ]) {
      lab.asked = 0;
      over(() => Promise.resolve({}), races).o.prefetch();
      await settle();
      await settle();
      expect([races, lab.asked]).toEqual([races, asked]);
    }
  });

  it('runs at both race starts: off the title card and the next race or a restart', () => {
    const src = readFileSync(new URL('./director.ts', import.meta.url), 'utf8');
    for (const name of ['enterRace', 'nextRace']) {
      const at = src.indexOf(`readonly ${name} = `);
      expect(at).toBeGreaterThan(0);
      const body = src.slice(at, src.indexOf('\n  };', at));
      expect(body).toContain('this.over.prefetch()');
    }
  });
});
