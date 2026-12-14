// T03 (§3.3.119): the ghost's chunk (src/app/ghostRun.ts) had no test. It fills `ghostHook` in: which road a
// free race is ridden on, the ghost made for a race, and the run kept as the next ghost when it beats the old.
// The store, the playback and the drawing are stood in for; slotOf and sameRoad are the real ones.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Ghost } from '../ghostCode';
import type { WorldOpts } from '../sim/types';

const host = vi.hoisted(() => ({
  on: true,
  kept: new Map<string, Ghost>(),
  put: [] as [string, Ghost][],
  views: 0,
  disposed: 0,
  fin: 0,
  daily: 0,
  bad: false,
  top: null as Ghost | null,
  sent: [] as Ghost[],
  asked: [] as [number, number][],
}));
vi.mock('../netGhost', () => ({
  netGhost: {
    peek: () => host.top,
    send: (g: Ghost) => host.sent.push(g),
    prefetch: (day: number, near: number) => {
      host.asked.push([day, near]);
      return Promise.resolve(host.top);
    },
  },
}));
vi.mock('../ghostStore', async (orig) => ({
  ...(await orig<typeof import('../ghostStore')>()),
  ghostStore: () => ({
    get on() {
      return host.on;
    },
    ready: Promise.resolve(),
    peek: (slot: string) => host.kept.get(slot) ?? null,
    take: (slot: string) => host.kept.get(slot) ?? null,
    put: (slot: string, g: Ghost) => {
      host.put.push([slot, g]);
      return Promise.resolve();
    },
  }),
}));
vi.mock('../ghostCode', async (orig) => ({
  ...(await orig<typeof import('../ghostCode')>()),
  finTicks: () => host.fin,
  toGhost: (rec: { opts: WorldOpts }, s: number) => ({ v: 0, o: rec.opts, end: 0, h: '', s, d: '' }),
  toReplay: (g: Ghost) => {
    if (host.bad) throw new Error('bad rows');
    return { v: g.v, opts: g.o, rows: [], end: g.end, hash: g.h };
  },
}));
vi.mock('../dailyDay', async (orig) => ({
  ...(await orig<typeof import('../dailyDay')>()),
  dailyScore: () => ({ total: host.daily }),
}));
vi.mock('../sim/replay', () => ({
  Playback: class {
    world = { tick: 0, events: [1] };
    done = false;
    step() {
      this.world.tick++;
    }
  },
  Recorder: class {},
}));
vi.mock('../view/ghostView', () => ({
  GhostView: class {
    constructor() {
      host.views++;
    }
    update() {}
    dispose() {
      host.disposed++;
    }
  },
}));
vi.mock('../view/scene', () => ({ RaceView: class {} }));

const { ghostHook } = await import('./race');
await import('./ghostRun');
await new Promise((r) => setTimeout(r, 0));
const bootAsk = [...host.asked]; // the chunk asks for today's run to chase once the store is read
const { ghostNews } = await import('../challenge');
const { dailyOpts } = await import('../dailyDay');
const { today } = await import('../daily');

const ghost = (o: WorldOpts, s: number): Ghost => ({ v: 0, o, end: 0, h: '', s, d: '' });
const run = (opts: WorldOpts, raced = false) =>
  ({
    world: { tick: 0 },
    falls: 0,
    ghost: raced ? {} : null,
    view: { riders: [{ body: 0, ride: 0 }] },
    recorder: { finish: () => ({ opts }) },
  }) as unknown as Parameters<NonNullable<typeof ghostHook.keep>>[0];

beforeEach(() => {
  host.on = true;
  host.kept.clear();
  host.put.length = 0;
  host.bad = false;
  host.fin = 0;
  host.daily = 0;
  host.top = null;
  host.sent.length = 0;
  host.asked.length = 0;
  ghostNews.dare = null;
  ghostNews.last = null;
});

