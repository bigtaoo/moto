// §3.3.216: how often a race that is over writes the save. The pay, the counts (src/raceTally.ts) and the crash lab's
// departments each stored it: three writes a cup race, four or five a race of the lab's own.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as C from './sim/config';
import { botInput } from './sim/bot';
import { World } from './sim/world';
import { parseSave, type Save } from './meta';
import type { SideCtx } from './sideRaces';
import type { Free } from './free';

const h = vi.hoisted(() => ({ saved: [] as string[], stuck: false, leave: [] as (() => void)[] }));
vi.hoisted(() => {
  vi.stubGlobal('window', {
    addEventListener: (n: string, f: () => void) => void (n === 'pagehide' && h.leave.push(f)),
  });
});
vi.mock('./saveStore', async (orig) => {
  const m = await orig<typeof import('./saveStore')>();
  const store = new m.SaveStore();
  store.write = (json: string) => void h.saved.push(json);
  return { ...m, store };
});
vi.mock('./lazy', async (orig) => {
  const m = await orig<typeof import('./lazy')>();
  const load = (what: string, imp: () => Promise<unknown>, o?: object) =>
    h.stuck && what === 'raceTally' ? new Promise(() => {}) : m.load(what, imp, o);
  return { ...m, load };
});
const { paidUp, settleWorld } = await import('./raceEnd');
const { finishDaily, finishFree, finishShift } = await import('./sideRaces');
const { sideOver } = await import('./lab/core/sideEnd');
const { allRules } = await import('./lab/testRules');
await Promise.all([allRules(), import('./raceTally')]);

const w = new World({ seed: 7 });
while (!w.over && w.tick < 400 * C.TICK_HZ) {
  botInput(w);
  w.step();
  w.events.length = 0;
}
const old = (): Save => parseSave(JSON.stringify({ v: 7, races: 80, played: 80, cash: 9000 }));
const ctx = (save: Save): SideCtx => {
  const card = () => {};
  const results = { showFree: card, showShift: card, showDailyRace: card };
  return { save, shifts: 1, results, shown: card, next: card, home: card, stake: card } as unknown as SideCtx;
};
const races: Record<string, (s: Save) => void> = {
  cup: (s) => void settleWorld(s, w, 1),
  free: (s) => finishFree(ctx(s), w, { div: 1, tier: 0, stake: 500 } as Free, 1),
  shift: (s) => finishShift(ctx(s), w, 1),
  daily: (s) => finishDaily(ctx(s), w, 1),
  hunt: (s) => sideOver(ctx(s), 'hunt', { cash: 700 }, { w, falls: 1 }, () => {}),
};

beforeEach(() => {
  h.saved.length = 0;
  h.stuck = false;
});
afterEach(() => vi.useRealTimers());

describe('a race that is over', () => {
  for (const [kind, over] of Object.entries(races))
    it(`${kind}: writes the save once, with the counts and the departments in it`, async () => {
      // §3.3.264: until it is stored, however long the counts take; the second it would be stored without them after
      // is the test's own, and once that is over too nothing more is written
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      const s = old();
      over(s);
      expect(h.saved.length).toBe(0);
      await paidUp();
      expect(h.saved.length).toBe(1);
      await vi.advanceTimersByTimeAsync(1500);
      expect(h.saved.length).toBe(1);
      expect(h.saved[0]).toBe(JSON.stringify(parseSave(h.saved[0])));
      const back = parseSave(h.saved[0]);
      expect([back.cash, back.lab.core]).toEqual([s.cash, s.lab.core]);
    });

  it('is written after a second when a chunk does not come', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    h.stuck = true;
    const s = old();
    settleWorld(s, w, 1);
    await vi.advanceTimersByTimeAsync(900);
    expect(h.saved.length).toBe(0);
    await vi.advanceTimersByTimeAsync(200);
    expect(h.saved.length).toBe(1);
    expect(parseSave(h.saved[0]).cash).toBe(s.cash);
  });

  it('is written as the page goes, when that is before', () => {
    h.stuck = true;
    const s = old();
    settleWorld(s, w, 1);
    expect(h.saved.length).toBe(0);
    for (const f of h.leave) f();
    expect(h.saved.length).toBe(1);
    expect(parseSave(h.saved[0]).races).toBe(81);
    for (const f of h.leave) f();
    expect(h.saved.length).toBe(1);
  });
});
