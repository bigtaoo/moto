// P05: the return page's rows, what each is worth, and that each is paid once: the next day, days later, with the
// clock moved, over a midnight, and for players who have not opened everything.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { backPlan, cashIn, cashNext, type LabBack, labMayTell, newDay, nextPlan, tomorrowAt, worth } from './back';
import { type LabTakes, noteDay, takeBack, takeTwice } from './backTake';
import { gameNow, resetClock } from './clock';
import { allRules } from './lab/testRules';
import { coreOf } from './lab/core/state';
import { closeWeek, labBack, takeIdle } from './lab/lobby/back';
import { finish } from './lab/league/rules';
import { leagueOf } from './lab/league/state';
import { parseSave, type Save } from './meta';
import { dayOf } from './metrics';
import { visit as streakVisit } from './rewards';
import { countDay, tmrMult } from './tomorrow';
import { weekOf } from './weekly';
import { WB_CASH, WB_SHOW } from './welcome';

const events: [string, Record<string, unknown>][] = [];
vi.mock('./funnel', async (real) => ({
  ...(await real<typeof import('./funnel')>()),
  event: (n: string, p: Record<string, unknown>) => events.push([n, p]),
}));

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** A Thursday, at noon. */
const T = Date.UTC(2026, 11, 24, 12);
const LAB: LabTakes = { takeIdle, closeWeek };

/** A player with `races` behind them who has raced at `now` and leaves. */
function left(races: number, now = T, part: Record<string, unknown> = {}): Save {
  vi.setSystemTime(now);
  resetClock();
  const s = parseSave(
    JSON.stringify({ v: 7, races, played: races, cash: 1000, lab: { core: { played: 0 }, ...part } }),
  );
  streakVisit(s.streak, dayOf(now), 1, true);
  s.live.vis = dayOf(now);
  countDay(s.tmr, s.streak, dayOf(now), tmrMult(s));
  return s;
}
const SPONSOR = { sponsor: { at: T } };
/** The launch at `now`: the clock, and the streak it pays before the title. */
function launch(s: Save, now: number): Save {
  vi.setSystemTime(now);
  resetClock();
  s.cash += streakVisit(s.streak, dayOf(gameNow()), tmrMult(s), true);
  return s;
}
const open = (s: Save, now = gameNow(), l: LabBack | null = labMayTell(s) ? labBack(s, now) : null) =>
  backPlan(s, now, l);
const again = (s: Save): Save => parseSave(JSON.stringify(s));

beforeEach(async () => {
  events.length = 0;
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(T);
  resetClock();
  await allRules();
});
afterEach(() => {
  vi.useRealTimers();
  resetClock();
});

