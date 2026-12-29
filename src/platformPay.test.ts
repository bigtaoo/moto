import { PACK_IDS, STARTER, packCash } from './paidGoods';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// S16 (§3.3.113): the store over the Bridge's payments module, with a fake Bridge: a host without
// payments has no store at all, a purchase gives its goods once, a cancel gives nothing, and a restore
// gives back what the platform lists without paying the starter pack's cash a second time.
// T13 (§3.3.133): a catalog that prices some products sells those; the cash pack is a consumable, paid
// once per purchase and spent on the platform, never given back once spent.

type Sent = { name: string; data: Record<string, unknown> };

interface Pay {
  supported?: boolean;
  catalog?: () => Promise<unknown[]>;
  buy?: (id: string) => Promise<unknown>;
  bought?: () => Promise<unknown[]>;
  consume?: (id: string) => Promise<unknown>;
}

async function boot(pay: Pay | null) {
  vi.resetModules();
  const sent: Sent[] = [];
  const bridge = {
    initialize: () => Promise.resolve(),
    EVENT_NAME: {},
    platform: { id: 'playgama', on: () => {} },
    analytics: { send: (name: string, data: Record<string, unknown>) => sent.push({ name, data }) },
    advertisement: { on: () => {} },
    ...(pay && {
      payments: {
        isSupported: pay.supported !== false,
        getCatalog: pay.catalog ?? (() => Promise.resolve([])),
        purchase: pay.buy ?? ((id: string) => Promise.resolve({ id })),
        getPurchases: pay.bought ?? (() => Promise.resolve([])),
        consumePurchase: pay.consume ?? ((id: string) => Promise.resolve({ id })),
      },
    }),
  };
  vi.stubGlobal('window', { bridge, location: { search: '' } });
  const p = await import('./platform');
  await p.initPlatform();
  p.flushEarly();
  const pp = await import('./platformPay');
  const { parseSave } = await import('./meta');
  const iap = () => sent.filter((e) => e.name === 'iap').map((e) => e.data);
  return { p, pp, save: parseSave(null), sent, iap };
}

const CATALOG = [
  { id: 'no_ads', price: '1.99 USD', priceValue: 1.99, priceCurrencyCode: 'USD' },
  { id: 'starter_pack', price: '3.99 USD', priceValue: 3.99, priceCurrencyCode: 'USD' },
];
const PACK = { id: 'cash_pack_small', priceValue: 0.99, priceCurrencyCode: 'USD' };

/** T13: a platform that keeps a consumable listed from its purchase until it is spent. */
function shelf(opts: { consumeFails?: () => boolean; held?: string[] } = {}) {
  const held = [...(opts.held ?? [])];
  const spent: string[] = [];
  let buys = 0;
  const pay: Pay = {
    buy: (id) => {
      if (held.includes(id)) return Promise.reject(new Error('already owned, not consumed'));
      buys++;
      held.push(id);
      return Promise.resolve({ id });
    },
    bought: () => Promise.resolve(held.map((id) => ({ id }))),
    consume: (id) => {
      if (opts.consumeFails?.()) return Promise.reject(new Error('consume failed'));
      spent.push(id);
      held.splice(held.indexOf(id), 1);
      return Promise.resolve({ id });
    },
  };
  return { pay, held, spent, buys: () => buys };
}

