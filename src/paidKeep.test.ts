import { STARTER } from './paidGoods';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// T01 (§3.3.116): what the player paid for survives the two ways a career starts over, and a save whose
// main key is empty comes back from its backup. Written before the fix, failing; a fake Bridge with
// payments stands in for Playgama's.

async function boot(bought: string[] = []) {
  vi.resetModules();
  const bridge = {
    initialize: () => Promise.resolve(),
    EVENT_NAME: {},
    platform: { id: 'playgama', on: () => {} },
    analytics: { send: () => {} },
    advertisement: { on: () => {} },
    storage: { get: () => Promise.resolve([null, null]), set: () => Promise.resolve() },
    payments: {
      isSupported: true,
      getCatalog: () => Promise.resolve([]),
      purchase: (id: string) => Promise.resolve({ id }),
      getPurchases: () => Promise.resolve(bought.map((id) => ({ id }))),
    },
  };
  vi.stubGlobal('window', { bridge, location: { search: '' } });
  const p = await import('./platform');
  await p.initPlatform();
  p.flushEarly();
  const pp = await import('./platformPay');
  const { parseSave } = await import('./meta');
  const { promote } = await import('./rebirth');
  const { changeMore } = await import('./settingsMore');
  return { pp, parseSave, promote, changeMore };
}

describe('paid goods survive a fresh start (T01)', () => {
  beforeEach(() => vi.unstubAllGlobals());

  it('a promotion keeps the starter pack; a restore after it pays no cash again', async () => {
    const { pp, parseSave, promote } = await boot(['starter_pack']);
    const s = parseSave(null);
    expect(await pp.purchase(s, 'starter_pack')).toBe(true);
    Object.assign(s, { tier: 2, div: 4, reach: 4, endless: 1, titles: 4 });
    s.garage.cur = STARTER.ride;
    const had = s.cash;
    expect(promote(s)).not.toBeNull();
    expect(s.garage.owned).toContain(STARTER.ride);
    expect(s.hat.owned).toContain(STARTER.hat);
    expect(s.cash).toBe(had);
    await pp.restore(s);
    expect(s.cash).toBe(had);
  });

  it('a deleted save keeps what was bought and the ad caps; a restore gives back the goods, not the cash', async () => {
    const { pp, parseSave, changeMore } = await boot(['starter_pack', 'no_ads']);
    const s = parseSave(null);
    await pp.purchase(s, 'starter_pack');
    await pp.purchase(s, 'no_ads');
    s.mon.ads = { day: 1, n: { free_tune: 2 } };
    const fresh = changeMore.wipe(s);
    expect(fresh.mon.starter).toBe(true);
    expect(fresh.mon.noAds).toBe(true);
    expect(fresh.mon.ads).toEqual({ day: 1, n: { free_tune: 2 } });
    expect(fresh.cash).toBe(0);
    expect(fresh.garage.owned).toContain(STARTER.ride);
    expect(fresh.hat.owned).toContain(STARTER.hat);
    // a restore on the next launch, also on a save that lost the goods some other way
    fresh.garage.owned = [0];
    fresh.hat.owned = [0];
    await pp.restore(fresh);
    expect(fresh.cash).toBe(0);
    expect(fresh.garage.owned).toContain(STARTER.ride);
    expect(fresh.hat.owned).toContain(STARTER.hat);
  });
});

describe('an empty main key with a good backup (T01)', () => {
  beforeEach(() => vi.unstubAllGlobals());
  const good = (cash: number, at = 0) => JSON.stringify({ v: 4, cash, races: 9, at, cup: { of: 4, race: 1, pts: [] } });

  it('plays on the backup instead of a fresh career', async () => {
    const { chooseSave } = await import('./saveBoot');
    const c = chooseSave({ ok: true, data: null, backup: good(700) });
    expect(c.save.cash).toBe(700);
    expect(c.restored).toBe(true);
    expect(c.off).toBe(false);
    expect(c.backup).toBeUndefined();
  });

  it('only copies the main save into the backup slot when it is not older than the backup', async () => {
    const { chooseSave } = await import('./saveBoot');
    expect(chooseSave({ ok: true, data: good(100, 5), backup: good(700, 9) }).backup).toBeUndefined();
    expect(chooseSave({ ok: true, data: good(900, 9), backup: good(700, 5) }).backup).toBe(good(900, 9));
  });
});
