// §3.3.209 (audit item 16): the lab's rules are a chunk of their own. A race started before they were in was
// ridden in a class-D world and paid at the licence's class. The start waits for them behind the cover, whoever
// they count for, and never for anyone else.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GameFlow } from '../gameFlow';
import type { Free } from '../free';
import { parseSave } from '../meta';

const h = vi.hoisted(() => ({
  log: [] as string[],
  /** What each start asked the rules for: a race on a road of its own (`OverScreens.rules`). */
  side: [] as boolean[],
  rules: null as null | Promise<void>,
  old: false,
  broken: false,
  /** What the line over the title asks again with, while the rules are missing (`OverScreens.short`). */
  again: null as null | (() => void),
  short: false,
}));

vi.mock('../saveStore', async (orig) => {
  const m = await orig<typeof import('../saveStore')>();
  const store = new m.SaveStore();
  store.write = () => {};
  return { ...m, store };
});
vi.mock('./race', () => ({
  ghostHook: {},
  RaceRun: class {
    world = { div: { name: 'dirt' }, chase: false, countdown: 3 };
    moments = { score: 0 };
    falls = 0;
    build() {
      h.log.push('build');
      if (h.broken) throw new Error('no road');
    }
    intro() {}
    stale() {
      return h.old;
    }
  },
}));
vi.mock('./overScreens', () => ({
  OverScreens: class {
    prefetch() {}
    lazy() {}
    lab() {}
    rules(side: boolean) {
      h.side.push(side);
      return h.rules;
    }
    short(again: () => void) {
      if (h.short) h.again = again;
      return h.short;
    }
    onTitle = () => true;
  },
}));
vi.mock('../raceEnd', () => ({}));
vi.mock('../sideRaces', () => ({}));
vi.mock('../shopping', () => ({ shopActions: () => ({}) }));
vi.mock('../view/titleCard', () => ({ drawTitle: () => h.log.push('title') }));
vi.mock('../view/garageOpen', () => ({ garageStop: () => false }));
vi.mock('../view/wiring', () => ({ menuSettings: () => ({}) }));
vi.mock('../view/input', () => ({ controlKind: () => 'touch', keysReach: () => true }));
vi.mock('../view/engineBed', () => ({
  EngineBed: class {
    get() {}
    stop() {}
    race() {}
  },
}));
vi.mock('../view/audio', () => ({
  sfx: {},
  unlockAudio: () => undefined,
  hold: () => undefined,
  music: () => undefined,
  raceTrack: () => 'race',
  shiftTrack: () => 'shift',
  titleTrack: () => 'title',
}));
vi.mock('../platform', () => ({ interstitial: () => undefined, lifecycle: () => undefined }));
vi.mock('../telemetry', () => ({
  raceStart: () => h.log.push('start'),
  raceRestart: () => undefined,
  paused: () => undefined,
}));
vi.mock('../funnel', () => ({ setScreen: () => undefined, event: () => undefined, playing: () => undefined }));
vi.stubGlobal('document', { hidden: false });

const { Director } = await import('./director');

class Classes extends Set<string> {
  contains = (c: string) => this.has(c);
  remove = (c: string) => this.delete(c);
  toggle = (c: string, on: boolean) => (on ? this.add(c) : this.delete(c));
}

function make() {
  const app = { classList: new Classes(), inert: false, dataset: {} };
  const d = new Director({
    app,
    titleEl: { classList: new Classes() },
    hud: { results: { hide: () => undefined }, menu: { show: () => undefined }, garage: null },
    controls: { grab: () => undefined },
    coach: { stop: () => undefined },
    startCoach: {},
    keys: {},
    bot: false,
  } as never);
  d.save = parseSave(JSON.stringify({ v: 7, races: 60, reborn: 3 }));
  d.stage = { raceStart: () => undefined } as never;
  return { d, app, covered: () => app.classList.has('cut') };
}

/** The rules on their way, and the word that they are in (or have been given up on). */
function coming() {
  let here = () => {};
  h.rules = new Promise<void>((r) => {
    here = r;
  });
  return () => {
    h.rules = null;
    here();
  };
}
const time = (ms: number) => vi.advanceTimersByTimeAsync(ms);

beforeEach(() => {
  h.log.length = 0;
  h.rules = null;
  h.old = false;
  h.broken = false;
  h.short = false;
  h.again = null;
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  vi.stubGlobal('requestAnimationFrame', (f: () => void) => setTimeout(f, 16));
});

