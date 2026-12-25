import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// S01: which save a session plays on (src/saveBoot.ts) and how src/saveStore.ts writes it. A fake Bridge with
// its own storage stands in for Playgama's; vitest runs in node, so `window` is stubbed per test.

type Store = Record<string, string>;

async function start(store: Store, set?: (keys: string[], values: string[]) => Promise<unknown>) {
  vi.resetModules();
  const writes: [string, string][] = [];
  const bridge = {
    initialize: () => Promise.resolve(),
    EVENT_NAME: {},
    platform: { id: 'playgama', on: () => {} },
    player: { id: 'p1' },
    analytics: { send: () => {} },
    storage: {
      get: (keys: string[]) => Promise.resolve(keys.map((k) => store[k] ?? null)),
      set:
        set ??
        ((keys: string[], values: string[]) => {
          keys.forEach((k, i) => {
            writes.push([k, values[i]]);
            store[k] = values[i];
          });
          return Promise.resolve();
        }),
    },
  };
  vi.stubGlobal('window', { bridge, addEventListener: () => {} });
  const p = await import('./platform');
  await p.initPlatform();
  const sb = await import('./saveBoot');
  const { store: s } = await import('./saveStore');
  return { p, s, boot: sb, writes };
}

const settle = () => new Promise((r) => setTimeout(r, 0));
const good = (cash: number) => JSON.stringify({ v: 1, cash, races: 3, cup: { of: 4, race: 1, pts: [] } });

describe('the save at boot', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => vi.useRealTimers());

  it('plays on a save that reads, and copies it into the backup slot', async () => {
    const store: Store = { save: good(500) };
    const { boot, writes } = await start(store);
    const r = await boot.loadSave();
    await settle();
    expect(r.off).toBe(false);
    expect(r.save.cash).toBe(500);
    expect(writes).toEqual([['save_bak', good(500)]]);
  });

  it('writes no backup when the slot already holds the same save', async () => {
    const store: Store = { save: good(500), save_bak: good(500) };
    const { boot, writes } = await start(store);
    await boot.loadSave();
    await settle();
    expect(writes).toEqual([]);
  });

  it('sets a broken save aside and restores the backup, without touching the main key', async () => {
    const store: Store = { save: '{"cash":900,"rac', save_bak: good(700) };
    const { boot, writes } = await start(store);
    const r = await boot.loadSave();
    await settle();
    expect(r.off).toBe(false);
    expect(r.save.cash).toBe(700);
    expect(writes).toEqual([['save_broken', '{"cash":900,"rac']]);
    expect(store.save).toBe('{"cash":900,"rac');
  });

  it('with a broken save and no good backup, plays fresh and writes nothing over it all session', async () => {
    const store: Store = { save: 'not json', save_bak: '[1,2' };
    const { s, boot, writes } = await start(store);
    const r = await boot.loadSave();
    expect(r.off).toBe(true);
    expect(r.save.cash).toBe(0);
    s.write(good(1));
    s.write(good(2));
    await settle();
    expect(writes.map(([k]) => k)).toEqual(['save_broken']);
    expect(store.save).toBe('not json');
    expect(s.off).toBe(true);
  });

  it('a later session plays on the restored backup', async () => {
    const store: Store = { save: '{', save_bak: good(700) };
    const first = await start(store);
    const r = await first.boot.loadSave();
    first.s.write(JSON.stringify(r.save));
    await settle();
    const second = await start(store);
    const again = await second.boot.loadSave();
    expect(again.save.cash).toBe(700);
    expect(again.off).toBe(false);
  });
});

