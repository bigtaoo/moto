// §3.3.213: the lab's ads, asked for one way: what is granted, what is counted against the day's cap, and when neither.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { adsToday, countAd, LAB_AD_CAP } from '../../adCap';
import { loadWords } from '../../i18n/lab';
import { parseSave } from '../../meta';

const h = vi.hoisted(() => ({
  ready: true,
  events: [] as unknown[],
  ad: (): Promise<boolean> => Promise.resolve(true),
}));
vi.mock('../../funnel', () => ({ event: (n: string, d: unknown) => h.events.push([n, d]) }));
vi.mock('../../platform', () => ({ rewardedReady: () => h.ready, showRewarded: () => h.ad() }));
const { adOpen, noAd, offer, watch } = await import('./labAd');

beforeEach(() => {
  h.ready = true;
  h.ad = () => Promise.resolve(true);
});

describe('an ad of the lab', () => {
  it('has a button while one is ready and the day’s cap is not spent', () => {
    const s = parseSave(null);
    expect(adOpen(s, 'box_all')).toBe(true);
    h.ready = false;
    expect(adOpen(s, 'box_all')).toBe(false);
    h.ready = true;
    for (let i = 0; i < LAB_AD_CAP.box_all; i++) countAd(s, 'box_all');
    expect([adOpen(s, 'box_all'), adOpen(s, 'market_draw')]).toEqual([false, true]);
  });

  it('is told as offered once a session, each slot by itself', () => {
    for (const slot of ['box_all', 'box_all', 'idle_double', 'box_all'] as const) offer(slot);
    expect(h.events).toEqual([
      ['ad_offer', { placement: 'box_all' }],
      ['ad_offer', { placement: 'idle_double' }],
    ]);
  });

  it('is counted once it paid and what it was for was given, with the buttons dead meanwhile', async () => {
    const s = parseSave(null);
    const buttons = [{ disabled: false }, { disabled: false }];
    const grant = vi.fn(() => true);
    const over = watch(s, 'box_all', { querySelectorAll: () => buttons } as unknown as ParentNode, grant);
    expect([buttons.map((b) => b.disabled), grant.mock.calls.length]).toEqual([[true, true], 0]);
    expect([await over, grant.mock.calls.length, adsToday(s, 'box_all')]).toEqual([true, 1, 1]);
  });

  it('gives and counts nothing if it did not play, or did not to the end', async () => {
    const s = parseSave(null);
    const grant = vi.fn(() => true);
    for (const ad of [() => Promise.reject(new Error('no')), () => Promise.resolve(false)]) {
      h.ad = ad;
      expect(await watch(s, 'box_all', null, grant)).toBe(false);
    }
    expect([grant.mock.calls.length, adsToday(s, 'box_all')]).toEqual([0, 0]);
  });

  it('says beside its button that it did not play, once, and gives the buttons back (§3.3.217)', async () => {
    await loadWords('core');
    const s = parseSave(null);
    const buttons = [{ disabled: false }, { disabled: true }];
    h.ad = () => Promise.resolve(false);
    await watch(s, 'market_draw', { querySelectorAll: () => buttons } as unknown as ParentNode, () => true);
    expect(buttons.map((b) => b.disabled)).toEqual([false, true]);
    expect(noAd('box_all')).toBe('');
    expect(noAd('market_draw')).toMatch(/role="status">[^<]+</);
    expect(noAd('market_draw')).toBe('');
    h.ad = () => Promise.resolve(true);
    await watch(s, 'market_draw', null, () => true);
    expect(noAd('market_draw')).toBe('');
  });

  it('is not counted when there was nothing left to give, nor paid past the cap by a second one', async () => {
    const s = parseSave(null);
    expect(await watch(s, 'market_draw', null, () => false)).toBe(false);
    expect(adsToday(s, 'market_draw')).toBe(0);
    const both = [watch(s, 'market_draw', null, () => true), watch(s, 'market_draw', null, () => true)];
    expect(await Promise.all(both)).toEqual([true, false]);
    expect(adsToday(s, 'market_draw')).toBe(1);
  });
});
