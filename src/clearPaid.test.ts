import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WRITE_RETRY_MS } from './saveStore';

// P07 (§3.3.241): "cash you got for real money goes with the save". Clearing the device, or deleting the save,
// must not have the next launch pay the old packs again, whatever the storage does; and a pack that was paid for
// and never arrived must still arrive. A fake platform that keeps its orders and its storage, `open()` for every
// time the game is opened, and the real clearing, save store and purchase code between them.

const PACK = 'cash_pack_small';
type Got = { id: string; orderId?: string };

function world() {
  let n = 0;
  const w = {
    held: [] as Got[],
    spent: [] as string[],
    stored: {} as Record<string, string>,
    /** What the storage refuses for these keys: to read them, to write them, to delete them. */
    no: { get: [] as string[], set: [] as string[], delete: [] as string[] },
    /** Spending a pack fails: it stays listed. */
    noSpend: false,
    /** This platform gives no order numbers. */
    nameless: false,
    order(id = PACK): Got {
      const got = w.nameless ? { id } : { id, orderId: `order-${++n}` };
      w.held.push(got);
      return got;
    },
  };
  return w;
}
let w: ReturnType<typeof world>;

async function open() {
  vi.resetModules();
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
  const st = async <T>(what: keyof typeof w.no, keys: string[], fn: () => T): Promise<T> => {
    if (keys.some((k) => w.no[what].includes(k))) throw new Error(`${what} refused`);
    return fn();
  };
  const bridge = {
    initialize: () => Promise.resolve(),
    EVENT_NAME: {},
    platform: { id: 'crazy_games', on: () => {} }, // nobody checks purchases there: src/payCheck.ts has its own tests
    analytics: { send: () => {} },
    advertisement: { on: () => {} },
    storage: {
      get: (ks: string[]) => st('get', ks, () => ks.map((k) => w.stored[k] ?? null)),
      set: (ks: string[], vs: string[]) => st('set', ks, () => ks.forEach((k, i) => (w.stored[k] = vs[i]))),
      delete: (ks: string[]) => st('delete', ks, () => ks.forEach((k) => delete w.stored[k])),
    },
    payments: {
      isSupported: true,
      getCatalog: async () => [],
      purchase: async (id: string) => w.order(id),
      getPurchases: async () => [...w.held],
      consumePurchase: async (id: string) => {
        const i = w.held.findIndex((x) => x.id === id);
        if (w.noSpend || i < 0) throw new Error('no');
        w.spent.push(String(w.held.splice(i, 1)[0].orderId));
      },
    },
  };
  vi.stubGlobal('window', { bridge, location: { search: '' }, addEventListener: () => {} });
  await (await import('./platform')).initPlatform();
  const { store } = await import('./saveStore');
  const { parseSave, storeSave } = await import('./meta');
  const pp = await import('./platformPay');
  const read = await store.load();
  const save = parseSave(read.data);
  return {
    save,
    read,
    store,
    pp,
    /** What src/app/boot.ts does with the purchases, and the late check behind it. */
    launch: async () => {
      const back = await pp.restore(save);
      await pp.restore(save);
      await store.settled();
      return back;
    },
    keep: async () => {
      storeSave(save);
      await store.settled();
    },
    buy: (id = PACK) => pp.purchase(save, id as never),
    clear: async () => (await import('./clearDevice')).clearDevice(save),
    wipe: async () => {
      (await import('./settingsMore')).changeMore.wipe(save);
      await store.settled();
    },
  };
}

/** Open the game `n` times: the cash there was each time, once the purchases had been looked through. */
async function launches(n = 3): Promise<number[]> {
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const g = await open();
    await g.launch();
    out.push(g.save.cash);
  }
  return out;
}
/** The save with the bought cash in it, one pack paid and spent. `before`: the save as it was before that. */
async function bought() {
  const g = await open();
  g.save.played = 5;
  await g.keep();
  const before = w.stored.save;
  expect(await g.buy()).toBe(true);
  await g.store.settled();
  expect(g.save.cash).toBeGreaterThan(0);
  expect(w.stored.paid).toContain('order-1');
  return { g, before, pack: g.save.cash };
}

