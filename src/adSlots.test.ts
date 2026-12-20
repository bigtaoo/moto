import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Save } from './meta';

// S16 (§3.3.113): the four rewarded slots off the race, each through src/platform.ts `showRewarded` with a
// fake Bridge standing in for Playgama's, the way src/platform.interstitial.test.ts drives it: no ads at
// all, an ad closed before its reward, one that fails, one that pays, and the day's cap. vitest runs in
// node, so `window` is stubbed.

type Sent = { name: string; data: Record<string, unknown> };
type Say = (s: string) => void;

async function boot(opts: { rewarded?: boolean; show?: (say: Say) => void } = {}) {
  vi.resetModules();
  const sent: Sent[] = [];
  let handlers: Say[] = [];
  const bridge = {
    initialize: () => Promise.resolve(),
    EVENT_NAME: { REWARDED_STATE_CHANGED: 'rewarded_state_changed' },
    platform: { id: 'playgama', on: () => {} },
    analytics: { send: (name: string, data: Record<string, unknown>) => sent.push({ name, data }) },
    advertisement: {
      isRewardedSupported: opts.rewarded !== false,
      on: (_e: string, h: Say) => handlers.push(h),
      off: (_e: string, h: Say) => (handlers = handlers.filter((x) => x !== h)),
      showRewarded: () => opts.show?.((s) => [...handlers].forEach((h) => h(s))),
    },
  };
  vi.stubGlobal('window', { bridge, location: { search: '' } });
  const p = await import('./platform');
  await p.initPlatform();
  p.flushEarly();
  const ads = await import('./adSlots');
  const meta = await import('./meta');
  const daily = await import('./daily');
  const col = await import('./col');
  const garage = await import('./garageRules');
  const L = await import('./sim/ladder');
  const results = () => sent.filter((e) => e.name === 'ad_result').map((e) => e.data);
  return { p, ads, meta, daily, col, garage, L, results };
}

type Env = Awaited<ReturnType<typeof boot>>;

/** A save far enough along for every slot to have something to give. */
function saveFor(e: Env): Save {
  const save = e.meta.parseSave(null);
  save.races = 20;
  save.div = 2; // the Office Chair (rung 2) is on sale
  return save;
}

/** For each slot: what a paid ad does, and how to see it was done. */
const SLOTS = {
  daily_swap: {
    grant: (e: Env, s: Save) => e.ads.swapDaily(s, 0),
    look: (e: Env, s: Save) => e.daily.kindsOf(e.daily.dailyFor(s.daily, e.daily.today()))[0],
  },
  week_step: {
    grant: (e: Env, s: Save) => e.ads.stepTask(s, 0) !== null,
    look: (e: Env, s: Save) => e.col.colOf(s).wk.prog[0],
  },
  free_tune: {
    grant: (e: Env, s: Save) => e.ads.freeTune(s, 'top'),
    look: (_e: Env, s: Save) => s.tune.top,
  },
  test_ride: {
    grant: (e: Env, s: Save) => {
      const v = e.L.VEHICLES.findIndex((_, i) => e.garage.rideState(s, i) === 'buy');
      return e.ads.lendRide(s, v);
    },
    look: (e: Env, s: Save) => e.ads.trialRide(s),
  },
} as const;
type SlotName = keyof typeof SLOTS;
const NAMES = Object.keys(SLOTS) as SlotName[];

const pays: (say: Say) => void = (say) => (say('opened'), say('rewarded'), say('closed'));

