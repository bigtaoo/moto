// T03 (§3.3.119): the director (src/app/director.ts) moves the game between the title card, a race and its
// results, and had no test. Its race, its over-screens and everything drawn are stand-ins here; what is real
// is the flow it drives (src/gameFlow.ts), the save and the rules it reads (the first cup, the highlight bar).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseSave, type Save } from '../meta';
import { FIRST_CUP } from '../cup';

const h = vi.hoisted(() => ({
  saved: 0,
  log: [] as string[],
  music: [] as unknown[],
  race: null as null | {
    parts: { over: () => void };
    world: { div: { name: string }; chase: boolean; countdown: number };
    builds: number;
    old: boolean;
    moments: { score: number };
    falls: number;
  },
  result: null as null | {
    place: number;
    league: { race: number };
    earned: number;
    doubled: boolean;
    ach: unknown[];
  },
  shown: null as null | Record<string, () => void>,
  menu: null as unknown,
  rewarded: true,
  stop: false,
}));

vi.mock('../saveStore', async (orig) => {
  const m = await orig<typeof import('../saveStore')>();
  const store = new m.SaveStore();
  store.write = () => {
    h.saved++;
  };
  return { ...m, store };
});
vi.mock('./race', () => ({
  ghostHook: {},
  RaceRun: class {
    builds = 0;
    old = false;
    world = { div: { name: 'dirt' }, chase: false, countdown: 3 };
    moments = { score: 0 };
    falls = 0;
    recorder = { finish: () => 'tape' };
    constructor(readonly parts: { over: () => void }) {
      h.race = this as never;
    }
    build() {
      this.builds++;
      this.old = false;
      h.log.push('build');
    }
    intro() {
      h.log.push('intro');
    }
    stale() {
      return this.old;
    }
  },
}));
vi.mock('./overScreens', () => ({
  OverScreens: class {
    prefetch() {
      h.log.push('prefetch');
    }
    garage(_shop: unknown, done: () => void, from: string) {
      h.log.push(`garage:${from}`);
      done();
    }
    celebrate(_w: unknown, place: number, show: () => void) {
      h.log.push(`celebrate:${place}`);
      show();
    }
    replay(tape: string, after: () => void) {
      h.log.push(`replay:${tape}`);
      after();
    }
    lazy() {}
    lab() {}
    rules() {
      return null;
    }
    short() {
      return false;
    }
    onTitle = () => true;
    openLaunch() {}
    frame() {
      return false;
    }
  },
}));
vi.mock('../raceEnd', () => ({
  settleWorld: () => h.result,
  raceOver: async (_s: unknown, kind: string, e: { paid: number; place: number }) => {
    h.saved++; // the one write (src/raceStore.test.ts)
    h.log.push(`lab ${kind} ${e.paid} ${e.place}`);
  },
}));
vi.mock('../sideRaces', () => ({
  finishFree: () => h.log.push('finishFree'),
  finishDaily: () => h.log.push('finishDaily'),
  finishShift: () => h.log.push('finishShift'),
}));
vi.mock('../shopping', () => ({ shopActions: () => ({}) }));
vi.mock('../view/titleCard', () => ({ drawTitle: () => h.log.push('title') }));
vi.mock('../view/garageOpen', () => ({ garageStop: () => h.stop }));
vi.mock('../view/wiring', () => ({ menuSettings: () => ({}) }));
vi.mock('../view/input', () => ({ controlKind: () => 'touch', keysReach: () => true }));
vi.mock('../view/motion', () => ({ MOTION: { calm: false } }));
vi.mock('../view/engineBed', () => ({
  EngineBed: class {
    stop() {}
    race() {}
  },
}));
vi.mock('../view/audio', () => ({
  sfx: { coin: () => h.log.push('coin') },
  unlockAudio: () => undefined,
  hold: () => undefined,
  music: (t: unknown) => h.music.push(t),
  raceTrack: () => 'race',
  shiftTrack: () => 'shift',
  titleTrack: () => 'title',
}));
vi.mock('../platform', () => ({
  interstitial: (p: string) => h.log.push(`ad:${p}`),
  lifecycle: (e: string) => h.log.push(e),
  showRewarded: () => Promise.resolve(h.rewarded),
}));
vi.mock('../telemetry', () => ({
  raceStart: () => undefined,
  raceRestart: () => undefined,
  paused: () => undefined,
  frame: () => undefined,
}));
vi.mock('../funnel', () => ({ setScreen: () => undefined, event: () => undefined, playing: () => undefined }));