describe('the next day', () => {
  it('lists the gift, the purse, the streak and the new challenges, and pays the sum it shows', () => {
    const s = left(30, T, SPONSOR);
    const gc = s.tmr.gc;
    launch(s, T + DAY);
    const p = open(s);
    expect(p).toMatchObject({ away: 1, gift: gc, back: null, week: null, on: null });
    expect(p.purse).toMatchObject({ full: true, twice: true });
    expect(p.streak).toEqual({ n: 2, pay: s.streak.pay });
    expect(p.daily?.n).toBe(3);
    expect(cashIn(p)).toBe(gc + (p.purse?.cash ?? 0));
    const cash = s.cash;
    const took = takeBack(s, p, true, LAB);
    expect(took).toMatchObject({ gift: gc, idle: p.purse?.cash, back: 0, show: 0, week: null });
    expect(s.cash - cash).toBe(cashIn(p));
    expect(events.map(([n]) => n)).toEqual(['gift_take', 'idle_take', 'back_take']);
  });

  it('pays once: a second tap, a reload and another launch find nothing', () => {
    const s = launch(left(30, T, SPONSOR), T + DAY);
    const p = open(s);
    takeBack(s, p, true, LAB);
    const cash = s.cash;
    expect(takeBack(s, p, true, LAB)).toEqual({ gift: 0, back: 0, show: 0, idle: 0, week: null });
    expect(s.cash).toBe(cash);
    const r = again(s);
    expect(newDay(r, gameNow())).toBe(false);
    expect(worth(open(r))).toBe(false);
    launch(r, T + DAY + 3 * HOUR);
    expect(worth(open(r))).toBe(false);
  });

  it('pays nothing by being looked at, and a reload before the tap brings the page back as it was', () => {
    const s = launch(left(30, T, SPONSOR), T + DAY);
    const was = JSON.stringify([s.cash, s.show, s.tmr, s.live, s.lab.sponsor]);
    const p = open(s);
    expect(JSON.stringify([s.cash, s.show, s.tmr, s.live, s.lab.sponsor])).toBe(was);
    expect(newDay(again(s), gameNow())).toBe(true);
    expect(open(again(s))).toEqual(p);
  });

  it('closed without the button: the gift is paid, for it is gone tomorrow, and the purse waits in its department', () => {
    const s = launch(left(30, T, SPONSOR), T + DAY);
    const p = open(s);
    const cash = s.cash;
    expect(takeBack(s, p, false, LAB)).toMatchObject({ gift: p.gift, idle: 0 });
    expect(s.cash - cash).toBe(p.gift);
    expect(labBack(s, gameNow()).purse?.cash).toBe(p.purse?.cash);
    expect(worth(open(s))).toBe(false); // once a day
  });

  it('a purse doubled by its ad is not paid again by the button', () => {
    const s = launch(left(30, T, SPONSOR), T + DAY);
    const p = open(s);
    const one = p.purse?.cash ?? 0;
    const cash = s.cash;
    expect(takeTwice(s, p, LAB)).toBe(2 * one);
    expect(takeTwice(s, p, LAB)).toBe(0);
    expect(cashIn(p)).toBe(p.gift);
    takeBack(s, p, true, LAB);
    expect(s.cash - cash).toBe(2 * one + p.gift);
  });

  it('a page left open over midnight still pays the gift, and what the purse showed', () => {
    const s = launch(left(30, T, SPONSOR), T + DAY);
    const p = open(s);
    const cash = s.cash;
    vi.setSystemTime(T + 2 * DAY);
    takeBack(s, p, true, LAB);
    expect(s.cash - cash).toBe(cashIn(p));
    // and the hours since go on filling it
    expect(labBack(s, gameNow()).purse?.full).toBe(true);
  });
});

describe('who sees what', () => {
  it('a player before the sponsors has the gift alone, and asks for no lab', () => {
    const s = launch(left(2), T + DAY);
    expect(labMayTell(s)).toBe(false);
    const p = open(s);
    expect(p).toMatchObject({ purse: null, week: null, on: null, back: null });
    expect(p.gift).toBeGreaterThan(0);
    expect(worth(p)).toBe(true);
  });

  it('the streak and the challenges alone open nothing', () => {
    const s = launch(left(2), T + DAY);
    s.tmr.g = s.tmr.gc = 0;
    const p = open(s);
    expect(p.streak?.pay).toBeGreaterThan(0);
    expect(p.daily?.n).toBe(3);
    expect(worth(p)).toBe(false);
    noteDay(s, p.now, p.day);
    expect(newDay(s, gameNow())).toBe(false);
  });

  it('a lab that did not come leaves its rows out and its money where it was', () => {
    const s = launch(left(30, T, SPONSOR), T + DAY);
    const p = open(s, gameNow(), null);
    expect(p.purse).toBeNull();
    const cash = s.cash;
    takeBack(s, p, true, null);
    expect(s.cash - cash).toBe(p.gift);
    expect(labBack(s, gameNow()).purse?.full).toBe(true);
  });

  it('nothing for a career that has never seen the title since this came in', () => {
    const s = left(30, T, SPONSOR);
    s.live = {};
    s.tmr.g = s.tmr.gc = 0;
    launch(s, T + DAY);
    expect(open(s).away).toBe(0);
    expect(worth(open(s))).toBe(false);
  });
});

describe('days later', () => {
  it('the welcome back takes the gift’s place, which has gone stale', () => {
    const s = launch(left(30, T, SPONSOR), T + 4 * DAY);
    const p = open(s);
    const mult = tmrMult(s);
    expect(p).toMatchObject({
      away: 4,
      gift: 0,
      back: { cash: Math.round((WB_CASH * mult) / 10) * 10, show: WB_SHOW },
    });
    const [cash, show] = [s.cash, s.show];
    takeBack(s, p, true, LAB);
    expect(s.cash - cash).toBe(cashIn(p));
    expect(s.show - show).toBe(WB_SHOW);
    expect(s.live.wb).toMatchObject({ n: 0, paid: false });
    expect(s.tmr.g).toBe(0);
    expect(events.map(([n]) => n)).toEqual(['gift_lost', 'welcome_back', 'idle_take', 'back_take']);
  });

  it('two days later there is no gift and no welcome back, and the purse is still worth a page', () => {
    const p = open(launch(left(30, T, SPONSOR), T + 2 * DAY));
    expect(p).toMatchObject({ away: 2, gift: 0, back: null, streak: { n: 1 } });
    expect(worth(p)).toBe(true);
  });
});

