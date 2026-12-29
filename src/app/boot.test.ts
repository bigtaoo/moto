// T03 (§3.3.119): the boot (src/app/boot.ts) had no test. Everything it reaches out to is a stand-in
// here; what is checked is its order and its two ends -- no WebGL puts up the blocker and stops, a good
// boot builds the race behind the card, lets the card's button work and starts a new player's first race.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { parseSave } from '../meta';

const h = vi.hoisted(() => ({
  noGl: false,
  saved: 0,
  off: false,
  races: 0,
  log: [] as string[],
  payload: undefined as string | undefined,
  fetched: [] as string[],
  /** What `load` gives for the code that shares the save between two tabs. */
  pen: (_get: () => Promise<unknown>): Promise<unknown> => Promise.resolve(null),
  took: [] as boolean[],
  /** §3.3.268: why the Bridge is not there, and what was reported of the boot. */
  initFail: null as { why: string; ms: number } | null,
  told: [] as string[],
}));

vi.mock('../saveStore', async (orig) => {
  const m = await orig<typeof import('../saveStore')>();
  const store = new m.SaveStore();
  store.write = () => {
    h.saved++;
  };
  return { ...m, store };
});
vi.mock('../view/stage', () => ({
  Stage: class {
    tier = 2;
    qualityMode = 'auto';
    constructor() {
      if (h.noGl) throw new Error('no WebGL');
    }
    setQualityMode() {}
  },
}));
vi.mock('../view/audio', () => ({
  setMuted: () => undefined,
  setChannel: () => undefined,
  setVolume: () => undefined,
}));
vi.mock('../view/audioFiles', () => ({ preloadAudio: () => h.log.push('audio') }));
vi.mock('../view/access', () => ({ ACCESS: { cb: false } }));
vi.mock('../view/blocker', () => ({
  blocker: (_app: unknown, why: string) => {
    h.log.push(`blocker:${why}`);
    return { remove: () => undefined };
  },
}));
vi.mock('../view/motion', () => ({ setCalm: () => undefined }));
vi.mock('../view/sceneryLoad', () => ({ loadScenery: () => Promise.resolve(), loadRoads: () => Promise.resolve() }));
vi.mock('../view/screenFxLoad', () => ({ loadScreenFx: () => Promise.resolve() }));
vi.mock('../view/rivalsLoad', () => ({ loadRivals: () => Promise.resolve() }));
vi.mock('../saveBoot', async () => {
  const { parseSave } = await import('../meta');
  return {
    loadSave: () => {
      const save = parseSave(null);
      save.races = h.races;
      return Promise.resolve({ save, off: h.off });
    },
  };
});
vi.mock('../shopping', () => ({ counted: () => [] }));
vi.mock('../haptics', () => ({ setHaptics: () => undefined }));
vi.mock('../i18n', () => ({ loadLang: () => Promise.resolve(), t: (k: string) => k, getLang: () => 'en' }));
vi.mock('../lazy', () => ({
  // what waits until the game is up is really run (src/app/afterReady.ts); the rest is only noted
  load: (what: string, get: () => Promise<unknown>) => {
    h.fetched.push(what);
    if (what === 'onePage') return h.pen(get);
    return what === 'after' || what === 'bot' ? get() : Promise.resolve(null);
  },
}));
vi.mock('./onePage', () => ({
  takePen: (_d: unknown, late = false) => {
    h.took.push(late);
    return Promise.resolve();
  },
}));
vi.mock('../remoteLoad', () => ({
  fetchRemote: () => {
    h.log.push('remote');
    return Promise.resolve(false);
  },
}));
vi.mock('../platform', () => ({
  live: () => ({ platform: { payload: h.payload } }),
  initPlatform: () => Promise.resolve(),
  get initFail() {
    return h.initFail;
  },
  language: () => 'en',
  audioEnabled: () => true,
  payOn: () => false,
  gameReady: () => h.log.push('gameReady'),
  loadProgress: (p: number) => h.log.push(`load:${p}`),
}));
vi.mock('../funnel', () => ({
  event: () => undefined,
  startTutorial: () => h.log.push('tutorial'),
}));
vi.mock('../telemetry', () => ({ begin: () => undefined, qualityChanged: () => undefined }));
vi.mock('../errorReport', () => ({
  bootMark: (m: string) => h.log.push(`mark:${m}`),
  noWebgl: () => h.log.push('noWebgl'),
  bootDone: () => h.log.push('bootDone'),
  bootStep: (s: string) => h.told.push(s),
  bridgeFailed: (why: string, ms: number) => h.told.push(`bridge_init:${why}:${ms}`),
}));

vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
  cb(0);
  return 1;
});

const { boot } = await import('./boot');

function parts() {
  const hidden = new Set<string>();
  let enabled = false;
  const button = { removeAttribute: () => (enabled = true) };
  const titleEl = {
    classList: { add: (c: string) => hidden.add(c) },
    querySelector: (sel: string) => (sel === 'button' ? button : null),
  };
  const d = {
    parts: { app: {}, titleEl, hud: { flash: (k: string) => h.log.push(`flash:${k}`), setSound: () => undefined } },
    flow: { announce: () => h.log.push('announce'), glLost: false },
    race: {
      build: () => h.log.push('build'),
      view: { prewarm: () => Promise.resolve() },
    },
    showTitle: () => h.log.push('title'),
    startRace: () => h.log.push('startRace'),
    setPaused: () => undefined,
    stage: null as unknown,
    save: null as unknown,
    bootAch: null as unknown,
  };
  const canvas = { addEventListener: () => undefined };
  const frame = vi.fn();
  const b = { canvas, params: new URLSearchParams(), localize: () => h.log.push('localize'), frame, bot: false };
  return { d, b, hidden, enabled: () => enabled, frame };
}

