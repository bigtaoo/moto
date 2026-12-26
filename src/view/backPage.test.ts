// P05: the return page as it stands on the screen: its rows, its button, every way out of it, and the look ahead.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextPlan, tomorrowAt } from '../back';
import { primeClock, resetClock } from '../clock';
import { money } from '../i18n';
import { loadLate, tl } from '../i18n/late';
import { labBack } from '../lab/lobby/back';
import { parseSave, type Save } from '../meta';
import { dayOf } from '../metrics';
import { visit as streakVisit } from '../rewards';
import { countDay, tmrMult } from '../tomorrow';
import { WB_DAYS, WB_RACES, WB_SHOW } from '../welcome';
import * as backRows from './lab/backRows';

interface Btn {
  onclick: (() => void) | null;
}
let shown: { title: string; body: { innerHTML: string }; closed: number; el: Record<string, unknown> }[] = [];
let btns: Record<string, Btn> = {};
const events: string[] = [];
let ad = true;

vi.mock('./subpage', () => ({
  openPage: (_app: unknown, title: string, html: string) => {
    const body = { innerHTML: html };
    btns = { '.wbtake': { onclick: null }, '.back': { onclick: null }, '.bktwice': { onclick: null } };
    const el = {
      classList: { add: () => {} },
      onclick: null,
      get isConnected() {
        return shown.includes(page) && page.closed === 0;
      },
      querySelectorAll: () => [],
      querySelector: (s: string) =>
        s === '.pbody' ? body : s === '.bktwice' && !body.innerHTML.includes('bktwice') ? null : (btns[s] ?? null),
    };
    const page = { title, body, closed: 0, el: el as Record<string, unknown> };
    shown.push(page);
    return { el, close: () => page.closed++ };
  },
}));
vi.mock('../funnel', async (real) => ({
  ...(await real<typeof import('../funnel')>()),
  event: (n: string) => events.push(n),
}));
vi.mock('../platform', async (real) => ({
  ...(await real<typeof import('../platform')>()),
  rewardedReady: () => ad,
  showRewarded: async () => true,
}));
vi.mock('../cues', () => ({ cue: () => {} }));
const lazy = vi.hoisted(() => ({ asked: [] as string[], fail: false }));
vi.mock('../lazy', async (real) => ({
  ...(await real<typeof import('../lazy')>()),
  load: async (name: string, imp: () => Promise<unknown>) => {
    lazy.asked.push(name);
    return lazy.fail ? null : imp();
  },
}));

const { ahead, back, backHtml, nextHtml } = await import('./backPage');
await loadLate();
await backRows.ready();

const DAY = 86_400_000;
const T = Date.UTC(2026, 11, 24, 12);
const app = {} as HTMLElement;
const yes = (): boolean => true;

/** A player who raced on the 24th and comes back `days` later. */
function came(races: number, days = 1): Save {
  vi.setSystemTime(T);
  resetClock();
  const s = parseSave(
    JSON.stringify({ v: 7, races, cash: 1000, lab: { core: { played: 0 }, sponsor: { at: T }, league: {} } }),
  );
  streakVisit(s.streak, dayOf(T), 1, true);
  s.live.vis = dayOf(T);
  countDay(s.tmr, s.streak, dayOf(T), tmrMult(s));
  vi.setSystemTime(T + days * DAY);
  resetClock();
  streakVisit(s.streak, dayOf(T + days * DAY), tmrMult(s), true);
  return s;
}
const settle = () => vi.waitFor(() => expect(shown.length).toBeGreaterThan(0));

beforeEach(() => {
  shown = [];
  events.length = 0;
  lazy.asked.length = 0;
  lazy.fail = false;
  ad = true;
  vi.useFakeTimers({ toFake: ['Date'] });
});
afterEach(() => {
  vi.useRealTimers();
  resetClock();
});

