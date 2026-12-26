import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseSave, type Save } from './meta';
import {
  AWAY_DAYS,
  backRace,
  goalOn,
  visit,
  WB_CASH,
  WB_DAYS,
  WB_EVERY,
  WB_GOAL_CASH,
  WB_GOAL_PTS,
  WB_RACES,
  WB_SHOW,
} from './welcome';
import { liveOf } from './live';
import { gameNow, resetClock } from './clock';
import { dayOf } from './metrics';

// T11 (§3.3.134): the welcome back, its cooldown, and the clock moved either way.

const DAY = 86_400_000;
const MON = Date.UTC(2026, 11, 14);
const at = (races: number): Save => {
  const s = parseSave(null);
  s.races = races;
  return s;
};

// isOpen reads the real clock (colOf's default), so pin it to the tests' Monday; otherwise this
// file starts failing the day after it was written (it did on 12-15).
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(MON);
  resetClock();
});
afterEach(() => vi.useRealTimers());

describe('the welcome back', () => {
  it('gives nothing on a first visit, nor before three days away', () => {
    const s = at(20);
    expect(visit(s, MON, 1)).toBeNull();
    expect(liveOf(s, MON).vis).toBe(dayOf(MON));
    expect(visit(s, MON + (AWAY_DAYS - 1) * DAY, 1)).toBeNull();
  });

  it('gives a gift after three days away, and starts its goal', () => {
    const s = at(20);
    visit(s, MON, 1);
    const cash = s.cash;
    const show = s.show;
    const g = visit(s, MON + AWAY_DAYS * DAY, 1);
    expect(g).toEqual({ away: AWAY_DAYS, cash: WB_CASH, show: WB_SHOW, goalCash: WB_GOAL_CASH });
    expect(s.cash - cash).toBe(WB_CASH);
    expect(s.show - show).toBe(WB_SHOW);
    expect(liveOf(s, MON + AWAY_DAYS * DAY).wb).toMatchObject({ n: 0, paid: false });
    // the same day again: nothing
    expect(visit(s, MON + AWAY_DAYS * DAY + 3600_000, 1)).toBeNull();
  });

  it('gives at most one a week', () => {
    const s = at(20);
    visit(s, MON, 1);
    expect(visit(s, MON + 3 * DAY, 1)).not.toBeNull();
    expect(visit(s, MON + 6 * DAY, 1)).toBeNull(); // three more days away, but inside the week
    expect(visit(s, MON + (3 + WB_EVERY) * DAY, 1)).not.toBeNull();
  });

  it('cannot be had again by setting the clock back', () => {
    const s = at(20);
    visit(s, MON, 1);
    visit(s, MON + 10 * DAY, 1);
    expect(liveOf(s, MON).vis).toBe(dayOf(MON) + 10);
    expect(visit(s, MON + 2 * DAY, 1)).toBeNull();
    expect(liveOf(s, MON).vis).toBe(dayOf(MON) + 10);
    expect(visit(s, MON + 11 * DAY, 1)).toBeNull();
  });

  it('waits for the week to open', () => {
    const s = at(4);
    visit(s, MON, 1);
    expect(visit(s, MON + 5 * DAY, 1)).toBeNull();
  });

  it('pays its goal on the third race inside three days, once', () => {
    const s = at(20);
    visit(s, MON, 1);
    const t = MON + 3 * DAY;
    visit(s, t, 1);
    const pts = liveOf(s, t).trk.pts;
    for (let i = 1; i < WB_RACES; i++) expect(backRace(s, t + i * 1000, 1)).toBe(0);
    expect(backRace(s, t + (WB_DAYS - 1) * DAY, 1)).toBe(WB_GOAL_CASH);
    expect(liveOf(s, t).trk.pts - pts).toBe(WB_GOAL_PTS);
    expect(backRace(s, t + (WB_DAYS - 1) * DAY, 1)).toBe(0);
  });

  it('lets the goal lapse after its days', () => {
    const s = at(20);
    visit(s, MON, 1);
    const t = MON + 3 * DAY;
    visit(s, t, 1);
    backRace(s, t, 1);
    backRace(s, t, 1);
    const b = liveOf(s, t).wb;
    expect(goalOn(b, dayOf(t) + WB_DAYS)).toBe(false);
    expect(backRace(s, t + WB_DAYS * DAY, 1)).toBe(0);
  });

  it('measures days on the game clock, which holds a clock set back a few days', () => {
    const s = at(20);
    const t0 = gameNow(MON);
    visit(s, t0, 1);
    const back = gameNow(MON - 2 * DAY); // held at the day seen
    expect(dayOf(back)).toBe(dayOf(MON));
    expect(visit(s, back, 1)).toBeNull();
  });

  it('a race run before the title was seen leaves the day to the title (P05)', () => {
    const s = at(20);
    visit(s, MON, 1);
    const t = MON + 3 * DAY;
    backRace(s, t, 1);
    expect(liveOf(s, t).vis).toBe(dayOf(MON));
    expect(visit(s, t, 1)?.cash).toBe(WB_CASH);
    // who is too new for the welcome back, or was never seen, has the race note it
    for (const n of [at(2), at(20)]) {
      if (n.races === 2) liveOf(n, MON).vis = dayOf(MON);
      backRace(n, t, 1);
      expect(liveOf(n, t).vis).toBe(dayOf(t));
    }
  });
});