beforeEach(() => {
  w = world();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe.each(['clear', 'wipe'] as const)('cash that went with the save stays gone (%s)', (how) => {
  it('is not paid again by any later launch', async () => {
    const { g } = await bought();
    await g[how]();
    expect(await launches()).toEqual([0, 0, 0]);
  });

  it('nor the bigger packs, paid and not yet spent: they are spent, not paid again, and sold again (P08)', async () => {
    const { g } = await bought();
    w.noSpend = true;
    expect(await g.buy('cash_pack_medium')).toBe(true);
    expect(await g.buy('cash_pack_large')).toBe(true);
    await g.store.settled();
    await g[how]();
    w.noSpend = false;
    expect(await launches()).toEqual([0, 0, 0]);
    expect(w.held).toEqual([]);
    const next = await open();
    await next.launch();
    expect(await next.buy('cash_pack_large')).toBe(true);
    expect(next.save.cash).toBeGreaterThan(0);
  });

  it('not when the receipt could be neither read, written nor deleted while it went', async () => {
    const { g } = await bought();
    w.no = { get: ['paid'], set: ['paid'], delete: ['paid'] };
    await g[how]();
    expect(JSON.parse(w.stored.save).cash).toBe(0);
    expect(await launches(1)).toEqual([0]);
    w.no = { get: [], set: ['paid'], delete: ['paid'] };
    expect(await launches(1)).toEqual([0]);
    w.no = { get: [], set: [], delete: [] };
    expect(await launches()).toEqual([0, 0, 0]);
  });

  it('not when a save from before the purchase comes back over the empty one', async () => {
    const { g, before } = await bought();
    await g[how]();
    await launches(1); // the page starts over right after it
    w.stored.save = before; // another device's open page, or the platform's own old copy
    expect(await launches()).toEqual([0, 0, 0]);
  });

  it('nor then, if the receipt could only be written again by the launch after', async () => {
    const { g, before } = await bought();
    w.no.set = ['paid'];
    await g[how]();
    w.no.set = [];
    await launches(1);
    w.stored.save = before;
    expect(await launches()).toEqual([0, 0, 0]);
  });

  it('not from a launch that could not read the save, and the store asked for the purchases', async () => {
    const { g } = await bought();
    await g[how]();
    await launches(1);
    w.no.get = ['save', 'save_bak'];
    const off = await open();
    expect(off.read.ok).toBe(false);
    expect(await off.pp.restore(off.save)).toEqual([]);
    expect(off.save.cash).toBe(0);
    w.no.get = [];
    expect(await launches()).toEqual([0, 0, 0]);
  });

  it('nor for a pack paid and not spent yet: it is spent, and nothing is paid', async () => {
    w.noSpend = true;
    const g = await open();
    await g.buy();
    await g.store.settled();
    const cash = g.save.cash;
    expect([cash > 0, w.held.length]).toEqual([true, 1]);
    await g[how]();
    expect(await launches(2)).toEqual([0, 0]);
    w.noSpend = false;
    expect(await launches()).toEqual([0, 0, 0]);
    expect([w.held, w.spent]).toEqual([[], ['order-1']]);
    expect(await (await open()).buy()).toBe(true); // and another one can be bought
  });

  it('nor on a platform without order numbers', async () => {
    w.nameless = w.noSpend = true;
    const g = await open();
    await g.buy();
    await g.store.settled();
    await g[how]();
    w.noSpend = false;
    expect(await launches()).toEqual([0, 0, 0]);
    expect(w.held).toEqual([]);
  });
});

describe.each(['clear', 'wipe'] as const)('what was paid for and never arrived still arrives (%s)', (how) => {
  it('a pack the platform lists and the game has not heard of', async () => {
    const { g, pack } = await bought();
    w.order();
    await g[how]();
    expect(await launches()).toEqual([pack, pack, pack]);
    expect(w.spent).toEqual(['order-1', 'order-2']);
  });

  it('also next to one that was paid and is not spent yet', async () => {
    w.noSpend = true;
    const g = await open();
    await g.buy();
    await g.store.settled();
    const pack = g.save.cash;
    w.order();
    await g[how]();
    w.noSpend = false;
    expect(await launches()).toEqual([pack, pack, pack]);
    expect([...w.spent].sort()).toEqual(['order-1', 'order-2']);
  });

  it('a pack only the receipt still knows: spent, and the save with its cash never written', async () => {
    const { g, pack } = await bought();
    const t = JSON.parse(w.stored.paid)[0].t;
    w.stored.paid = JSON.stringify([...JSON.parse(w.stored.paid), { k: ['o:lost'], c: 500, t }]);
    expect(pack).not.toBe(500);
    await g[how]();
    expect(await launches()).toEqual([500, 500, 500]);
  });

  it('the starter pack and the ad-free game stay, and give no cash again', async () => {
    const g = await open();
    await g.buy('starter_pack');
    await g.buy('no_ads');
    await g.store.settled();
    expect(g.save.cash).toBeGreaterThan(0);
    await g[how]();
    expect(await launches()).toEqual([0, 0, 0]);
    const s = (await open()).save;
    expect(s.mon).toMatchObject({ starter: true, noAds: true });
    expect(s.garage.owned).toContain(2);
  });
});

describe('clearing the device and the purchases', () => {
  it('waits for the purchase in hand, so its pack is either in the old save or still to come', async () => {
    const { g, pack } = await bought();
    w.order();
    const [, done] = await Promise.all([g.pp.restore(g.save), g.clear()]);
    expect(done).toBe(true);
    expect(w.spent).toEqual(['order-1', 'order-2']);
    expect(g.save.cash).toBe(2 * pack); // it had arrived when the save went
    expect(await launches()).toEqual([0, 0, 0]);
  });

  it('does not wait for an open purchase window: it says no, and what is bought in it is paid', async () => {
    const { g, pack } = await bought();
    let pay = (): void => {};
    const shop = window as unknown as { bridge: { payments: { purchase: (id: string) => Promise<Got> } } };
    shop.bridge.payments.purchase = (id) => new Promise((ok) => (pay = () => ok(w.order(id))));
    const buying = g.buy();
    vi.useFakeTimers();
    const done = g.clear();
    await vi.advanceTimersByTimeAsync(10_001);
    vi.useRealTimers();
    expect(await done).toBe(false);
    pay();
    expect(await buying).toBe(true);
    await g.store.settled();
    expect(await launches()).toEqual([2 * pack, 2 * pack, 2 * pack]);
  });

  it('a pack the old page still finds after it is paid by the next launch', async () => {
    const { g, pack } = await bought();
    expect(await g.clear()).toBe(true);
    w.order();
    await g.pp.restore(g.save); // the network came back before the page started over
    expect(w.spent).toEqual(['order-1', 'order-2']);
    expect(await launches()).toEqual([pack, pack, pack]);
  });

  it('keeps of the cash packs their order numbers and nothing else', async () => {
    const { g, pack } = await bought();
    await g.clear();
    expect(w.stored.save).not.toContain(String(pack));
    expect(w.stored.paid).not.toContain(String(pack));
    expect(JSON.parse(w.stored.save).mon).toEqual({ paid: [{ k: ['o:order-1'], c: 0 }] });
  });

  it('leaves the receipt as it was when the save would not go: it may still be needed', async () => {
    const { g, before, pack } = await bought();
    const receipt = w.stored.paid;
    w.no.set = ['save'];
    vi.useFakeTimers();
    const done = g.clear();
    await vi.advanceTimersByTimeAsync(WRITE_RETRY_MS.reduce((a, b) => a + b, 0) + 1000);
    vi.useRealTimers();
    expect(await done).toBe(false);
    expect([w.stored.paid, g.save.cash]).toEqual([receipt, pack]);
    w.no.set = [];
    w.stored.save = before; // the save with the cash was lost after all: the receipt still pays it
    expect(await launches()).toEqual([pack, pack, pack]);
  });
});