describe('a failed save write', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => vi.useRealTimers());

  it('is tried again with backoff until it lands', async () => {
    let fails = 2;
    const landed: string[] = [];
    const { s } = await start({}, (_k, v) =>
      fails-- > 0 ? Promise.reject(new Error('busy')) : (landed.push(v[0]), Promise.resolve()),
    );
    vi.useFakeTimers();
    s.write(good(5));
    await vi.advanceTimersByTimeAsync(999);
    expect(landed).toEqual([]);
    await vi.advanceTimersByTimeAsync(3001);
    expect(landed).toEqual([good(5)]);
  });

  it('sends the newest snapshot, not the one that failed', async () => {
    let fails = 1;
    const landed: string[] = [];
    const { s } = await start({}, (_k, v) =>
      fails-- > 0 ? Promise.reject(new Error('busy')) : (landed.push(v[0]), Promise.resolve()),
    );
    vi.useFakeTimers();
    s.write(good(1));
    await vi.advanceTimersByTimeAsync(10);
    s.write(good(2));
    await vi.advanceTimersByTimeAsync(1000);
    expect(landed).toEqual([good(2)]);
  });

  it('tells the game once when the retries run out, and goes again with the next save', async () => {
    let up = false;
    const landed: string[] = [];
    const { s } = await start({}, (_k, v) =>
      up ? (landed.push(v[0]), Promise.resolve()) : Promise.reject(new Error('down')),
    );
    const told = vi.fn();
    s.onWriteFailed = told;
    vi.useFakeTimers();
    s.write(good(1));
    await vi.advanceTimersByTimeAsync(20_000);
    expect(told).toHaveBeenCalledTimes(1);
    s.write(good(2));
    await vi.advanceTimersByTimeAsync(20_000);
    expect(told).toHaveBeenCalledTimes(1);
    up = true;
    s.write(good(3));
    await vi.advanceTimersByTimeAsync(10);
    expect(landed).toEqual([good(3)]);
  });
});

describe('what is owed after a failed write (X01)', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => vi.useRealTimers());

  /** A Bridge whose storage refuses the keys in `down`. */
  async function refusing(...keys: string[]) {
    const down = new Set(keys);
    const landed: [string, string][] = [];
    const tried: string[] = [];
    const g = await start({}, ([k], [v]) => {
      tried.push(k);
      return down.has(k) ? Promise.reject(new Error('busy')) : (landed.push([k, v]), Promise.resolve());
    });
    vi.useFakeTimers();
    const told = vi.fn();
    g.s.onWriteFailed = told;
    g.s.onTrouble = vi.fn();
    const { retrySave } = await import('./saveRetry');
    return { s: g.s, down, landed, tried, told, retrySave };
  }

  it('a side slot is tried again like the save, tells the game, and never holds the save up', async () => {
    const { s, down, landed, tried, told } = await refusing('save_bak');
    s.slot('bak', 'a');
    s.write('b');
    await vi.advanceTimersByTimeAsync(10);
    expect(landed).toEqual([['save', 'b']]);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(tried.filter((k) => k === 'save_bak').length).toBe(4);
    expect([told.mock.calls, s.trouble]).toEqual([[['bak']], 'copy']);
    // it goes again with the next save
    down.clear();
    s.write('c');
    await vi.advanceTimersByTimeAsync(10);
    expect([landed.slice(1), s.trouble]).toEqual([
      [
        ['save', 'c'],
        ['save_bak', 'a'],
      ],
      null,
    ]);
    expect(s.onTrouble).toHaveBeenCalledTimes(2);
  });

  it('`retrySave` writes it at once, and says whether it went through', async () => {
    const { s, down, landed, tried, retrySave } = await refusing('save');
    s.write('a');
    await vi.advanceTimersByTimeAsync(20_000);
    expect(s.trouble).toBe('save');
    const n = tried.length;
    const no = retrySave();
    await vi.advanceTimersByTimeAsync(200);
    expect([await no, tried.length - n]).toEqual([false, 1]);
    // in the middle of the next save's own retries: the wait is cut short
    s.write('b');
    await vi.advanceTimersByTimeAsync(1500);
    down.clear();
    const yes = retrySave();
    await vi.advanceTimersByTimeAsync(200);
    expect([await yes, landed, s.trouble]).toEqual([true, [['save', 'b']], null]);
  });

  it('a save on hold is never written again, by hand or by a retry already waiting', async () => {
    const { s, down, landed, retrySave } = await refusing('save');
    s.write('a');
    await vi.advanceTimersByTimeAsync(20_000);
    s.write('b'); // refused, and waiting for its second try
    await vi.advanceTimersByTimeAsync(10);
    s.hold();
    down.clear();
    const r = retrySave();
    await vi.advanceTimersByTimeAsync(20_000);
    expect([await r, landed]).toEqual([false, []]);
  });
});

