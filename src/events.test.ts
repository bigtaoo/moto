import { describe, expect, it } from 'vitest';
import { parseSave, type Save } from './meta';
import {
  calendar,
  eventFree,
  eventOf,
  EV_FIRST,
  EV_GOALS,
  EV_TOP,
  liveEvent,
  nextEvent,
  RECIPES,
  settleEvent,
} from './events';
import { liveOf } from './live';
import { PTS } from './season';
import { weekOf } from './weekly';
import { MUTATORS } from './sim/fun';
import { dayOf } from './metrics';
import { isOpen, OPEN_AT } from './opens';

// T11 (§3.3.134): the timed events, a year of them, and their edges.

const DAY = 86_400_000;
const MON = Date.UTC(2026, 11, 14);
const at = (races: number): Save => {
  const s = parseSave(null);
  s.races = races;
  return s;
};
const WEAPONS = ['pan', 'bat', 'oil', 'noodle', 'chicken', 'cone', 'foam'];

describe('the event of each week', () => {
  it('runs 3 to 5 days, ends as its week ends, and never repeats the last week', () => {
    const w0 = weekOf(MON);
    const used = new Set<string>();
    for (let w = w0; w < w0 + 52; w++) {
      const e = eventOf(w);
      expect(e.days).toBeGreaterThanOrEqual(3);
      expect(e.days).toBeLessThanOrEqual(5);
      expect(e.to - e.from).toBe(e.days);
      expect(e.to).toBe(dayOf(Date.UTC(1970, 0, 5)) + 7 * w); // the next Monday
      expect(new Date(e.to * DAY).getUTCDay()).toBe(1);
      expect(weekOf(e.from * DAY)).toBe(w);
      expect(weekOf((e.to - 1) * DAY)).toBe(w);
      expect(eventOf(w + 1).recipe.id).not.toBe(e.recipe.id);
      expect(e.seed).toBeGreaterThan(0);
      expect(eventOf(w)).toEqual(e);
      used.add(e.recipe.id);
    }
    expect(used.size).toBe(RECIPES.length);
  });

  it('uses only what the race can already do', () => {
    for (const r of RECIPES) {
      expect(MUTATORS).toContain(r.mut);
      if (r.weapon) expect(WEAPONS).toContain(r.weapon);
    }
    expect(new Set(RECIPES.map((r) => r.id)).size).toBe(RECIPES.length);
  });

  it('is live from its first day to the Monday, and the next one is told in between', () => {
    const e = eventOf(weekOf(MON));
    expect(liveEvent((e.from - 1) * DAY + DAY - 1)).toBeNull();
    expect(liveEvent(e.from * DAY)?.w).toBe(e.w);
    expect(liveEvent(e.to * DAY - 1)?.w).toBe(e.w);
    expect(liveEvent(e.to * DAY)).toBeNull();
    expect(nextEvent((e.from - 1) * DAY).w).toBe(e.w);
    expect(nextEvent(e.from * DAY).w).toBe(e.w + 1);
  });

  it('draws two weeks into the calendar, the same as the events themselves', () => {
    const day = dayOf(MON);
    const cal = calendar(day, 14);
    expect(cal).toHaveLength(14);
    for (const c of cal) expect(c.ev?.w ?? null).toBe(liveEvent(c.day * DAY + 1000)?.w ?? null);
    expect(cal.filter((c) => c.ev).length).toBe(eventOf(weekOf(MON)).days + eventOf(weekOf(MON) + 1).days);
  });

  it('makes a free race with no stake and the event rules', () => {
    const s = at(20);
    const e = eventOf(weekOf(MON));
    const f = eventFree(s, e);
    expect(f.stake).toBe(0);
    expect(f.mut).toBe(e.recipe.mut);
    expect(f.ev?.seed).toBe(e.seed);
  });
});

describe('settling an event run', () => {
  it('pays the first run once, then the goals as the best passes them', () => {
    const s = at(20);
    const w = weekOf(MON);
    const cash = s.cash;
    const a = settleEvent(s, w, 500, MON, 1);
    expect(a.first).toBe(true);
    expect(a.cash).toBe(EV_FIRST);
    expect(a.goals).toEqual([]);
    expect(a.pts).toBe(PTS.event);
    const b = settleEvent(s, w, EV_GOALS[1].at, MON + 1000, 1);
    expect(b.first).toBe(false);
    expect(b.goals).toEqual([0, 1]);
    expect(b.rank).toBe(1);
    expect(b.pts).toBe(PTS.event + EV_GOALS[0].pts + EV_GOALS[1].pts);
    const c = settleEvent(s, w, EV_GOALS[1].at, MON + 2000, 1);
    expect(c.goals).toEqual([]);
    expect(s.cash - cash).toBe(EV_FIRST + EV_GOALS[0].cash);
    expect(liveOf(s, MON).ev).toMatchObject({ runs: 3, best: EV_GOALS[1].at, got: 2 });
    expect(liveOf(s, MON).ept).toBe(EV_GOALS[1].at);
  });

  it('keeps the best five on the board', () => {
    const s = at(20);
    const w = weekOf(MON);
    for (const n of [10, 50, 30, 70, 20, 60, 40]) settleEvent(s, w, n, MON, 1);
    expect(liveOf(s, MON).ev.top).toEqual([70, 60, 50, 40, 30]);
    expect(liveOf(s, MON).ev.top).toHaveLength(EV_TOP);
    expect(settleEvent(s, w, 5, MON, 1).rank).toBe(0);
  });

  it('starts a new week afresh, and a run that finishes after its week only pays its purse', () => {
    const s = at(20);
    const w = weekOf(MON);
    settleEvent(s, w, 2000, MON, 1);
    const late = settleEvent(s, w, 3000, MON + 7 * DAY, 1);
    expect(late.goals).toEqual([]);
    expect(late.cash).toBe(EV_FIRST);
    expect(liveOf(s, MON + 7 * DAY).ev).toMatchObject({ w: w + 1, runs: 0, best: 0 });
  });

  it('cannot pay a goal twice when the clock goes back', () => {
    const s = at(20);
    const w = weekOf(MON);
    settleEvent(s, w, 3000, MON + 7 * DAY, 1); // a later week was played
    const back = settleEvent(s, w, 3000, MON, 1);
    expect(back.goals).toEqual([]);
    expect(liveOf(s, MON).ev.w).toBe(w + 1); // the save keeps the later week
  });

  it('adds no track points while the track is closed, and opens after it', () => {
    expect(isOpen(at(OPEN_AT.events - 1), 'events')).toBe(false);
    expect(isOpen(at(OPEN_AT.events), 'events')).toBe(true);
    const s = at(5);
    expect(settleEvent(s, weekOf(MON), 900, MON, 1).pts).toBe(0);
    expect(liveOf(s, MON).trk.pts).toBe(0);
  });
});
