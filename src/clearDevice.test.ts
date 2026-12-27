// P10: what the data page deletes (src/clearDevice.ts): the request to the collector, and everything this device
// or the platform's storage holds of the player. The save store is the real one, over a fake Bridge or a fake
// localStorage; what is left in them is the check.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { REPORT_KEY } from './net/mp';

type Store = Record<string, string>;

/** localStorage as the browser's: its keys are its own properties. */
function localBox(): Storage & Store {
  const api = {
    getItem: (k: string) => box[k] ?? null,
    setItem: (k: string, v: string) => void (box[k] = String(v)),
    removeItem: (k: string) => void delete box[k],
  };
  const box = Object.create(api) as Storage & Store;
  return box;
}

async function start(id: string | null, cloud: Store = {}, over: object = {}) {
  vi.resetModules();
  const own = localBox();
  vi.stubGlobal('localStorage', own);
  const bridge = id && {
    initialize: () => Promise.resolve(),
    EVENT_NAME: {},
    platform: { id, on: () => {} },
    player: { id: 'p1' },
    analytics: { send: () => {} },
    storage: {
      get: async (keys: string[]) => keys.map((k) => cloud[k] ?? null),
      set: async (keys: string[], v: string[]) => keys.forEach((k, i) => (cloud[k] = v[i])),
      delete: async (keys: string[]) => keys.forEach((k) => delete cloud[k]),
      ...over,
    },
  };
  vi.stubGlobal('window', { bridge, addEventListener: () => {} });
  await (await import('./platform')).initPlatform();
  const meta = await import('./meta');
  const { store } = await import('./saveStore');
  const { ghostStore } = await import('./ghostStore');
  const save = meta.parseSave(null);
  Object.assign(save, { cash: 777, played: 12, lang: 'de', cb: true });
  save.mon = { noAds: true, starter: true };
  meta.storeSave(save);
  store.slot('bak', JSON.stringify(save));
  store.slot('broken', '{oops');
  await vi.waitFor(() => expect(store.main.busy || store.side.broken.busy).toBe(false));
  await ghostStore().put('d', { some: 'ghost' } as never);
  await ghostStore().put('f0_0', { some: 'ghost' } as never);
  own.setItem(REPORT_KEY, '{}');
  own.setItem('of-another-game', 'x');
  return { own, cloud, save, store, meta, clear: await import('./clearDevice') };
}

beforeEach(() => vi.spyOn(console, 'warn').mockImplementation(() => {}));
afterEach(() => vi.unstubAllGlobals());

describe('clearing the device', () => {
  const empty = (json: string, was: { uid: string }) => {
    const s = JSON.parse(json);
    expect(s).toMatchObject({
      cash: 0,
      played: 0,
      lang: null,
      cb: false,
      sessions: 0,
      mon: { noAds: true, starter: true },
    });
    expect(s.uid).not.toBe(was.uid);
    expect(s.garage.owned).toContain(2); // the starter pack's ride
    expect(json).not.toContain(was.uid);
  };

  // 3.3.261
  it('does not say it is done when another tab took the save over in the middle of it', async () => {
    const taken = vi.fn();
    const g = await start('playgama', {}, { delete: async () => taken() });
    const was = g.cloud.save;
    taken.mockImplementation(() => g.store.hush(true));
    expect(await g.clear.clearDevice(g.save)).toBe(false);
    expect(taken).toHaveBeenCalled();
    expect(g.cloud.save).toBe(was);
  });

  it('leaves one key on a platform: a save with nothing but what was paid for; and writes no more', async () => {
    const { own, cloud, save, store, meta, clear } = await start('playgama');
    own.setItem('dummy-brawl-v1', '{"played":50}'); // from before the Bridge
    expect(Object.keys(cloud).sort()).toEqual(['ghost_d', 'ghost_f0_0', 'ghosts', 'save', 'save_bak', 'save_broken']);
    expect(await clear.clearDevice(save)).toBe(true);
    expect(Object.keys(cloud)).toEqual(['save']);
    expect(Object.keys(own)).toEqual(['of-another-game']);
    empty(cloud.save, save);
    meta.storeSave(save); // a race's save still in hand at `pagehide` (src/raceEnd.ts)
    await store.settled();
    empty(cloud.save, save);
  });

  it('leaves one key in our own storage where there is no Bridge', async () => {
    const { own, save, clear } = await start(null);
    expect(Object.keys(own)).toContain('dummy-brawl-g-ghost_d');
    expect(Object.keys(own)).toContain('dummy-brawl-v1-bak');
    expect(await clear.clearDevice(save)).toBe(true);
    expect(Object.keys(own).sort()).toEqual(['dummy-brawl-v1', 'of-another-game']);
    empty(own['dummy-brawl-v1'], save);
  });

  it('says no and keeps the save when the copies would not go, or the saves are off', async () => {
    const no = { delete: () => Promise.reject(new Error('no')) };
    const a = await start('playgama', {}, no);
    expect(await a.clear.clearDevice(a.save)).toBe(false);
    expect(JSON.parse(a.cloud.save)).toMatchObject({ cash: 777, uid: a.save.uid });
    const b = await start('playgama');
    b.store.hold();
    expect(await b.clear.clearDevice(b.save)).toBe(false);
    expect(Object.keys(b.cloud)).toHaveLength(6);
  });

  it('keeps nothing of a player who bought nothing', async () => {
    const { save, clear } = await start(null);
    save.mon = { ads: { day: 1 } } as never;
    const s = clear.emptySave(save);
    expect(s.mon.noAds ?? s.mon.starter ?? s.mon.packDue).toBeUndefined();
    expect(s.garage.owned).toEqual([0]);
  });
});

describe('asking the collector to delete the records', () => {
  const ask = async (answer: () => Promise<{ status: number }>) => {
    const got = await start(null);
    const { setTelemetryUrl, playerId } = await import('./collect');
    setTelemetryUrl('https://collector.example/c');
    const fetched = vi.fn((_url: string, _init: RequestInit) => answer());
    vi.stubGlobal('fetch', fetched);
    const was = got.save.uid;
    const ok = await got.clear.forgetRecords(got.save);
    return { ...got, ok, was, fetched, playerId };
  };

  it('sends the id and nothing else, and then goes on under a new one, saved', async () => {
    const r = await ask(async () => ({ status: 202 }));
    expect(r.ok).toBe(true);
    const [url, init] = r.fetched.mock.calls[0];
    expect(url).toBe('https://collector.example/forget');
    expect(init).toMatchObject({ method: 'POST', body: JSON.stringify({ uid: r.was }), credentials: 'omit' });
    expect(init.headers).toBeUndefined();
    expect(r.save.uid).not.toBe(r.was);
    expect(r.save.uid).toMatch(/^[a-z0-9]{8,40}$/); // what the collector takes for one (server/forget.ts)
    expect(r.playerId()).toBe(r.save.uid);
    expect(JSON.parse(r.own['dummy-brawl-v1']).uid).toBe(r.save.uid);
  });

  it('keeps the id when the collector said anything else or did not answer: it is what a letter needs', async () => {
    for (const f of [
      ...[200, 404, 429, 503].map((status) => async () => ({ status })),
      () => Promise.reject(new Error('offline')),
    ]) {
      const r = await ask(f);
      expect([r.ok, r.save.uid]).toEqual([false, r.was]);
    }
  });

  it('has nobody to ask in a build with no collector', async () => {
    const { clear } = await start(null);
    const { setTelemetryUrl } = await import('./collect');
    setTelemetryUrl('');
    expect(clear.forgetUrl()).toBe('');
  });
});