describe('the return page', () => {
  it('one page, with what there is to take over the button and the day’s news under it', async () => {
    const s = came(30);
    const gift = s.tmr.gc;
    const done = back(s, app, () => {}, yes);
    await settle();
    expect(shown).toHaveLength(1);
    expect(shown[0]?.title).toBe(tl('wbTitle'));
    const [over, under] = (shown[0]?.body.innerHTML ?? '').split('wbtake');
    expect(over).toContain(tl('giftTitle'));
    expect(over).toContain(money(gift));
    expect(over).toContain('bkidle');
    expect(under).toContain(tl('bkAll'));
    expect(under).toContain(tl('bkDaily'));
    expect(under).toContain(tl('giftStreak', { n: 2 }));
    expect(under).toContain(tl('giftNext'));
    btns['.wbtake']?.onclick?.();
    await done;
    expect(shown[0]?.closed).toBe(1);
  });

  it('the button twice, then the title drawn again: paid once, opened once', async () => {
    const s = came(30);
    const redraw = vi.fn();
    const done = back(s, app, redraw, yes);
    void back(s, app, redraw, yes); // the title was drawn again while the rows came
    await settle();
    const take = btns['.wbtake']?.onclick;
    const was = s.cash;
    take?.();
    const cash = s.cash;
    expect(cash).toBeGreaterThan(was);
    take?.();
    await done;
    await back(s, app, redraw, yes);
    expect(s.cash).toBe(cash);
    expect(shown).toHaveLength(1);
    expect(redraw).toHaveBeenCalledTimes(1);
  });

  it.each(['the way out', 'the backdrop'])('%s pays the gift and leaves the purse in its department', async (how) => {
    const s = came(30);
    const [was, gift] = [s.cash, s.tmr.gc];
    const done = back(s, app, () => {}, yes);
    await settle();
    const el = shown[0]?.el as { onclick: (e: unknown) => void };
    if (how === 'the backdrop') el.onclick({ target: el });
    else btns['.back']?.onclick?.();
    await done;
    expect(s.cash - was).toBe(gift);
    expect(labBack(s, T + DAY).purse?.full).toBe(true);
  });

  it('the purse’s ad doubles it on the page, and the button then gives the rest', async () => {
    const s = came(30);
    const [was, gift, purse] = [s.cash, s.tmr.gc, labBack(s, T + DAY).purse?.cash ?? 0];
    const done = back(s, app, () => {}, yes);
    await settle();
    btns['.bktwice']?.onclick?.();
    await vi.waitFor(() => expect(shown[0]?.body.innerHTML).toContain('bkidle got'));
    expect(s.cash - was).toBe(2 * purse);
    expect(shown[0]?.body.innerHTML).toContain(money(2 * purse));
    btns['.wbtake']?.onclick?.();
    await done;
    expect(s.cash - was).toBe(2 * purse + gift);
  });

  it('no ad to be had: the row has no button for one', async () => {
    ad = false;
    const s = came(30);
    void back(s, app, () => {}, yes);
    await settle();
    expect(shown[0]?.body.innerHTML).not.toContain('bktwice');
    btns['.back']?.onclick?.();
  });

  it('days later: one page with the welcome back in it, and its goal under the button', async () => {
    const s = came(30, 4);
    void back(s, app, () => {}, yes);
    await settle();
    const html = shown[0]?.body.innerHTML ?? '';
    expect(html).toContain(tl('wbAway', { n: 4 }));
    expect(html).toContain(`+${money(WB_SHOW)} ${tl('showCash')}`);
    expect(html.split('wbtake')[1]).toContain(tl('wbGoalLine', { n: WB_RACES, d: WB_DAYS }));
    btns['.wbtake']?.onclick?.();
    expect(shown).toHaveLength(1);
  });

  it('a player before the sponsors: no lab is asked for', async () => {
    const s = came(2);
    void back(s, app, () => {}, yes);
    await settle();
    expect(lazy.asked).toEqual([]);
    expect(shown[0]?.body.innerHTML).not.toContain('bkidle');
    btns['.wbtake']?.onclick?.();
  });

  it('the lab did not come: the gift alone, and the purse is still there', async () => {
    lazy.fail = true;
    const s = came(30);
    void back(s, app, () => {}, yes);
    await settle();
    expect(shown[0]?.body.innerHTML).not.toContain('bkidle');
    btns['.wbtake']?.onclick?.();
    expect(labBack(s, T + DAY).purse?.full).toBe(true);
  });

  it('the player left for a race meanwhile: no page, and the next title asks again', async () => {
    const s = came(30);
    await back(
      s,
      app,
      () => {},
      () => false,
    );
    expect(shown).toHaveLength(0);
    void back(s, app, () => {}, yes);
    await settle();
    btns['.back']?.onclick?.();
  });

  it('taken away by a race that starts, with nothing pressed: nothing paid, and the next title opens it again', async () => {
    const s = came(30);
    const was = s.cash;
    await back(s, app, () => {}, yes);
    shown = []; // src/app/overScreens.ts removes every page
    await back(s, app, () => {}, yes);
    expect(shown).toHaveLength(1);
    expect(s.cash).toBe(was);
  });

  it('nothing to take: no page, and the day is noted', async () => {
    const s = came(2);
    s.tmr.g = s.tmr.gc = 0;
    await back(s, app, () => {}, yes);
    expect(shown).toHaveLength(0);
    expect(s.live.vis).toBe(dayOf(T + DAY));
  });
});

describe('the look ahead', () => {
  it('has the same rows and nothing to press, and says when', async () => {
    const s = came(30);
    s.tmr.g = s.tmr.gc = 0; // yesterday's gift was taken on the way in
    countDay(s.tmr, s.streak, dayOf(T + DAY), tmrMult(s)); // the day's races are run: that is when the line is there
    await ahead(s, app, yes);
    expect(shown[0]?.title).toBe(tl('tmrLook'));
    const html = shown[0]?.body.innerHTML ?? '';
    for (const k of ['tmrGift', 'bkDaily'] as const) expect(html).toContain(tl(k));
    expect(html).toContain('bkidle');
    expect(html).not.toContain('<button');
    expect(events).toEqual(['tmr_open']);
  });

  it('says why nothing turns over while the clock is held (X04)', () => {
    vi.useRealTimers();
    const s = parseSave(JSON.stringify({ v: 7, races: 9 }));
    const now = Date.now();
    const p = nextPlan(s, now, labBack(s, tomorrowAt(now)));
    expect(nextHtml(s, p, null)).not.toContain(tl('dayHeldWhy'));
    primeClock(Math.floor(now / DAY) - 3, 0);
    expect(nextHtml(s, p, null)).toContain(tl('dayHeldWhy'));
  });

  it('the page’s button is a plain way on once nothing is left to take', () => {
    const s = came(2);
    const p = {
      now: T,
      day: 0,
      away: 1,
      gift: 0,
      back: null,
      purse: null,
      week: null,
      on: null,
      streak: null,
      daily: null,
      next: 100,
    };
    expect(backHtml(s, p, null)).toContain(tl('wbTake'));
  });
});
