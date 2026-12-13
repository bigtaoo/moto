import { STARTER } from './paidGoods';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// S16 (§3.3.113): the store over the Bridge's payments module, with a fake Bridge: a host without
// payments has no store at all, a purchase gives its goods once, a cancel gives nothing, and a restore
// gives back what the platform lists without paying the starter pack's cash a second time.

type Sent = { name: string; data: Record<string, unknown> };

interface Pay {
  supported?: boolean;
  catalog?: () => Promise<unknown[]>;
  buy?: (id: string) => Promise<unknown>;
  bought?: () => Promise<unknown[]>;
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

  it("prices come from the platform's catalog, and a catalog missing a product closes the store", async () => {
    let { pp } = await boot({ catalog: () => Promise.resolve(CATALOG) });
    expect(await pp.catalog()).toEqual({ no_ads: '1.99 USD', starter_pack: '3.99 USD' });
    ({ pp } = await boot({ catalog: () => Promise.resolve(CATALOG.slice(0, 1)) }));
    expect(await pp.catalog()).toBeNull();
    ({ pp } = await boot({ catalog: () => Promise.reject(new Error('offline')) }));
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
});