describe('a start before the lab rules are in', () => {
  it('waits for them behind the cover, then builds the race again and goes', async () => {
    const { d, app, covered } = make();
    const here = coming();
    d.startRace();
    await time(1000);
    expect(h.log).toEqual([]);
    expect(d.flow.screen).toBe('title');
    expect(covered()).toBe(true);
    expect(app.inert).toBe(true); // the cover lets taps through (style.css), so the page under it is shut
    here();
    await time(0);
    expect(h.log).toEqual(['build', 'start']);
    expect(d.flow.screen).toBe('race');
    expect(covered()).toBe(false);
    expect(app.inert).toBe(false);
  });

  it('a shift waits too, and so does a race on a road of its own (X02)', async () => {
    const a = make();
    const here = coming();
    a.d.flow.pick('shift');
    a.d.startRace();
    await time(500);
    expect(a.d.flow.screen).toBe('title');
    here();
    await time(0);
    expect(a.d.flow.screen).toBe('race');

    for (const pick of [
      (d: InstanceType<typeof Director>) => d.flow.pick('daily'),
      (d: InstanceType<typeof Director>) => (d.flow.free = { div: 0, tier: 0, stake: 0 } as Free),
    ]) {
      const { d } = make();
      const come = coming();
      h.side.length = 0;
      pick(d);
      d.startRace();
      await time(500);
      expect([d.flow.screen, h.side]).toEqual(['title', [true]]);
      come();
      await time(0);
      expect(d.flow.screen).toBe('race');
    }
  });

  // §3.3.216: refused or stalled, a class-C player raced class D's road for class D's pay without a word
  it('does not start without them above class D: it stays at the title, and asks again from there', async () => {
    const { d, covered } = make();
    const here = coming();
    h.short = true;
    d.startRace();
    here();
    await time(20);
    expect([d.flow.screen, covered(), h.log]).toEqual(['title', false, []]);
    h.short = false;
    h.old = true;
    h.again?.();
    await time(20);
    expect([d.flow.screen, h.log]).toEqual(['race', ['build', 'start']]);
  });

  it('nor does the next race: the results go to the title, the race waiting behind it', async () => {
    const { d } = make();
    d.flow.go('race');
    d.flow.go('results');
    h.short = true;
    d.nextRace('race_end');
    await time(20);
    expect([d.flow.screen, d.flow.side, h.log]).toEqual(['title', false, ['build', 'title']]);
  });

  it('nor a shift, whose button asks for the shift, and Race for the cup', async () => {
    const { d } = make();
    const here = coming();
    h.short = true;
    d.flow.pick('shift');
    d.startRace();
    here();
    await time(20);
    expect([d.flow.screen, d.flow.chase]).toEqual(['title', false]);
    h.short = false;
    h.again?.();
    expect([d.flow.screen, d.flow.chase]).toEqual(['race', true]);
  });

  it('with nothing to wait for it goes inside the tap, as it always has', () => {
    const { d, covered } = make();
    d.startRace();
    expect(d.flow.screen).toBe('race');
    expect(covered()).toBe(false);
    expect(h.log).toEqual(['start']);
  });

  it('taps while it waits start one race', async () => {
    const { d } = make();
    const here = coming();
    for (let i = 0; i < 5; i++) {
      d.startRace();
      await time(50);
    }
    here();
    await time(1000);
    expect(h.log).toEqual(['build', 'start']);
  });

  it('the next race and a restart wait as well', async () => {
    const { d } = make();
    d.startRace();
    h.log.length = 0;
    const here = coming();
    d.restart();
    await time(1000);
    expect(h.log).toEqual([]);
    here();
    await time(0);
    expect(h.log).toEqual(['build', 'start']);
  });

  it('a race that ended or a page left while it waited is not started over', async () => {
    const { d, covered, app } = make();
    d.startRace();
    h.log.length = 0;
    const here = coming();
    d.restart();
    await time(300);
    d.flow.home();
    d.flow.go('title');
    here();
    await time(0);
    expect(h.log).toEqual([]);
    expect(d.flow.screen).toBe('title');
    expect(covered()).toBe(false);
    expect(app.inert).toBe(false);
  });

  it('a build that throws does not leave the cover over the game', async () => {
    const { d, covered } = make();
    d.startRace();
    h.broken = true;
    d.restart();
    expect(() => vi.runAllTimers()).toThrow('no road');
    expect(covered()).toBe(false);
  });
});

it('the flow says which races the lab counts in', () => {
  const f = new GameFlow();
  expect(f.lab).toBe(true);
  f.pick('shift');
  expect(f.lab).toBe(true);
  f.pick('daily');
  expect(f.lab).toBe(false);
});
