import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Save } from './meta';
import type { Pack } from './paidGoods';

// P07 (§3.3.235): a purchase checked by our own server before its goods are given, and a pack paid exactly once
// whatever happens in between. A fake platform that keeps orders and storage, as Playgama's Bridge does, a fake
// server for the check, and `open()` for every time the game is opened: the page's memory gone, the stored save
// read back. No real money and no real Playgama anywhere here.

const PACK = 'cash_pack_small';
type Got = Record<string, unknown> & { id: string };
type Sent = { name: string; data: Record<string, unknown> };

/** What outlives the page: the platform's orders and its storage. */
function world() {
  let n = 0;
  const w = {
    platform: 'playgama',
    offline: false,
    held: [] as Got[],
    spent: [] as string[],
    stored: {} as Record<string, string>,
    /** Writes of these keys fail. */
    noWrite: [] as string[],
    /** The Bridge's own trap: a list read that failed answers with nothing in it. */
    emptyList: false,
    /** The answer to a purchase never reaches the game. */
    deaf: false,
    server: 'ok' as string | number | null, // a verdict, an HTTP status, or nobody there
    asked: [] as Record<string, unknown>[],
    order(id: string): Got {
      n++;
      const got = { id, status: 'PAID', orderId: `order-${n}`, externalId: `${id}_${n}`, jwt: `jwt.${n}` };
      w.held.push(got);
      return got;
    },
  };
  return w;
}
/** The save's key in the platform's storage (src/saveStore.ts). */
const KEY = 'save';
type World = ReturnType<typeof world>;