vi.stubGlobal('document', { hidden: false });

const { Director } = await import('./director');

class Classes {
  readonly set = new Set<string>();
  add = (c: string) => this.set.add(c);
  remove = (c: string) => this.set.delete(c);
  toggle = (c: string, on: boolean) => (on ? this.set.add(c) : this.set.delete(c));
  contains = (c: string) => this.set.has(c);
}

/** §3.3.166: a tap that builds a race runs the build after the next painted frame. */
function painted(app: { classList: Classes }) {
  expect(app.classList.set.has('cut')).toBe(true);
  vi.runAllTimers();
  expect(app.classList.set.has('cut')).toBe(false);
}

function make(save: Save = parseSave(null)) {
  const app = { classList: new Classes() };
  const titleEl = { classList: new Classes() };
  const results = {
    show: (_r: unknown, _s: unknown, acts: Record<string, () => void>) => {
      h.shown = acts;
      h.log.push('results');
    },
    hide: () => undefined,
  };
  const hud = { results, menu: { show: (_on: boolean, s: unknown) => (h.menu = s) }, garage: null };
  const parts = {
    app,
    titleEl,
    hud,
    controls: { grab: () => undefined },
    coach: { stop: () => h.log.push('coach stop') },
    startCoach: {},
    keys: {},
    bot: false,
  };
  const d = new Director(parts as never);
  d.save = save;
  d.stage = { raceStart: () => undefined } as never;
  return { d, app, titleEl, save };
}

/** A race underway: on the title card, then into the race. */
function racing(save?: Save) {
  const m = make(save);
  m.d.startRace();
  h.log.length = 0;
  return m;
}

beforeEach(() => {
  h.saved = 0;
  h.log.length = 0;
  h.music.length = 0;
  h.shown = null;
  h.rewarded = true;
  h.stop = false;
  h.result = { place: 1, league: { race: 1 }, earned: 50, doubled: false, ach: [] };
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  vi.stubGlobal('requestAnimationFrame', (f: () => void) => setTimeout(f, 16));
});

