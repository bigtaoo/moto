import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import config from '../public/playgama-bridge-config.json';

// P13, part two: an ad placement and a product switched off from our own server. The switch is asked where a button is
// drawn or the shelf is filled; what is up already, and what was bought, goes on as if nothing had been said.

type Say = (s: string) => void;
const off = (kind: 'ads' | 'products', ids: readonly string[]) => ({
  ads: new Map<string, boolean>(),
  products: new Map<string, boolean>(),
  depts: new Map<string, boolean>(),
  events: new Map(),
  [kind]: new Map(ids.map((id) => [id, false] as const)),
});
const CATALOG = ['no_ads', 'starter_pack', 'cash_pack_small', 'cash_pack_medium', 'cash_pack_large'].map((id) => ({
  id,
  price: '1 USD',
  priceValue: 1,
  priceCurrencyCode: 'USD',
}));

/** The game's platform code over a fake Bridge whose ads all pay and whose catalog prices everything. */
async function boot(owned: string[] = []) {
  vi.resetModules();
  vi.unstubAllGlobals();
  const sent: { name: string; data: Record<string, unknown> }[] = [];
  const shown: string[] = [];
  let ear: Say[] = [];
  const bridge = {
    initialize: () => Promise.resolve(),
    EVENT_NAME: { REWARDED_STATE_CHANGED: 'rewarded', INTERSTITIAL_STATE_CHANGED: 'interstitial' },
    platform: { id: 'playgama', on: () => {} },
    analytics: { send: (name: string, data: Record<string, unknown>) => sent.push({ name, data }) },
    advertisement: {
      isRewardedSupported: true,
      on: (e: string, f: Say) => e === 'rewarded' && ear.push(f),
      off: (_e: string, f: Say) => (ear = ear.filter((x) => x !== f)),
      showInterstitial: (p: string) => shown.push(p),
      showRewarded: (p: string) => {
        shown.push(p);
        for (const s of ['opened', 'rewarded', 'closed']) for (const f of [...ear]) f(s);
      },
    },
    payments: {
      isSupported: true,
      getCatalog: () => Promise.resolve(CATALOG),
      purchase: (id: string) => Promise.resolve({ id }),
      getPurchases: () => Promise.resolve(owned.map((id) => ({ id }))),
      consumePurchase: (id: string) => Promise.resolve({ id }),
    },
  };
  vi.stubGlobal('window', { bridge, location: { search: '' } });
  const p = await import('./platform');
  await p.initPlatform();
  p.flushEarly();
  const { setRemote } = await import('./remote');
  return { p, setRemote, sent, shown };
}

const ids = (l: readonly { id: string }[]): string[] => l.map((x) => x.id);
const REWARDED = ids(config.advertisement.rewarded.placements);
const BETWEEN = ids(config.advertisement.interstitial.placements);

beforeEach(() => vi.unstubAllGlobals());