beforeEach(() => {
  h.noGl = false;
  h.saved = 0;
  h.off = false;
  h.races = 0;
  h.log.length = 0;
  h.payload = undefined;
  h.fetched.length = 0;
  h.pen = (get) => get();
  h.took.length = 0;
  h.initFail = null;
  h.told.length = 0;
});

describe('boot', () => {
  it('without WebGL puts up the blocker, hides the title card and stops there', async () => {
    h.noGl = true;
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { d, b, hidden, frame } = parts();
    await boot(d as never, b as never);
    err.mockRestore();
    expect(h.log).toEqual(['mark:bridge', 'load:10', 'localize', 'load:20', 'blocker:noGl', 'noWebgl']);
    expect(hidden.has('hidden')).toBe(true);
    expect(d.save).toBeNull();
    expect(frame).not.toHaveBeenCalled();
  });

  it('only ?bot fetches the rider that plays by itself, and has it before the first race is built (§3.3.262)', async () => {
    const { botHook } = await import('./race');
    const { d, b } = parts();
    await boot(d as never, b as never);
    expect([h.fetched.includes('bot'), botHook.ride]).toEqual([false, undefined]);
    let had: unknown;
    d.race.build = () => ((had = botHook.ride), 0);
    await boot(d as never, { ...b, bot: true } as never);
    expect(h.fetched).toContain('bot');
    expect(had).toBeTypeOf('function');
  });

  it("builds the first race behind the card, frees its button and starts a new player's first race", async () => {
    const { d, b, enabled, frame } = parts();
    await boot(d as never, b as never);
    expect(h.log).toEqual([
      'mark:bridge',
      // §3.3.145: the platform's loading bar at each step, rising, every one before game_ready (which takes it
      // to 100 itself, src/platform.progress.test.ts)
      'load:10',
      'localize',
      'load:20',
      'load:35',
      'mark:save',
      'load:50',
      'load:65',
      'build',
      'load:75',
      'load:90',
      'announce',
      'title',
      // §3.3.131: game_ready before the race start's prefetch and the effects' download
      'gameReady',
      'audio',
      'startRace',
      'tutorial',
      'bootDone',
    ]);
    expect(enabled()).toBe(true);
    expect(frame).toHaveBeenCalled();
    expect(h.saved).toBe(1);
    expect(d.bootAch).toEqual([]);
    // §3.3.268: the steps inside the stages, for telling which one was slow
    expect(h.told).toEqual(['lang', 'gl', 'pen', 'sky', 'built', 'warm']);
  });

  it('a Bridge that never came up is reported, and the game starts all the same (§3.3.268)', async () => {
    h.initFail = { why: 'late', ms: 8001 };
    const { d, b } = parts();
    await boot(d as never, b as never);
    expect(h.told[0]).toBe('bridge_init:late:8001');
    expect(h.log).toContain('bootDone');
  });

  it('leaves a returning player on the title card, and writes nothing on a save it could not read', async () => {
    h.races = 4;
    h.off = true;
    const { d, b } = parts();
    await boot(d as never, b as never);
    expect(h.log).not.toContain('startRace');
    expect(h.log).not.toContain('tutorial');
    expect(h.log).toContain('flash:savesOff');
    expect(h.saved).toBe(0);
    expect((d.save as ReturnType<typeof parseSave>).races).toBe(4);
  });

  it("fetches the challenge card only when the game came in by a friend's link (§3.3.177)", async () => {
    const first = parts();
    await boot(first.d as never, first.b as never);
    await vi.waitFor(() => expect(h.log).toContain('remote'));
    expect(h.fetched).not.toContain('dare');
    h.payload = 'DG22-01-JG';
    const second = parts();
    await boot(second.d as never, second.b as never);
    await vi.waitFor(() => expect(h.fetched).toContain('dare'));
    expect(h.fetched.filter((w) => w === 'dare')).toHaveLength(1);
  });

  it('asks for the remote switches once, only after the game is ready, and waits for nothing (P13)', async () => {
    const { d, b } = parts();
    await boot(d as never, b as never);
    await vi.waitFor(() => expect(h.log).toContain('remote'));
    expect(h.log.filter((x) => x === 'remote')).toHaveLength(1);
    expect(h.log.indexOf('gameReady')).toBeGreaterThan(-1);
    expect(h.log.indexOf('remote')).toBeGreaterThan(h.log.indexOf('gameReady'));
  });

  it('takes the pen for the save once, before the save is read (§3.3.261)', async () => {
    const { d, b } = parts();
    await boot(d as never, b as never);
    await vi.waitFor(() => expect(h.log).toContain('remote'));
    expect(h.took).toEqual([false]);
  });

  it('starts without the code for that, and takes the pen when it lands, given up on or not (§3.3.261)', async () => {
    let land = (_m: unknown): void => {};
    h.pen = () => new Promise((ok) => (land = ok));
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      const { d, b } = parts();
      const up = boot(d as never, b as never);
      await vi.advanceTimersByTimeAsync(10_000);
      await up;
    } finally {
      vi.useRealTimers();
    }
    expect(h.log).toContain('bootDone');
    expect(h.took).toEqual([]);
    land(null); // what `load` says when it has waited long enough
    await vi.waitFor(() => expect(h.took).toEqual([true]));
  });
});