// T01 (§3.3.116): two copies of one save -- the mock's storage and our own, or a guest's and an account's
// after a sign-in -- and which goes on. More races ever (`played`) wins; on a tie, the later write (`at`).
// §3.3.216: without a Bridge the save is our own localStorage's, and a full or closed one was swallowed in silence
describe('a failed local write', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('tells the game once, the way the Bridge’s does, and goes on trying', async () => {
    vi.resetModules();
    let full = true;
    const kept: string[] = [];
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: (_k: string, v: string) => {
        if (full) throw new Error('QuotaExceededError');
        kept.push(v);
      },
    });
    const { SaveStore } = await import('./saveStore');
    const s = new SaveStore();
    const told = vi.fn();
    s.onWriteFailed = told;
    // X01: a side slot goes the same way (it used to fail without a word), once each
    s.slot('bak', 'a');
    expect([told.mock.calls, s.trouble]).toEqual([[['bak']], 'copy']);
    s.write('b');
    s.write('c');
    expect([told.mock.calls, s.trouble]).toEqual([[['bak'], ['save']], 'save']);
    full = false;
    s.write('d');
    expect([kept, told.mock.calls.length, s.trouble]).toEqual([['d', 'a'], 2, null]);
  });
});

describe('two copies of the save (T01)', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  const at = (played: number, t: number, cash = played) => JSON.stringify({ v: 5, cash, played, races: played, at: t });

  it('ahead: more races first, then the later write; an older save counts its races', async () => {
    const { ahead } = await import('./saveStore');
    expect(ahead(at(5, 1), at(4, 9))).toBe(true);
    expect(ahead(at(4, 9), at(4, 1))).toBe(true);
    expect(ahead(at(4, 1), at(4, 1))).toBe(false);
    expect(ahead(JSON.stringify({ v: 4, races: 7 }), at(6, 99))).toBe(true);
    expect(ahead(at(0, 0), null)).toBe(true);
    expect(ahead(null, at(0, 0))).toBe(false);
    expect(ahead('{broken', at(0, 0))).toBe(false);
  });

  it('on the mock platform, plays the copy further on: its own storage or ours', async () => {
    for (const [mine, theirs, want] of [
      [at(9, 1), at(3, 5), 9],
      [at(3, 5), at(9, 1), 9],
      [null, at(2, 1), 2],
    ] as const) {
      vi.resetModules();
      const local: Record<string, string> = mine ? { 'dummy-brawl-v1': mine } : {};
      vi.stubGlobal('localStorage', {
        getItem: (k: string) => local[k] ?? null,
        setItem: (k: string, v: string) => void (local[k] = v),
      });
      const bridge = {
        initialize: () => Promise.resolve(),
        EVENT_NAME: {},
        platform: { id: 'mock', on: () => {} },
        storage: { get: () => Promise.resolve([theirs, null]), set: () => Promise.resolve() },
      };
      vi.stubGlobal('window', { bridge, addEventListener: () => {} });
      const p = await import('./platform');
      await p.initPlatform();
      const { store: s } = await import('./saveStore');
      const r = await s.load();
      expect(JSON.parse(r.data!).cash).toBe(want);
    }
  });

  it('after a sign-in, an account copy further on takes over: saves held, the page starts again', async () => {
    const data: Store = {};
    const { s } = await start(data);
    s.write(at(4, 100));
    await settle();
    data.save = at(20, 50); // what the platform's storage reads for the account now
    const { settleAccount } = await import('./accountSave');
    const reload = vi.fn();
    expect(await settleAccount(reload)).toBe('account');
    expect(reload).toHaveBeenCalledTimes(1);
    expect(s.off).toBe(true);
    s.write(at(5, 200));
    await settle();
    expect(data.save).toBe(at(20, 50));
  });

  it('after a sign-in, an account copy behind this one is written over with it', async () => {
    const data: Store = {};
    const { s } = await start(data);
    s.write(at(12, 100));
    await settle();
    data.save = at(3, 900);
    const { settleAccount } = await import('./accountSave');
    const reload = vi.fn();
    expect(await settleAccount(reload)).toBe('this');
    await settle();
    expect(reload).not.toHaveBeenCalled();
    expect(data.save).toBe(at(12, 100));
    expect(s.off).toBe(false);
  });

  it('signIn: authorized, it settles the two copies; refused, it changes nothing', async () => {
    const data: Store = {};
    const { s } = await start(data);
    s.write(at(12, 100));
    await settle();
    const w = window as unknown as {
      bridge: { player: Record<string, unknown> };
    };
    w.bridge.player.authorize = () => Promise.reject(new Error('closed'));
    w.bridge.player.isAuthorized = false;
    const { signIn } = await import('./accountSave');
    data.save = at(1, 1);
    expect(await signIn()).toBe(false);
    await settle();
    expect(data.save).toBe(at(1, 1));
    w.bridge.player.authorize = () => Promise.resolve();
    w.bridge.player.isAuthorized = true;
    expect(await signIn()).toBe(true);
    await settle();
    expect(data.save).toBe(at(12, 100));
  });
});