describe('an ad placement switched off', () => {
  it('has no button, each on its own, and is back when it is on again', async () => {
    const { p, setRemote } = await boot();
    for (const id of REWARDED) {
      setRemote(off('ads', [id]));
      expect(REWARDED.filter((x) => !p.rewardedReady(x))).toEqual([id]);
      expect(p.rewardedReady(), 'ads as such').toBe(true);
    }
    setRemote(null);
    expect(REWARDED.every((x) => p.rewardedReady(x))).toBe(true);
  });

  it('between races is not asked for and not counted as asked', async () => {
    const { p, setRemote, sent, shown } = await boot();
    setRemote(off('ads', ['race_end']));
    for (const id of BETWEEN) p.interstitial(id);
    expect(shown).toEqual(BETWEEN.filter((id) => id !== 'race_end'));
    expect(sent.filter((e) => e.name === 'ad_interstitial' && e.data.placement === 'race_end')).toEqual([]);
    setRemote(null);
    p.interstitial('race_end');
    expect(shown[shown.length - 1]).toBe('race_end');
  });

  it('after its button was drawn, still shows the ad and pays for it', async () => {
    const { p, setRemote, shown } = await boot();
    const { adOpen, watch } = await import('./view/lab/labAd');
    const ads = await import('./adSlots');
    const { parseSave } = await import('./meta');
    const save = parseSave(null);
    save.races = 60;
    expect([ads.slotOpen(save, 'free_tune'), adOpen(save, 'box_all')]).toEqual([true, true]);
    setRemote(off('ads', ['free_tune', 'box_all', 'double_cash']));
    expect([ads.slotOpen(save, 'free_tune'), adOpen(save, 'box_all')]).toEqual([false, false]);
    expect(await p.showRewarded('double_cash')).toBe(true);
    expect(await watch(save, 'box_all', null, () => true)).toBe(true);
    expect(await ads.watch(save, 'free_tune', () => true)).toBe(true);
    expect(shown).toEqual(['double_cash', 'box_all', 'free_tune']);
  });

  it('is named wherever the game asks whether an ad can be had', () => {
    const files = readdirSync('src', { recursive: true, encoding: 'utf8' })
      .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'))
      .map((f) => ({ f: f.replace(/\\/g, '/'), text: readFileSync(join('src', f), 'utf8') }));
    const bare = files.flatMap(({ f, text }) => (text.match(/rewardedReady\(\)/g) ?? []).map(() => f));
    // the two that pay for a button that is up: the ad itself, and the slots' own counter
    expect(bare.sort()).toEqual(['adSlots.ts', 'platform.ts']);
    const named = files.flatMap(({ text }) => [...text.matchAll(/rewardedReady\('(\w+)'\)/g)].map((m) => m[1]));
    expect(named.filter((id) => !REWARDED.includes(id))).toEqual([]);
  });
});

describe('a product switched off', () => {
  it('is not on the shelf, each on its own; with none left there is no store', async () => {
    const { setRemote } = await boot();
    const pp = await import('./platformPay');
    for (const id of pp.PRODUCTS) {
      setRemote(off('products', [id]));
      expect(Object.keys((await pp.catalog()) ?? {})).toEqual(pp.PRODUCTS.filter((x) => x !== id));
    }
    setRemote(off('products', pp.PRODUCTS));
    expect(await pp.catalog()).toBeNull();
    setRemote(null);
    expect(Object.keys((await pp.catalog()) ?? {})).toEqual(pp.PRODUCTS);
  });

  it('is still delivered to who had it on the screen, and restored to who bought it', async () => {
    const { setRemote } = await boot(['no_ads', 'starter_pack']);
    const pp = await import('./platformPay');
    const { parseSave } = await import('./meta');
    setRemote(off('products', pp.PRODUCTS));
    const buyer = parseSave(null);
    const cash = buyer.cash;
    expect(await pp.purchase(buyer, 'cash_pack_small')).toBe(true);
    expect(buyer.cash).toBeGreaterThan(cash);
    const back = parseSave(null);
    expect([...(await pp.restore(back))].sort()).toEqual(['no_ads', 'starter_pack']);
    expect(back.mon.noAds).toBe(true);
  });

  it('leaves the title card that is up alone, and takes the store off the next one', async () => {
    const { setRemote } = await boot();
    const pp = await import('./platformPay');
    const shelf = await import('./storeShelf');
    vi.doMock('./remoteLoad', () => ({ fetchRemote: () => (setRemote(gone), Promise.resolve(true)) }));
    // §3.3.268: `after` says what the player plays on as well, which takes a browser and a stage
    vi.doMock('./deviceInfo', () => ({ sayDevice: () => undefined }));
    const { after } = await import('./app/afterReady');
    const redraw = vi.fn();
    const later = () => new Promise((r) => setTimeout(r, 20));
    await shelf.setReader(() => pp.catalog().then((c) => !!c), 0);
    shelf.onSelling(redraw);
    let gone = off('products', ['no_ads']);
    after({ stage: {} } as never);
    await later();
    expect([shelf.selling(), redraw.mock.calls.length]).toEqual([true, 0]); // two are left: there is a store
    gone = off('products', pp.PRODUCTS);
    after({ stage: {} } as never);
    await later();
    expect([shelf.selling(), redraw.mock.calls.length]).toEqual([false, 0]);
    vi.doUnmock('./remoteLoad');
    vi.doUnmock('./deviceInfo');
  });
});