describe('in-app purchases', () => {
  beforeEach(() => vi.unstubAllGlobals());

  it('a host without payments (CrazyGames Basic, a blocked Bridge) has no store: no button, no catalog, no buying', async () => {
    for (const pay of [null, { supported: false }]) {
      const { p, pp, save } = await boot(pay);
      expect(p.payOn()).toBe(false);
      expect(await pp.catalog()).toBeNull();
      expect(await pp.purchase(save, 'no_ads')).toBe(false);
      expect(save.mon.noAds).toBeUndefined();
      expect(await pp.restore(save)).toEqual([]);
    }
  });

  it("prices come from the platform's catalog; it sells what is priced, and nothing priced is no store", async () => {
    const sells = async (list: unknown) =>
      (await boot({ catalog: () => Promise.resolve(list as unknown[]) })).pp.catalog();
    const all = await sells([PACK, ...CATALOG]);
    expect(all).toEqual({ no_ads: '1.99 USD', starter_pack: '3.99 USD', cash_pack_small: '0.99 USD' });
    expect(Object.keys(all ?? {})).toEqual(['no_ads', 'starter_pack', 'cash_pack_small']); // PRODUCTS order
    expect(await sells(CATALOG.slice(0, 1))).toEqual({ no_ads: '1.99 USD' });
    expect(await sells([PACK])).toEqual({ cash_pack_small: '0.99 USD' });
    // P08: a console with the bigger packs in it, one of them without a price
    const big = [{ id: 'cash_pack_large', price: '7.99 USD' }, PACK, { id: 'cash_pack_medium', price: '' }];
    expect(await sells(big)).toEqual({ cash_pack_small: '0.99 USD', cash_pack_large: '7.99 USD' });
    expect(await sells([])).toBeNull();
    expect(await sells([{ id: 'no_ads' }, { id: 'gold_bar', price: '9 USD' }])).toBeNull(); // unpriced, unknown
    expect(await sells({ not: 'a list' })).toBeNull();
    const { pp } = await boot({ catalog: () => Promise.reject(new Error('offline')) });
    expect(await pp.catalog()).toBeNull();
  });

  it('buying no_ads turns the interstitial off for good; the starter pack gives its ride, cash and hat', async () => {
    const { pp, save, iap } = await boot({});
    const cash = save.cash;
    expect(await pp.purchase(save, 'no_ads')).toBe(true);
    expect(save.mon.noAds).toBe(true);
    expect(await pp.purchase(save, 'starter_pack')).toBe(true);
    expect(save.garage.owned).toContain(STARTER.ride);
    expect(save.hat.owned).toContain(STARTER.hat);
    expect(save.cash).toBe(cash + STARTER.cash);
    expect(iap().map((d) => `${d.product}:${d.step}`)).toEqual([
      'no_ads:start',
      'no_ads:done',
      'starter_pack:start',
      'starter_pack:done',
    ]);
  });

  it('a cancelled or failed purchase gives nothing and resolves false', async () => {
    const { pp, save, iap } = await boot({ buy: () => Promise.reject(new Error('cancelled')) });
    const cash = save.cash;
    expect(await pp.purchase(save, 'starter_pack')).toBe(false);
    expect(save.cash).toBe(cash);
    expect(save.mon.starter).toBeUndefined();
    expect(iap().map((d) => d.step)).toEqual(['start', 'fail']);
  });

  it('restore gives back what the platform lists, once: the cash is not paid twice', async () => {
    const { pp, save, iap } = await boot({
      bought: () => Promise.resolve([{ id: 'starter_pack' }, { productId: 'no_ads' }, { id: 'something_else' }]),
    });
    const cash = save.cash;
    expect(await pp.restore(save)).toEqual(['starter_pack', 'no_ads']);
    expect(save.mon.noAds).toBe(true);
    expect(save.cash).toBe(cash + STARTER.cash);
    expect(await pp.restore(save)).toEqual([]);
    expect(save.cash).toBe(cash + STARTER.cash);
    expect(iap().filter((d) => d.step === 'restore')).toHaveLength(2);
  });

  it('a purchase list that never comes back gives nothing and does not hang', async () => {
    vi.useFakeTimers();
    const { pp, save } = await boot({ bought: () => new Promise(() => {}) });
    const back = pp.restore(save);
    await vi.advanceTimersByTimeAsync(9000);
    expect(await back).toEqual([]);
    vi.useRealTimers();
  });

  it('the cash pack pays once per purchase and is spent on the platform; it can be bought again', async () => {
    const sh = shelf();
    const { pp, save, iap } = await boot(sh.pay);
    const cash = save.cash;
    const each = packCash(save, 'cash_pack_small');
    expect(each).toBeGreaterThan(0);
    expect(await pp.purchase(save, 'cash_pack_small')).toBe(true);
    expect(save.cash).toBe(cash + each);
    expect(sh.spent).toEqual(['cash_pack_small']);
    expect(save.mon.packDue).toBeUndefined();
    expect(pp.owns(save, 'cash_pack_small')).toBe(false); // never "Owned"
    expect(await pp.purchase(save, 'cash_pack_small')).toBe(true);
    expect(save.cash).toBe(cash + 2 * each);
    expect(await pp.restore(save)).toEqual([]); // spent: not restorable
    expect(save.cash).toBe(cash + 2 * each);
    expect(iap().map((d) => d.step)).toEqual(['start', 'done', 'consume', 'start', 'done', 'consume']);
  });

  it('a pack whose spend failed is spent at the next launch, not paid again', async () => {
    let fail = true;
    const sh = shelf({ consumeFails: () => fail });
    const { pp, save } = await boot(sh.pay);
    const cash = save.cash;
    expect(await pp.purchase(save, 'cash_pack_small')).toBe(true);
    expect(save.cash).toBe(cash + packCash(save, 'cash_pack_small'));
    expect(save.mon.packDue).toBe(true);
    expect(sh.held).toEqual(['cash_pack_small']);
    expect(await pp.restore(save)).toEqual([]); // still failing: listed, marked, nothing paid
    expect(save.cash).toBe(cash + packCash(save, 'cash_pack_small'));
    fail = false;
    expect(await pp.restore(save)).toEqual([]);
    expect(save.cash).toBe(cash + packCash(save, 'cash_pack_small'));
    expect(sh.held).toEqual([]);
    expect(save.mon.packDue).toBeUndefined();
  });

  it('buying a pack while one is unspent settles it first, and refuses if it cannot be spent', async () => {
    let fail = true;
    const sh = shelf({ consumeFails: () => fail });
    const { pp, save } = await boot(sh.pay);
    await pp.purchase(save, 'cash_pack_small');
    const cash = save.cash;
    expect(await pp.purchase(save, 'cash_pack_small')).toBe(false); // never opens a window that pays nothing
    expect(sh.buys()).toBe(1);
    expect(save.cash).toBe(cash);
    fail = false;
    expect(await pp.purchase(save, 'cash_pack_small')).toBe(true);
    expect(sh.buys()).toBe(2);
    expect(save.cash).toBe(cash + packCash(save, 'cash_pack_small'));
    expect(sh.held).toEqual([]);
  });

  it('a pack bought but never heard of (closed mid-purchase, wiped save) is paid once at launch, then spent', async () => {
    const sh = shelf({ held: ['cash_pack_small'] });
    const { pp, save, iap } = await boot(sh.pay);
    const cash = save.cash;
    expect(await pp.restore(save)).toEqual(['cash_pack_small']);
    expect(save.cash).toBe(cash + packCash(save, 'cash_pack_small'));
    expect(sh.spent).toEqual(['cash_pack_small']);
    expect(save.mon.packDue).toBeUndefined();
    expect(iap().map((d) => d.step)).toEqual(['restore', 'consume']);
  });

  it('a pack marked unspent that the platform no longer lists was spent: the mark goes, nothing is paid', async () => {
    const sh = shelf();
    const { pp, save } = await boot(sh.pay);
    save.mon.packDue = true;
    const cash = save.cash;
    expect(await pp.restore(save)).toEqual([]);
    expect(save.mon.packDue).toBeUndefined();
    expect(save.cash).toBe(cash);
  });

  it('the three packs (P08): each its own cash, each spent as itself', async () => {
    const sh = shelf();
    const { pp, save } = await boot(sh.pay);
    for (const id of PACK_IDS) {
      const cash = save.cash;
      expect(await pp.purchase(save, id)).toBe(true);
      expect(save.cash).toBe(cash + packCash(save, id));
      expect(pp.owns(save, id)).toBe(false);
    }
    expect(sh.spent).toEqual([...PACK_IDS]);
    expect([save.mon.packDue, save.mon.due]).toEqual([undefined, undefined]);
  });

  it('without order numbers three unspent packs are still told apart: none paid twice, one stuck stops only itself', async () => {
    let stuck: string[] = [...PACK_IDS];
    const sh = shelf();
    const spend = sh.pay.consume;
    sh.pay.consume = (id) => (stuck.includes(id) ? Promise.reject(new Error('no')) : (spend?.(id) ?? Promise.reject()));
    const { pp, save } = await boot(sh.pay);
    for (const id of PACK_IDS) expect(await pp.purchase(save, id)).toBe(true); // one that waits does not stop another
    const cash = save.cash;
    expect(await pp.restore(save)).toEqual([]);
    expect(await pp.purchase(save, 'cash_pack_medium')).toBe(false);
    expect([save.cash, sh.buys(), sh.held.length]).toEqual([cash, 3, 3]);
    stuck = ['cash_pack_medium'];
    expect(await pp.restore(save)).toEqual([]);
    expect(save.cash).toBe(cash);
    expect(sh.held).toEqual(['cash_pack_medium']);
    expect([save.mon.packDue, save.mon.due]).toEqual([undefined, { cash_pack_medium: [] }]);
    expect(await pp.purchase(save, 'cash_pack_large')).toBe(true);
    stuck = [];
    await pp.restore(save);
    expect([sh.held, save.mon.due]).toEqual([[], undefined]);
  });

  it('a bigger pack bought but never heard of is paid what it is worth, once', async () => {
    const sh = shelf({ held: ['cash_pack_large'] });
    const { pp, save, iap } = await boot(sh.pay);
    const cash = save.cash;
    expect(await pp.restore(save)).toEqual(['cash_pack_large']);
    await pp.restore(save);
    expect(save.cash).toBe(cash + packCash(save, 'cash_pack_large'));
    expect(iap().map((d) => `${d.product}:${d.step}`)).toEqual(['cash_pack_large:restore', 'cash_pack_large:consume']);
  });

  // §3.3.268: one real purchase failed on 12-26 and nothing said why
  it('a failed purchase says why: refused with the words, or closed with nothing', async () => {
    const no = await boot({
      buy: () => Promise.reject({ message: 'Card declined' }),
    });
    await no.pp.purchase(no.save, 'no_ads');
    expect(no.iap().pop()).toMatchObject({
      step: 'fail',
      why: 'error',
      err: 'Card declined',
      sec: 0,
    });
    const shut = await boot({ buy: () => Promise.resolve(null) });
    await shut.pp.purchase(shut.save, 'no_ads');
    expect(shut.iap().pop()).toMatchObject({ step: 'fail', why: 'empty' });
  });

  it('a catalog that cannot be read says so, three times at the most', async () => {
    const t = await boot({ catalog: () => Promise.reject(new Error('503')) });
    for (let i = 0; i < 5; i++) await t.pp.catalog();
    const e = t.iap().filter((d) => d.step === 'read_fail');
    expect(e.length).toBeLessThanOrEqual(3);
    expect(e[0]).toMatchObject({ what: 'catalog', why: 'error', err: '503' });
  });
});