describe('director', () => {
  it('starts the race behind the title card and marks the page as racing', () => {
    const { d, app, titleEl } = make();
    d.startRace();
    expect(d.flow.screen).toBe('race');
    expect(app.classList.set.has('racing')).toBe(true);
    expect(titleEl.classList.set.has('hidden')).toBe(true);
    expect(h.log).toEqual(['intro', 'prefetch', 'level_started']);
    expect(h.music).toEqual(['race']);
    d.startRace(); // already racing: nothing
    expect(h.log.filter((x) => x === 'intro')).toHaveLength(1);
  });

  it('builds the waiting race again under the cover when the lab has moved since, once', () => {
    const { d, app } = make();
    if (h.race) h.race.old = true;
    d.startRace();
    d.startRace(); // the second tap of a double one
    expect(d.flow.screen).toBe('title');
    painted(app);
    expect(d.flow.screen).toBe('race');
    expect(h.log).toEqual(['build', 'intro', 'prefetch', 'level_started']);
  });

  it('settles a cup race once, shows the results, and "again" builds the next race', () => {
    const { d, app } = racing();
    h.race?.parts.over();
    h.race?.parts.over(); // the world says so every frame after; it is settled once
    expect(d.flow.screen).toBe('results');
    expect(app.classList.set.has('racing')).toBe(false);
    expect(h.log).toEqual(['coach stop', 'level_completed', 'celebrate:1', 'results']);
    h.log.length = 0;
    h.shown?.again();
    h.shown?.again(); // a second tap behind the cover does nothing
    expect(h.log).toEqual([]);
    painted(app);
    expect(d.flow.screen).toBe('race');
    expect(h.log).toEqual(['build', 'prefetch', 'level_started']); // no ad inside the first cup
  });

  it('a lost race is level_failed; a good one runs its replay first', () => {
    h.result = { place: 9, league: { race: 1 }, earned: 0, doubled: false, ach: [] };
    racing();
    if (h.race) h.race.moments.score = 1e9;
    h.race?.parts.over();
    expect(h.log).toEqual(['coach stop', 'level_failed', 'replay:tape', 'celebrate:9', 'results']);
  });

  it('shows the interstitial only after the first cup, and never once ads are bought off', () => {
    const save = parseSave(null);
    save.races = FIRST_CUP + 1;
    const { app } = racing(save);
    h.race?.parts.over();
    h.shown?.again();
    painted(app);
    expect(h.log).toContain('ad:race_end');
    save.mon.noAds = true;
    h.log.length = 0;
    h.shown?.shift();
    painted(app);
    expect(h.log).not.toContain('ad:race_end');
  });

  it('"again" goes by the garage when a stop is due', () => {
    h.stop = true;
    const { app } = racing();
    h.race?.parts.over();
    h.log.length = 0;
    h.shown?.again();
    painted(app);
    expect(h.log).toEqual(['garage:stop', 'build', 'prefetch', 'level_started']);
  });

  it('doubles the pay for an ad once, into the save', async () => {
    const { save } = racing();
    save.cash = 100;
    h.race?.parts.over();
    h.shown?.double();
    await Promise.resolve();
    await Promise.resolve();
    expect(save.cash).toBe(150);
    expect(h.result?.doubled).toBe(true);
    expect(h.saved).toBe(1);
    h.shown?.double(); // already doubled: nothing more
    await Promise.resolve();
    await Promise.resolve();
    expect(save.cash).toBe(150);
  });

  it('a free race begun again takes its stake again, and is not begun without the cash (§3.3.215)', () => {
    const { d, app, save } = make();
    save.cash = 1200;
    d.flow.stake(save, { div: 0, tier: 0, stake: 500 });
    d.startRace();
    expect(save.cash).toBe(700);
    d.setPaused(true);
    d.restart();
    d.restart(); // a double tap is one restart
    painted(app);
    expect([save.cash, d.flow.screen, d.flow.paused]).toEqual([200, 'race', false]);
    d.setPaused(true);
    h.log.length = 0;
    d.restart();
    vi.runAllTimers();
    expect([save.cash, d.flow.paused]).toEqual([200, true]);
    expect(h.log).toEqual([]);
    // the menu says what it takes, and that there is not enough
    expect(h.menu).toMatchObject({ again: { stake: 500, ok: false } });
  });

  it('a stake there is no longer the cash for once the cover is down is not taken, and the race is not begun (X04)', () => {
    const { d, app, save } = make();
    save.cash = 1200;
    d.flow.stake(save, { div: 0, tier: 0, stake: 500 });
    d.startRace();
    d.setPaused(true);
    h.log.length = 0;
    d.restart();
    save.cash = 300; // spent, or another device's save came in, while the cover fell
    painted(app);
    expect([save.cash, d.flow.screen, d.flow.paused]).toEqual([300, 'race', true]);
    expect(h.log).not.toContain('build');
  });

  it('a free race with nothing on it, and the cup, begin again for nothing', () => {
    for (const free of [true, false]) {
      const { d, app, save } = make();
      save.cash = 0;
      if (free) d.flow.stake(save, { div: 0, tier: 0, stake: 0 });
      d.startRace();
      d.setPaused(true);
      expect(h.menu).toMatchObject({ again: undefined });
      h.log.length = 0;
      d.restart();
      painted(app);
      expect(h.log).toContain('build');
      expect(save.cash).toBe(0);
    }
  });

  it('hands side races to their own settling', () => {
    const { d } = make();
    d.flow.pick('daily');
    d.startRace();
    h.race?.parts.over();
    expect(h.log).toContain('finishDaily');
    expect(d.flow.screen).toBe('race'); // the side race's own code moves on to the results
  });

  it('goes home from a race and puts the title card back', () => {
    const { d, titleEl, app } = racing();
    d.home();
    painted(app);
    expect(d.flow.screen).toBe('title');
    expect(titleEl.classList.set.has('hidden')).toBe(false);
    expect(h.log).toEqual(['build', 'title']);
    expect(h.music[h.music.length - 1]).toBe('title');
    h.log.length = 0;
    d.home(); // already home
    expect(h.log).toEqual([]);
  });

  it('T17: hands the multiplayer chunk the live save, the racing gate and a pay that lands in the save', () => {
    const { d, save, app } = make();
    const host = d.mpHost();
    expect(host.save()).toBe(save);
    expect(host.app).toBe(app);
    expect(host.racing()).toBe(false);
    d.startRace();
    expect(host.racing()).toBe(true);
    save.cash = 100;
    host.pay(420, 2);
    expect(save.cash).toBe(520);
    expect(h.saved).toBe(1);
    expect(h.log).toContain('lab online 420 2'); // G01: and the crash lab hears of it
  });
});
