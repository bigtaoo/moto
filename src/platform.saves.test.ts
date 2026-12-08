import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// S01: which save a session plays on (src/saveBoot.ts) and how the platform writes it. A fake Bridge with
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
  return { p, boot: sb, writes };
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
    const { p, boot, writes } = await start(store);
    const r = await boot.loadSave();
    expect(r.off).toBe(true);
    expect(r.save.cash).toBe(0);
    p.saveData(good(1));
    p.saveData(good(2));
    await settle();
    expect(writes.map(([k]) => k)).toEqual(['save_broken']);
    expect(store.save).toBe('not json');
    expect(p.savesOff()).toBe(true);
  });

  it('a later session plays on the restored backup', async () => {
    const store: Store = { save: '{', save_bak: good(700) };
    const first = await start(store);
    const r = await first.boot.loadSave();
    first.p.saveData(JSON.stringify(r.save));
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
    const { p } = await start({}, (_k, v) =>
      fails-- > 0 ? Promise.reject(new Error('busy')) : (landed.push(v[0]), Promise.resolve()),
    );
    vi.useFakeTimers();
    p.saveData(good(5));
    await vi.advanceTimersByTimeAsync(999);
    expect(landed).toEqual([]);
    await vi.advanceTimersByTimeAsync(3001);
    expect(landed).toEqual([good(5)]);
  });

  it('sends the newest snapshot, not the one that failed', async () => {
    let fails = 1;
    const landed: string[] = [];
    const { p } = await start({}, (_k, v) =>
      fails-- > 0 ? Promise.reject(new Error('busy')) : (landed.push(v[0]), Promise.resolve()),
    );
    vi.useFakeTimers();
    p.saveData(good(1));
    await vi.advanceTimersByTimeAsync(10);
    p.saveData(good(2));
    await vi.advanceTimersByTimeAsync(1000);
    expect(landed).toEqual([good(2)]);
  });

  it('tells the game once when the retries run out, and goes again with the next save', async () => {
    let up = false;
    const landed: string[] = [];
    const { p } = await start({}, (_k, v) =>
      up ? (landed.push(v[0]), Promise.resolve()) : Promise.reject(new Error('down')),
    );
    const told = vi.fn();
    p.saves.onWriteFailed = told;
    vi.useFakeTimers();
    p.saveData(good(1));
    await vi.advanceTimersByTimeAsync(20_000);
    expect(told).toHaveBeenCalledTimes(1);
    p.saveData(good(2));
    await vi.advanceTimersByTimeAsync(20_000);
    expect(told).toHaveBeenCalledTimes(1);
    up = true;
    p.saveData(good(3));
    await vi.advanceTimersByTimeAsync(10);
    expect(landed).toEqual([good(3)]);
  });
});
