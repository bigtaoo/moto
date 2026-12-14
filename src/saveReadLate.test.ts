import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// §3.3.131: a save read that fails at boot no longer holds the title card for 17-18 s. The boot waits for one
// read (and one more only after a quick error), starts on a fresh career with saves off, and reads again
// behind the game: nothing there, and this session's career becomes the save; a save there, and nothing goes
// over it. A fake Bridge whose storage reads are scripted stands in for Playgama's.

type Get = (keys: string[]) => Promise<unknown[]>;

async function start(get: Get) {
  vi.resetModules();
  const data: Record<string, string> = {};
  const sent: [string, Record<string, unknown>][] = [];
  const bridge = {
    initialize: () => Promise.resolve(),
    EVENT_NAME: {},
    platform: { id: 'playgama', on: () => {} },
    player: { id: 'p1' },
    analytics: { send: (n: string, d: Record<string, unknown>) => void sent.push([n, d]) },
    storage: {
      get,
      set: (keys: string[], values: string[]) => {
        keys.forEach((k, i) => (data[k] = values[i]));
        return Promise.resolve();
      },
    },
  };
  vi.stubGlobal('window', { bridge, addEventListener: () => {} });
  const p = await import('./platform');
  await p.initPlatform();
  p.flushEarly(); // the boot does this once the save is read; here the reports go straight out
  const boot = await import('./saveBoot');
  const { store } = await import('./saveStore');
  const late = () => sent.filter(([, d]) => d.kind === 'save_read_late').map(([, d]) => d);
  return { boot, store, data, late };
}

const never = () => new Promise<unknown[]>(() => {});
const empty = () => Promise.resolve([null, null]);
const save = (cash: number) => JSON.stringify({ v: 1, cash, races: 3, played: 3, cup: { of: 4, race: 1, pts: [] } });

describe('a save read that fails at boot (§3.3.131)', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
  });
  afterEach(() => vi.useRealTimers());

  it('a read that never answers holds the boot for its 5 s, not 17', async () => {
    const { boot } = await start(never);
    let done = false;
    const r = boot.loadSave().then((x) => ((done = true), x));
    await vi.advanceTimersByTimeAsync(4999);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(2);
    expect(done).toBe(true);
    expect((await r).off).toBe(true);
  });

  it('a quick error is read once more at boot, and the second read plays on', async () => {
    let n = 0;
    const { boot, store } = await start(() =>
      n++ === 0 ? Promise.reject(new Error('busy')) : Promise.resolve([save(400), null]),
    );
    const r = boot.loadSave();
    await vi.advanceTimersByTimeAsync(500);
    const got = await r;
    expect(n).toBe(2);
    expect(got.off).toBe(false);
    expect(got.save.cash).toBe(400);
    expect(store.off).toBe(false);
  });

  it('read again behind the game and empty: saves go on, and the newest snapshot is written', async () => {
    let n = 0;
    const { boot, store, data, late } = await start(() => (n++ === 0 ? never() : empty()));
    const r = boot.loadSave();
    await vi.advanceTimersByTimeAsync(5001);
    expect((await r).off).toBe(true);
    store.write(save(10));
    store.write(save(20));
    expect(data.save).toBeUndefined();
    await vi.advanceTimersByTimeAsync(2001);
    expect(store.off).toBe(false);
    expect(data.save).toBe(save(20));
    expect(late()).toEqual([expect.objectContaining({ had: false, tries: 1 })]);
    store.write(save(30));
    await vi.advanceTimersByTimeAsync(10);
    expect(data.save).toBe(save(30));
  });

  it('read again behind the game and a save is there: saves stay off and nothing goes over it', async () => {
    let n = 0;
    const { boot, store, data, late } = await start(() => (n++ < 2 ? never() : Promise.resolve([save(900), null])));
    const r = boot.loadSave();
    await vi.advanceTimersByTimeAsync(5001);
    expect((await r).off).toBe(true);
    store.write(save(1));
    // the first read behind the game times out too (2 s wait + 15 s); the second (6 s later) answers
    await vi.advanceTimersByTimeAsync(2000 + 15_000 + 6000 + 10);
    expect(late()).toEqual([expect.objectContaining({ had: true, tries: 2 })]);
    expect(store.off).toBe(true);
    store.write(save(2));
    await vi.advanceTimersByTimeAsync(10);
    expect(data.save).toBeUndefined();
  });

  it('no read answers: saves stay off, nothing is reported, nothing is written', async () => {
    const { boot, store, data, late } = await start(never);
    void boot.loadSave();
    await vi.advanceTimersByTimeAsync(5001);
    store.write(save(1));
    await vi.advanceTimersByTimeAsync(2000 + 6000 + 18_000 + 3 * 15_000 + 100);
    expect(store.off).toBe(true);
    expect(late()).toEqual([]);
    expect(data.save).toBeUndefined();
  });

  it('held meanwhile (an account copy further on), an empty late read turns nothing back on', async () => {
    let n = 0;
    const { boot, store, data } = await start(() => (n++ === 0 ? never() : empty()));
    void boot.loadSave();
    await vi.advanceTimersByTimeAsync(5001);
    store.write(save(1));
    store.hold();
    await vi.advanceTimersByTimeAsync(2001);
    expect(store.off).toBe(true);
    expect(data.save).toBeUndefined();
  });
});