describe('rewarded slots', () => {
  beforeEach(() => vi.unstubAllGlobals());
  afterEach(() => vi.useRealTimers());

  for (const slot of NAMES) {
    const { grant, look } = SLOTS[slot];

    it(`${slot}: no ads on this host -- the button is not drawn and nothing changes`, async () => {
      const e = await boot({ rewarded: false });
      const save = saveFor(e);
      const was = look(e, save);
      expect(e.ads.slotOpen(save, slot)).toBe(false);
      expect(await e.ads.watch(save, slot, () => grant(e, save))).toBe(false);
      expect(look(e, save)).toEqual(was);
    });

    it(`${slot}: closed before the reward -- nothing given, the cap not spent, the button still there`, async () => {
      const e = await boot({ show: (say) => (say('opened'), say('closed')) });
      const save = saveFor(e);
      const was = look(e, save);
      expect(e.ads.slotOpen(save, slot)).toBe(true);
      expect(await e.ads.watch(save, slot, () => grant(e, save))).toBe(false);
      expect(look(e, save)).toEqual(was);
      expect(e.ads.usedToday(save, slot)).toBe(0);
      expect(e.ads.slotOpen(save, slot)).toBe(true);
      expect(e.results().map((d) => d.result)).toEqual(['closed']);
    });

    it(`${slot}: an ad that fails or throws resolves false and never rejects`, async () => {
      const e = await boot({
        show: () => {
          throw new Error('no fill');
        },
      });
      const save = saveFor(e);
      const was = look(e, save);
      await expect(e.ads.watch(save, slot, () => grant(e, save))).resolves.toBe(false);
      expect(look(e, save)).toEqual(was);
      expect(e.results().map((d) => d.result)).toEqual(['failed']);
    });

    it(`${slot}: paid out -- given once, counted, and gone once the day's cap is spent`, async () => {
      const e = await boot({ show: pays });
      const save = saveFor(e);
      const was = look(e, save);
      expect(await e.ads.watch(save, slot, () => grant(e, save))).toBe(true);
      expect(look(e, save)).not.toEqual(was);
      expect(e.ads.usedToday(save, slot)).toBe(1);
      for (let n = 1; n < e.ads.CAP[slot]; n++) await e.ads.watch(save, slot, () => grant(e, save));
      expect(e.ads.slotOpen(save, slot)).toBe(false);
      expect(await e.ads.watch(save, slot, () => grant(e, save))).toBe(false);
      expect(e.ads.usedToday(save, slot)).toBe(e.ads.CAP[slot]);
    });
  }

  it('a reward with nothing left to give is not counted against the cap', async () => {
    const e = await boot({ show: pays });
    const save = saveFor(e);
    save.tune.top = 99;
    expect(await e.ads.watch(save, 'free_tune', () => e.ads.freeTune(save, 'top'))).toBe(false);
    expect(e.ads.usedToday(save, 'free_tune')).toBe(0);
  });

  it("a new day's count starts afresh", async () => {
    const e = await boot({ show: pays });
    const save = saveFor(e);
    save.mon.ads = { day: e.daily.today() - 1, n: { free_tune: 2 } };
    expect(e.ads.slotOpen(save, 'free_tune')).toBe(true);
  });

  it('the swapped challenge is a kind the day did not have, survives a reload, and a done row is refused', async () => {
    const e = await boot({ show: pays });
    const save = saveFor(e);
    const day = e.daily.today();
    const before = e.daily.kindsOf(e.daily.dailyFor(save.daily, day));
    expect(e.ads.swapDaily(save, 1)).toBe(true);
    const after = e.daily.kindsOf(save.daily);
    expect(new Set(after).size).toBe(after.length);
    expect(before).not.toContain(after[1]);
    expect(e.daily.kindsOf(e.daily.readDaily(JSON.parse(JSON.stringify(save.daily)), day))).toEqual(after);
    // junk in the saved list (a kind twice, an unknown one) falls back to the day's own
    expect(e.daily.readDaily({ ...save.daily, kinds: [after[0], after[0], after[2]] }, day).kinds).toBeUndefined();
    expect(e.daily.readDaily({ ...save.daily, kinds: ['x', after[1], after[2]] }, day).kinds).toBeUndefined();
    save.daily.prog[0] = 999;
    expect(e.ads.swapDaily(save, 0)).toBe(false);
  });

  it("the test ride is only for a ride on sale, and only the cup's next race rides it", async () => {
    const e = await boot({ show: pays });
    const save = saveFor(e);
    expect(e.ads.lendRide(save, save.garage.cur)).toBe(false);
    const locked = e.L.VEHICLES.findIndex((_, i) => e.garage.rideState(save, i) === 'locked');
    if (locked >= 0) expect(e.ads.lendRide(save, locked)).toBe(false);
    expect(SLOTS.test_ride.grant(e, save)).toBe(true);
    const { raceOpts } = await import('./raceOpts');
    expect(raceOpts(save, { chase: false, free: null, n: 0 }).vehicle).toBe(e.ads.trialRide(save));
    expect(raceOpts(save, { chase: true, free: null, n: 0 }).vehicle).toBe(save.garage.cur);
  });
});

// §3.3.155: how long the ad took to open, and how long its end screen held the player after the reward
describe('ad_result timings', () => {
  beforeEach(() => vi.unstubAllGlobals());
  afterEach(() => vi.restoreAllMocks());

  it('carries open and tail in tenths of a second, and no tail without a reward', async () => {
    let t = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => t);
    const e = await boot({
      show: (say) => {
        t += 1240;
        say('opened');
        t += 30_000;
        say('rewarded');
        t += 6_460;
        say('closed');
      },
    });
    expect(await e.p.showRewarded('double_cash')).toBe(true);
    expect(e.results()[0]).toMatchObject({ result: 'rewarded', sec: 38, open: 1.2, tail: 6.5 });
  });

  it('leaves tail out when the ad closed before its reward', async () => {
    let t = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => t);
    const e = await boot({ show: (say) => (say('opened'), (t += 4000), say('closed')) });
    expect(await e.p.showRewarded('double_cash')).toBe(false);
    expect(e.results()[0]).toMatchObject({ result: 'closed', open: 0 });
    expect(e.results()[0]).not.toHaveProperty('tail');
  });
});
