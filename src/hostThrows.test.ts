import { afterEach, describe, expect, it, vi } from 'vitest';

// T01 (§3.3.116): a host call that throws or never answers must not lock the game out of what it called.
// A rewarded ad whose `advertisement.on` throws used to leave `rewardedBusy` set (no ad again all
// session); a purchase whose window never reported back left the store waiting forever.

type Sent = { name: string; data: Record<string, unknown> };

async function boot(over: { on?: () => void; buy?: (id: string) => Promise<unknown> }) {
  vi.resetModules();
  const sent: Sent[] = [];
  const bridge = {
    initialize: () => Promise.resolve(),
    EVENT_NAME: { REWARDED_STATE_CHANGED: 'rewarded_state_changed' },
    platform: { id: 'playgama', on: () => {} },
    analytics: { send: (name: string, data: Record<string, unknown>) => sent.push({ name, data }) },
    advertisement: { isRewardedSupported: true, on: over.on ?? (() => {}), off: () => {}, showRewarded: () => {} },
    payments: {
      isSupported: true,
      getCatalog: () => Promise.resolve([]),
      purchase: over.buy ?? ((id: string) => Promise.resolve({ id })),
      getPurchases: () => Promise.resolve([]),
    },
  };
  vi.stubGlobal('window', { bridge, location: { search: '' } });
  const p = await import('./platform');
  await p.initPlatform();
  p.flushEarly();
  const pp = await import('./platformPay');
  const { parseSave } = await import('./meta');
  return { p, pp, save: parseSave(null), sent };
}

describe('host calls that throw or hang (T01)', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('an ad whose event hook throws resolves false at once and leaves the next ad on offer', async () => {
    const { p, sent } = await boot({
      on: () => {
        throw new Error('no events');
      },
    });
    expect(p.rewardedReady()).toBe(true);
    expect(await p.showRewarded('free_tune')).toBe(false);
    expect(p.rewardedReady()).toBe(true);
    expect(sent.filter((e) => e.name === 'ad_result').map((e) => e.data.result)).toEqual(['failed']);
  });

  it('a purchase that never answers gives nothing and gives up after PAY_MS', async () => {
    vi.useFakeTimers();
    const { pp, save } = await boot({ buy: () => new Promise(() => {}) });
    const cash = save.cash;
    const buying = pp.purchase(save, 'starter_pack');
    await vi.advanceTimersByTimeAsync(pp.PAY_MS - 1000);
    let over = false;
    void buying.then(() => (over = true));
    await vi.advanceTimersByTimeAsync(0);
    expect(over).toBe(false); // still the player's window to answer
    await vi.advanceTimersByTimeAsync(2000);
    expect(await buying).toBe(false);
    expect([save.cash, save.mon.starter]).toEqual([cash, undefined]);
  });

  it('a purchase call that throws before it starts resolves false', async () => {
    const { pp, save } = await boot({
      buy: () => {
        throw new Error('sync');
      },
    });
    expect(await pp.purchase(save, 'no_ads')).toBe(false);
    expect(save.mon.noAds).toBeUndefined();
  });
});