describe('the ghost chunk', () => {
  it('fills every hook in', () => {
    expect(typeof ghostHook.road).toBe('function');
    expect(typeof ghostHook.make).toBe('function');
    expect(typeof ghostHook.keep).toBe('function');
  });

  it("rides a free race on a friend's dare, else on its ghost's road, else on a road of its own", () => {
    const road = ghostHook.road as (o: WorldOpts) => void;
    const o: WorldOpts = { seed: 5, div: 1, tier: 0 };
    road(o);
    expect(o.seed).toBe(5); // no ghost, no dare
    host.kept.set('f1_0', ghost({ seed: 77, div: 1, tier: 0 }, 900));
    road(o);
    expect(o.seed).toBe(77);
    ghostNews.dare = { daily: false, seed: 4242, div: 1, tier: 0, val: 800 };
    road(o);
    expect(o.seed).toBe(4242);
    const week: WorldOpts = { seed: 5, div: 1, tier: 0, mutator: 'bigheads' as WorldOpts['mutator'] };
    road(week); // the week's theme is not the dare's road
    expect(week.seed).toBe(5);
    host.on = false;
    ghostNews.dare = null;
    const off: WorldOpts = { seed: 5, div: 1, tier: 0 };
    road(off);
    expect(off.seed).toBe(5);
  });

  it('makes a ghost only for a race on the same road, and none from rows that will not play', () => {
    const make = ghostHook.make as NonNullable<typeof ghostHook.make>;
    const o: WorldOpts = { seed: 9, div: 0, tier: 0 };
    expect(make(run(o), o, false)).toBeNull();
    host.kept.set('f0_0', ghost({ seed: 8, div: 0, tier: 0 }, 900));
    expect(make(run(o), o, false)).toBeNull(); // another road
    host.kept.set('f0_0', ghost(o, 900));
    const before = host.views;
    const g = make(run(o), o, false);
    expect(g).not.toBeNull();
    expect(host.views).toBe(before + 1);
    // it catches up at most four ticks at a time, and its world's events never reach the race
    const w = { tick: 10 } as never;
    g?.tick(w);
    expect((g as unknown as { world: { tick: number; events: unknown[] } }).world.tick).toBe(4);
    expect((g as unknown as { world: { events: unknown[] } }).world.events).toEqual([]);
    g?.tick(w);
    g?.tick(w);
    g?.tick(w);
    expect((g as unknown as { world: { tick: number } }).world.tick).toBe(10);
    g?.frame(0.016, 0.5);
    g?.dispose();
    expect(host.disposed).toBe(1);
    host.bad = true;
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(make(run(o), o, false)).toBeNull();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
    host.on = false;
    host.bad = false;
    expect(make(run(o), o, false)).toBeNull();
  });

  it('keeps a free run that beat its ghost (fewer ticks), and not one that lost', () => {
    const keep = ghostHook.keep as NonNullable<typeof ghostHook.keep>;
    const o: WorldOpts = { seed: 3, div: 2, tier: 0 };
    host.kept.set('f2_0', ghost(o, 1000));
    host.fin = 1100;
    keep(run(o, true), false);
    expect(host.put).toEqual([]);
    expect(ghostNews.last).toMatchObject({ daily: false, s: 1100, was: 1000, raced: true, dare: null });
    expect(ghostNews.last?.code).toBeTruthy();
    host.fin = 900;
    keep(run(o, true), false);
    expect(host.put.map(([slot, g]) => [slot, g.s])).toEqual([['f2_0', 900]]);
    host.fin = 0; // never crossed the line: nothing to keep, nothing to dare with
    keep(run(o), false);
    expect(host.put).toHaveLength(1);
    expect(ghostNews.last?.code).toBeNull();
  });

  it("keeps a daily run that scored more, and a beaten dare lets the stage's own road back", () => {
    const keep = ghostHook.keep as NonNullable<typeof ghostHook.keep>;
    const o = dailyOpts(today());
    host.kept.set('d', ghost(o, 500));
    ghostNews.dare = { daily: true, seed: today(), div: o.div ?? 0, tier: o.tier ?? 0, val: 600 };
    host.daily = 700;
    keep(run(o), true);
    expect(ghostNews.last?.dare).toEqual({ val: 600, beat: true });
    expect(ghostNews.dare).toBeNull();
    expect(host.put.map(([slot, g]) => [slot, g.s])).toEqual([['d', 700]]);
  });
});

// T12 (§3.3.132): the daily's run to chase may be one of the day's best from other players (src/netGhost.ts)
describe("the day's top run", () => {
  const make = ghostHook.make as NonNullable<typeof ghostHook.make>;
  const keep = ghostHook.keep as NonNullable<typeof ghostHook.keep>;
  const o = (): WorldOpts => dailyOpts(today());

  it('is asked for as the chunk loads, above no own ghost', () => {
    expect(bootAsk).toEqual([[today(), 0]]);
  });

  it('is ridden when it has come back and beats the own ghost', () => {
    host.kept.set('d', ghost(o(), 3000));
    host.top = ghost(o(), 3500);
    const r = run(o());
    expect(make(r, o(), true)).not.toBeNull();
    host.daily = 3200;
    keep(run(o(), true), true);
    expect(ghostNews.last).toMatchObject({ daily: true, s: 3200, was: 3000, top: 3500 });
  });

  it('is not ridden when the own ghost is better, or on a free race', () => {
    host.kept.set('d', ghost(o(), 4000));
    host.top = ghost(o(), 3500);
    make(run(o()), o(), true);
    host.daily = 100;
    keep(run(o(), true), true);
    expect(ghostNews.last?.top).toBeNull();
    const free: WorldOpts = { seed: 5, div: 1, tier: 0 };
    make(run(free), free, false);
    host.fin = 900;
    keep(run(free, true), false);
    expect(ghostNews.last?.top).toBeNull();
  });

  it('is not ridden when it is of another road', () => {
    host.top = ghost({ ...o(), seed: o().seed + 1 }, 3500);
    expect(make(run(o()), o(), true)).toBeNull();
  });

  it('falls back to the own ghost when it has not come back (offline)', () => {
    host.kept.set('d', ghost(o(), 3000));
    expect(make(run(o()), o(), true)).not.toBeNull();
    host.daily = 2000;
    keep(run(o(), true), true);
    expect(ghostNews.last).toMatchObject({ raced: true, top: null, was: 3000 });
  });

  it('falls back to the own ghost when it cannot be played', () => {
    host.kept.set('d', ghost(o(), 3000));
    host.top = ghost(o(), 3500);
    host.bad = true;
    expect(make(run(o()), o(), true)).toBeNull(); // the own one cannot be either, here: same stand-in
  });

  it("sends the day's new best, and asks for one above it", () => {
    host.kept.set('d', ghost(o(), 3000));
    host.daily = 3300;
    keep(run(o()), true);
    expect(host.sent.map((g) => g.s)).toEqual([3300]);
    expect(host.asked).toEqual([[today(), 3300]]);
    host.daily = 10; // not a new best: nothing sent
    host.kept.set('d', ghost(o(), 3300));
    keep(run(o()), true);
    expect(host.sent).toHaveLength(1);
  });

  it('never sends a free race', () => {
    const free: WorldOpts = { seed: 5, div: 1, tier: 0 };
    host.fin = 900;
    keep(run(free), false);
    expect(host.put).toHaveLength(1);
    expect(host.sent).toHaveLength(0);
  });
});
