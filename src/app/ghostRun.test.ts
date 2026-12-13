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
vi.mock('../dailyRace', async (orig) => ({
  ...(await orig<typeof import('../dailyRace')>()),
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
const { ghostNews } = await import('../challenge');
const { dailyOpts } = await import('../dailyRace');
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