let w: World;
let online: (() => void)[];
beforeEach(() => {
  w = world();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** Open the game: a fresh page over the same platform. `save` is what the platform has stored, or a new one. */
async function open(opts: { collector?: string } = {}) {
  vi.resetModules();
  online = [];
  const sent: Sent[] = [];
  const net = <T>(v: () => T): Promise<T> => (w.offline ? Promise.reject(new Error('offline')) : Promise.resolve(v()));
  const bridge = {
    initialize: () => Promise.resolve(),
    EVENT_NAME: {},
    platform: { id: w.platform, on: () => {} },
    analytics: { send: (name: string, data: Record<string, unknown>) => sent.push({ name, data }) },
    advertisement: { on: () => {} },
    storage: {
      get: (ks: string[]) => net(() => ks.map((k) => w.stored[k] ?? null)),
      set: (ks: string[], vs: string[]) => {
        if (ks.some((k) => w.noWrite.includes(k))) return Promise.reject(new Error('full'));
        return net(() => ks.forEach((k, i) => (w.stored[k] = vs[i])));
      },
    },
    payments: {
      isSupported: true,
      getCatalog: () => Promise.resolve([]),
      purchase: (id: string) => {
        if (w.offline || w.held.some((x) => x.id === id)) return Promise.reject(new Error('no'));
        const got = w.order(id);
        return w.deaf ? new Promise(() => {}) : Promise.resolve(got);
      },
      getPurchases: () =>
        Promise.resolve(w.offline || w.emptyList ? [] : w.held.map(({ jwt: _, ...x }) => ({ ...x, amount: 99 }))),
      consumePurchase: (id: string) => {
        const i = w.held.findIndex((x) => x.id === id);
        if (w.offline || i < 0) return Promise.reject(new Error('no'));
        w.spent.push(String(w.held[i].orderId));
        w.held.splice(i, 1);
        return Promise.resolve({ id });
      },
    },
  };
  vi.stubGlobal('window', {
    bridge,
    location: { search: '' },
    addEventListener: (k: string, fn: () => void) => k === 'online' && online.push(fn),
  });
  vi.stubGlobal('fetch', async (url: string, init: { body: string }) => {
    expect(url).toBe('https://box.test/iap');
    if (w.offline || w.server === null) throw new TypeError('Failed to fetch');
    w.asked.push(JSON.parse(init.body));
    if (typeof w.server === 'number') return new Response('no', { status: w.server });
    return new Response(JSON.stringify({ v: w.server }));
  });
  const p = await import('./platform');
  await p.initPlatform();
  p.flushEarly();
  (await import('./collect')).setTelemetryUrl(opts.collector ?? 'https://box.test/c');
  const pp = await import('./platformPay');
  const { parseSave, storeSave } = await import('./meta');
  const save = parseSave(w.stored[KEY] ?? null);
  const iap = () => sent.filter((e) => e.name === 'iap').map((e) => e.data);
  const steps = () =>
    iap().map((d) => `${d.step}${(d.check ?? d.why ?? d.from) ? `:${d.check ?? d.why ?? d.from}` : ''}`);
  /** The launch: what src/app/boot.ts does, and the late check behind it. */
  const launch = async () => {
    const back = await pp.restore(save);
    await pp.restore(save);
    return back;
  };
  return { pp, save, iap, steps, launch, key: KEY, store: () => storeSave(save) };
}
type Game = Awaited<ReturnType<typeof open>>;
const settle = () => new Promise((ok) => setTimeout(ok, 5));
const each = async (s: Save, id: Pack = PACK) => (await import('./paidGoods')).packCash(s, id);
const buy = (g: Game, id = PACK, why: string[] = []) => g.pp.purchase(g.save, id as never, (x) => why.push(x));

describe('a purchase is checked by our server (P07)', () => {
  it('sends the purchase, the product and the anonymous id, and gives the goods on ok', async () => {
    const g = await open();
    const cash = g.save.cash;
    expect(await buy(g)).toBe(true);
    expect(g.save.cash).toBe(cash + (await each(g.save)));
    expect(w.asked).toEqual([
      { p: 'playgama', id: PACK, who: g.save.uid, d: expect.objectContaining({ orderId: 'order-1', jwt: 'jwt.1' }) },
    ]);
    expect(g.steps()).toEqual(['start', 'done:ok', 'consume']);
    expect(g.save.mon.toCheck).toBeUndefined();
  });

  it.each(['bad', 'used'])('gives nothing and spends nothing on "%s", says so, and asks again next time', async (v) => {
    w.server = v;
    let g = await open();
    const cash = g.save.cash;
    const why: string[] = [];
    expect(await buy(g, PACK, why)).toBe(false);
    expect(why).toEqual(['held']);
    expect(g.steps()).toEqual(['start', `fail:${v}`]);
    expect([g.save.cash, w.spent, w.held.length]).toEqual([cash, [], 1]);
    expect(await buy(g, 'no_ads')).toBe(false);
    expect(g.save.mon.noAds).toBeUndefined();
    // the listing has no token in it: what it is asked with then is another test; here the platform sends one
    w.platform = 'microsoft_store';
    g = await open();
    expect(await g.pp.restore(g.save, (x) => why.push(x))).toEqual([]);
    expect([g.save.cash, w.spent, why]).toEqual([cash, [], ['held', 'held']]);
    // a pack is not sold over one that is held back: spending goes by product and could spend the wrong one
    expect(await buy(g, PACK, why)).toBe(false);
    expect([why[why.length - 1], w.held.filter((x) => x.id === PACK).length]).toEqual(['held', 1]);
    w.server = 'ok';
    g = await open();
    expect((await g.launch()).sort()).toEqual([PACK, 'no_ads']);
    expect([g.save.cash, w.spent, g.save.mon.noAds]).toEqual([cash + (await each(g.save)), ['order-1'], true]);
  });

  it.each([null, 503, 429, 'late', 'off', 'huh'])(
    'gives the goods when the check has no answer (%s), and owes it',
    async (v) => {
      w.server = v;
      const g = await open();
      const cash = g.save.cash;
      expect(await buy(g)).toBe(true);
      expect(g.save.cash).toBe(cash + (await each(g.save)));
      expect(g.save.mon.toCheck).toEqual([
        { p: PACK, d: expect.objectContaining({ jwt: 'jwt.1' }), t: expect.any(Number) },
      ]);
    },
  );

  it('does not wait past its time for a server that says nothing', async () => {
    const g = await open();
    vi.useFakeTimers();
    vi.stubGlobal('fetch', () => new Promise(() => {}));
    const done = buy(g, 'no_ads');
    await vi.advanceTimersByTimeAsync(8000);
    expect(await done).toBe(true);
    expect(g.steps()).toEqual(['start', 'done:late']);
  });

  it('asks again at the next launch: an ok clears it, a no takes nothing back', async () => {
    for (const v of ['ok', 'bad']) {
      w = world();
      w.server = null;
      let g = await open();
      await buy(g);
      const cash = g.save.cash;
      g = await open();
      await g.launch(); // still down: still owed
      expect(g.save.mon.toCheck).toHaveLength(1);
      expect(g.steps()).toEqual([]);
      w.server = v;
      g = await open();
      await g.launch();
      expect(g.save.mon.toCheck).toBeUndefined();
      expect(g.save.cash).toBe(cash);
      expect(g.steps()).toEqual([`recheck:${v}`]);
      g = await open();
      await g.launch();
      expect(g.steps()).toEqual([]); // and once only: the cleared list was saved
    }
  });

  it('keeps five to ask about, for thirty days', async () => {
    w.server = null;
    const g = await open();
    for (let i = 0; i < 7; i++) await buy(g);
    const owed = g.save.mon.toCheck as { t: number; d: Got }[];
    expect(owed.map((x) => x.d.orderId)).toEqual([3, 4, 5, 6, 7].map((i) => `order-${i}`));
    for (const x of owed) x.t -= 31 * 86_400;
    await g.launch();
    expect(g.save.mon.toCheck).toBeUndefined();
  });

  it('asks nobody on another platform, without a token, or without a server, and gives the goods', async () => {
    w.platform = 'yandex';
    expect([await buy(await open()), w.asked]).toEqual([true, []]);
    w = world();
    let g = await open({ collector: '' });
    expect([await buy(g), w.asked, g.steps()]).toEqual([true, [], ['start', 'done', 'consume']]);
    w = world();
    w.order('no_ads'); // Playgama's purchase list shows no token
    g = await open();
    expect([await g.launch(), w.asked, g.steps()]).toEqual([['no_ads'], [], ['restore:noproof']]);
  });

  it('puts no order, token or player id in an event', async () => {
    w.server = null;
    let g = await open();
    await buy(g);
    w.server = 'bad';
    await buy(g);
    const all = JSON.stringify(g.iap());
    g = await open();
    await g.launch();
    for (const secret of ['order-', 'jwt.', `${PACK}_1`, g.save.uid])
      expect(all + JSON.stringify(g.iap())).not.toContain(secret);
  });
});

describe('a pack is paid once (P07)', () => {
  it('buy, lose the network, reopen: paid at the next launch, once, and spent', async () => {
    w.deaf = true; // paid for, and the game never hears
    let g = await open();
    const cash = g.save.cash;
    g.store();
    void buy(g);
    await settle();
    w.offline = true;
    g = await open(); // reopened with no network: nothing yet, nothing lost
    expect([await g.launch(), g.save.cash, w.held.length]).toEqual([[], cash, 1]);
    w.offline = false;
    g = await open();
    expect(await g.launch()).toEqual([PACK]);
    expect(g.save.cash).toBe(cash + (await each(g.save)));
    expect(w.spent).toEqual(['order-1']);
    g = await open();
    expect([await g.launch(), g.save.cash]).toEqual([[], cash + (await each(g.save))]);
  });

  it('a purchase nobody answered is looked for as soon as the network is back, in the same session', async () => {
    const g = await open();
    const cash = g.save.cash;
    const why: string[] = [];
    w.offline = true;
    expect(await buy(g, PACK, why)).toBe(false);
    expect([why, online.length]).toEqual([['no'], 1]);
    w.offline = false;
    w.order(PACK); // it had gone through after all
    online[0]();
    await settle();
    expect([g.save.cash, w.spent]).toEqual([cash + (await each(g.save)), ['order-1']]);
  });

  it('a purchase list that reads empty for a moment does not make it paid again', async () => {
    let g = await open();
    const cash = g.save.cash;
    w.noWrite = ['paid']; // no receipt: paid, and left unspent
    await buy(g);
    expect([w.spent, g.save.mon.packDue]).toEqual([[], true]);
    w.emptyList = true;
    g = await open();
    await g.launch();
    w.emptyList = false;
    w.noWrite = [];
    g = await open();
    expect(await g.launch()).toEqual([]);
    expect([g.save.cash, w.spent, g.save.mon.packDue]).toEqual([cash + (await each(g.save)), ['order-1'], undefined]);
  });

  it('is not spent until the receipt is written, and is paid from it when the save was lost after', async () => {
    let g = await open();
    const cash = g.save.cash;
    g.store();
    await settle();
    const before = w.stored[g.key];
    await buy(g);
    expect(w.spent).toEqual(['order-1']);
    w.stored[g.key] = before; // an older tab writes its own save over the one with the cash
    g = await open();
    expect(await g.pp.restore(g.save)).toEqual([PACK]);
    expect(g.steps()).toEqual(['restore:receipt']);
    expect(g.save.cash).toBe(cash + (await each(g.save)));
    g = await open();
    expect([await g.launch(), g.save.cash]).toEqual([[], cash + (await each(g.save))]);
    // a receipt past thirty days pays nobody
    w.stored[g.key] = before;
    w.stored.paid = w.stored.paid.replace(/"t":\d+/, '"t":1000');
    g = await open();
    expect([await g.launch(), g.save.cash]).toEqual([[], cash]);
  });

  it('two tabs open on one purchase leave the cash in the save once', async () => {
    let g = await open();
    const cash = g.save.cash;
    g.store();
    await settle();
    w.order(PACK);
    const a = await open();
    const b = await open();
    await Promise.all([a.launch(), b.launch()]);
    a.store();
    b.store();
    await settle();
    g = await open();
    await g.launch();
    expect([g.save.cash, w.held.length, w.spent]).toEqual([cash + (await each(g.save)), 0, ['order-1']]);
  });

  it('two orders are two packs, each paid and spent', async () => {
    w.order(PACK);
    w.order(PACK);
    const g = await open();
    const cash = g.save.cash;
    const one = await each(g.save);
    await g.launch();
    expect([g.save.cash, w.spent]).toEqual([cash + 2 * one, ['order-1', 'order-2']]);
  });

  it("an older version's mark is the listed pack: spent, not paid again, and known by its order from then on", async () => {
    let g = await open();
    g.save.mon.packDue = true;
    const cash = g.save.cash;
    g.store();
    await settle();
    w.order(PACK);
    g = await open();
    expect([await g.launch(), g.save.cash, w.spent]).toEqual([[], cash, ['order-1']]);
    expect([g.save.mon.packDue, g.save.mon.packFor]).toEqual([undefined, undefined]);
  });

  it('keeps the book through a save and past junk in it', async () => {
    let g = await open();
    await buy(g);
    g.save.mon.paid = [null, 7, { k: 'x' }, ...(g.save.mon.paid as unknown[])];
    g.store();
    await settle();
    w.stored.paid = '{not json';
    w.order(PACK);
    g = await open();
    await g.launch();
    expect(w.spent).toEqual(['order-1']); // a receipt it cannot read is not written over: the pack waits
    expect(g.save.mon.packDue).toBe(true);
    delete (w.stored as Record<string, unknown>).paid;
    g = await open();
    await g.launch();
    expect(w.spent).toEqual(['order-1', 'order-2']);
  });
});

describe('the three cash packs (P08)', () => {
  const TIERS = ['cash_pack_small', 'cash_pack_medium', 'cash_pack_large'] as const;

  it('bought, then offline before any is spent: the next launch spends each and pays none again', async () => {
    const g = await open();
    w.noWrite = ['paid']; // no receipt, so nothing is spent
    for (const id of TIERS) {
      const cash = g.save.cash;
      expect(await buy(g, id)).toBe(true);
      expect(g.save.cash).toBe(cash + (await each(g.save, id)));
    }
    expect(w.held.length).toBe(3);
    w.offline = true;
    const dark = await open();
    await dark.launch();
    w.offline = false;
    w.noWrite = [];
    const back = await open();
    // what the launch found while the network was gone is no reason to pay again
    expect(await back.launch()).toEqual([]);
    expect(back.save.cash).toBe(g.save.cash);
    expect([w.held, w.spent]).toEqual([[], ['order-1', 'order-2', 'order-3']]);
    expect([back.save.mon.packDue, back.save.mon.due]).toEqual([undefined, undefined]);
  });

  it('paid but the answer never came: each is given at the next launch, once, for what it is worth', async () => {
    for (const id of TIERS) w.order(id);
    const g = await open();
    const cash = g.save.cash;
    expect(await g.launch()).toEqual([...TIERS]);
    let sum = 0;
    for (const id of TIERS) sum += await each(g.save, id);
    expect(g.save.cash).toBe(cash + sum);
  });

  it('spent, and the save with the cash lost: the receipt pays them back and says which they were', async () => {
    const g = await open();
    const old = w.stored[KEY];
    for (const id of TIERS) await buy(g, id);
    expect(w.held).toEqual([]);
    if (old === undefined) delete w.stored[KEY];
    else w.stored[KEY] = old;
    const back = await open();
    expect(await back.launch()).toEqual([...TIERS]);
    expect(back.save.cash).toBe(g.save.cash);
    expect(await (await open()).launch()).toEqual([]);
  });

  it('one refused holds back only its own kind', async () => {
    const g = await open();
    w.server = 'bad';
    const why: string[] = [];
    expect(await buy(g, 'cash_pack_large', why)).toBe(false);
    w.server = 'ok';
    const cash = g.save.cash;
    expect(await buy(g, 'cash_pack_medium', why)).toBe(true);
    expect(g.save.cash).toBe(cash + (await each(g.save, 'cash_pack_medium')));
    expect(why).toEqual(['held']);
    expect(w.spent).toEqual(['order-2']);
    expect(w.held.map((x) => x.id)).toEqual(['cash_pack_large']);
  });
});