describe('the clock moved', () => {
  it('back: nothing to take, on the page or by a page that was open', () => {
    const s = launch(left(30, T, SPONSOR), T + DAY);
    takeBack(s, open(s), true, LAB);
    const cash = s.cash;
    vi.setSystemTime(T - 3 * DAY);
    resetClock();
    expect(newDay(s, gameNow())).toBe(false);
    expect(worth(open(s))).toBe(false);
    takeBack(s, open(s), true, LAB);
    expect(s.cash).toBe(cash);
  });

  it('forward and back again: the days between pay once', () => {
    const s = launch(left(30, T, SPONSOR), T + 9 * DAY);
    takeBack(s, open(s), true, LAB);
    const cash = s.cash;
    vi.setSystemTime(T + DAY);
    resetClock();
    expect(worth(open(s))).toBe(false);
    takeBack(s, open(s), true, LAB);
    vi.setSystemTime(T + 9 * DAY);
    resetClock();
    expect(worth(open(s))).toBe(false);
    expect(s.cash).toBe(cash);
  });
});

describe('the league’s week', () => {
  const racer = (now = T): Save => {
    const s = left(60, now, { sponsor: { at: now }, league: {} });
    for (let i = 0; i < 10; i++) finish(s, { w: weekOf(now), div: 0, place: 1, pts: 400, now });
    return s;
  };

  it('running: where the player stands, to be read only', () => {
    const p = open(launch(racer(), T + DAY));
    expect(p.week).toBeNull();
    expect(p.on).toMatchObject({ over: false, w: weekOf(T) });
    expect(p.on?.place).toBeGreaterThan(0);
  });

  it('finished: the place and the prize on the page are what the button gives, once', () => {
    const s = launch(racer(), T + 4 * DAY); // Monday
    const p = open(s);
    expect(p.week).toMatchObject({ over: true, w: weekOf(T) });
    const n = (): number => Object.values(coreOf(s).boxes).reduce((a, b) => a + b, 0);
    const want = Object.values(p.week?.boxes ?? {}).reduce((a, b) => a + b, 0);
    expect(want).toBeGreaterThan(0);
    const had = n();
    const g = leagueOf(s).g;
    const { week } = takeBack(s, p, true, LAB);
    expect(week).toMatchObject({ place: p.week?.place, move: p.week?.move });
    expect(week?.gear.length).toBe(p.week?.gear);
    expect(n() - had).toBe(want);
    expect(leagueOf(s).g).toBe(g + (p.week?.move ?? 0));
    expect(takeBack(s, p, true, LAB).week).toBeNull();
    expect(n() - had).toBe(want);
  });

  it('finished and not taken: it is still the league’s to pay', () => {
    const s = launch(racer(), T + 4 * DAY);
    takeBack(s, open(s), false, LAB);
    expect(closeWeek(s)?.place).toBeGreaterThan(0);
  });
});

describe('what tomorrow has', () => {
  it('is what the page has the next day', () => {
    const s = left(30, T, SPONSOR);
    const n = nextPlan(s, T, labBack(s, tomorrowAt(T)));
    launch(s, T + DAY);
    const p = open(s);
    expect(n.gift).toBe(p.gift);
    expect(n.streak).toEqual(p.streak);
    expect(n.daily).toEqual(p.daily);
    expect(n.purse).toEqual(p.purse);
    expect(cashNext(n)).toBe(cashIn(p) + (p.streak?.pay ?? 0));
  });

  it('reads only: the streak and the save stay as they are', () => {
    const s = left(60, T, { sponsor: { at: T }, league: {} });
    const was = JSON.stringify([s.streak, s.tmr, s.cash, s.live]);
    nextPlan(s, T, labBack(s, tomorrowAt(T)));
    expect(JSON.stringify([s.streak, s.tmr, s.cash, s.live])).toBe(was);
  });

  it('says that the league’s week is over by then', () => {
    const SUN = T + 3 * DAY;
    const s = left(60, SUN, { league: {} });
    finish(s, { w: weekOf(SUN), div: 0, place: 1, pts: 400, now: SUN });
    expect(nextPlan(s, SUN, labBack(s, tomorrowAt(SUN))).week?.over).toBe(true);
    expect(nextPlan(s, SUN, labBack(s, SUN)).week?.over).toBe(false);
  });
});
