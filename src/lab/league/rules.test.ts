// G20: a league's week from the first race to its prize: paid once wherever the clock goes, however long the player
// was away, and whatever the save looks like.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseSave, type Save } from '../../meta';
import { LEAGUE_PAINTS, owns } from '../../wardrobe';
import { weekEnd, weekOf } from '../../weekly';
import type { LabSave } from '../core/dept';
import { coreOf } from '../core/state';
import { bestSum, fieldOf, ptsAt } from './field';
import * as R from './rules';
import { leagueOf } from './state';
import { FIELD, GROUPS, KEEP, TOP_GROUP } from './table';

const events: [string, Record<string, unknown>][] = [];
vi.mock('../../funnel', async (real) => ({
  ...(await real<typeof import('../../funnel')>()),
  event: (n: string, p: Record<string, unknown>) => events.push([n, p]),
}));

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 24, 12);
const W = weekOf(NOW);
const make = (league: unknown = {}): Save =>
  parseSave(JSON.stringify({ v: 7, races: 60, cash: 1000, lab: { league } }));
const again = (s: Save): Save => parseSave(JSON.stringify(s));
const race = (s: Save, pts: number, now = NOW, place = 1, w = weekOf(now)) =>
  R.finish(s, { w, div: 0, place, pts, now });
/** What a save holds that a prize could add to. */
const holds = (s: Save) => JSON.stringify([s.cash, coreOf(s).boxes, coreOf(s).gear, leagueOf(s).g]);
const week = (s: Save, pts: number, now = NOW): void => {
  for (let i = 0; i < KEEP; i++) race(s, pts, now);
};

beforeEach(() => {
  events.length = 0;
});

describe('a race', () => {
  it('counts among the best ten only', () => {
    const s = make();
    for (let i = 1; i <= KEEP; i++) expect(race(s, i * 100).counts).toBe(true);
    expect(race(s, 100).counts).toBe(false);
    expect(leagueOf(s).top).toEqual([1000, 900, 800, 700, 600, 500, 400, 300, 200, 100]);
    expect(race(s, 550).counts).toBe(true);
    expect(leagueOf(s).top).toHaveLength(KEEP);
    expect(bestSum(leagueOf(s).top)).toBe(5950);
    expect(leagueOf(s).n).toBe(12);
  });

  it('pays its place, more in a better group, and says where the player went', () => {
    const s = make();
    const d = race(s, 90_000);
    expect(d).toMatchObject({ place: 1, was: 0, is: 1, counts: true });
    expect(s.cash).toBe(1000 + d.cash);
    expect(R.racePay(0, 0, 1)).toBe(d.cash);
    for (const g of GROUPS.keys()) if (g) expect(R.racePay(g, 0, 1)).toBeGreaterThan(R.racePay(g - 1, 0, 1));
    expect(R.racePay(0, 0, 99)).toBe(0);
    expect(race(s, 0).was).toBe(1);
    expect(race(s, Number.NaN).pts).toBe(0);
  });
});

describe('the board', () => {
  it('has twenty lines in order with the player among them, last before the first race', () => {
    const s = make();
    R.turn(s, NOW);
    const lines = R.board(leagueOf(s), NOW);
    expect(lines.map((l) => l.place)).toEqual(Array.from({ length: FIELD }, (_, i) => i + 1));
    expect(lines[FIELD - 1].dummy).toBeNull();
    expect(R.placeOf(leagueOf(s), NOW)).toBe(0);
    expect(lines.filter((l) => l.foe)).toHaveLength(7);
    race(s, 90_000);
    expect(R.board(leagueOf(s), NOW)[0].dummy).toBeNull();
    // level on points with a dummy, the player is ahead
    const d = fieldOf(W, 0)[9];
    const p = { w: W, g: 0, n: 1, top: [ptsAt(d, W, NOW)] };
    const mine = R.placeOf(p, NOW);
    expect(R.board(p, NOW)[mine].pts).toBeLessThanOrEqual(p.top[0]);
  });
});

describe('a week turned over', () => {
  it('pays its place once, moves the group and gives the paint', () => {
    const s = make();
    week(s, 90_000);
    const before = holds(s);
    const last = R.turn(s, weekEnd(W));
    expect(last).toMatchObject({ w: W, g: 0, place: 1, move: 1, paint: true });
    expect(coreOf(s).boxes.iron).toBe(2);
    expect(coreOf(s).gear).toHaveLength(3);
    expect(owns(s, { k: 'paint', i: LEAGUE_PAINTS[0] })).toBe(true);
    s.paint.owned.push(...LEAGUE_PAINTS.slice(1));
    expect(LEAGUE_PAINTS.every((i) => owns(again(s), { k: 'paint', i }))).toBe(true);
    expect(leagueOf(s)).toMatchObject({ w: W + 1, g: 1, top: [], n: 0 });
    expect(holds(s)).not.toBe(before);
    expect(events).toEqual([['league_week', { w: W, g: 0, place: 1, pts: 900_000, n: KEEP, move: 1 }]]);
    const paid = holds(s);
    expect(R.turn(s, weekEnd(W))).toBeNull();
    expect(holds(again(s))).toBe(paid);
  });

  it('never pays a week again, wherever the clock goes', () => {
    let s = make();
    week(s, 90_000);
    R.turn(s, weekEnd(W));
    const paid = holds(s);
    for (const now of [NOW, weekEnd(W), NOW - 30 * DAY, NOW + 400 * DAY, NOW, weekEnd(W) + DAY]) {
      expect(R.turn(s, now)).toBeNull();
      s = again(s);
    }
    expect(holds(s)).toBe(paid);
    // ridden again with the clock put back: the races pay, the week does not
    R.turn(s, NOW);
    race(s, 90_000);
    const boxes = JSON.stringify([coreOf(s).boxes, coreOf(s).gear]);
    expect(R.turn(s, weekEnd(W) + 1)).toBeNull();
    expect(JSON.stringify([coreOf(s).boxes, coreOf(s).gear])).toBe(boxes);
    expect(events).toHaveLength(1);
  });

  it('does not close a week from a clock put back', () => {
    const s = make();
    week(s, 90_000);
    expect(R.turn(s, NOW - 9 * DAY)).toBeNull();
    expect(events).toHaveLength(0);
    expect(leagueOf(s)).toMatchObject({ g: 0, w: W - 1, top: [] });
  });

  it('pays the week left behind once after one or ten weeks away, and nothing for those slept through', () => {
    for (const away of [1, 2, 10]) {
      events.length = 0;
      const s = make();
      week(s, 90_000);
      expect(R.turn(s, NOW + away * 7 * DAY)?.w).toBe(W);
      expect(leagueOf(s)).toMatchObject({ g: 1, w: W + away });
      expect(R.turn(s, NOW + (away + 10) * 7 * DAY)).toBeNull();
      expect(leagueOf(s).g).toBe(1);
      expect(events).toHaveLength(1);
    }
  });

  it('does not take a group from anyone who did not ride', () => {
    const s = make({ w: W, g: 5, top: [], n: 0 });
    const before = holds(s);
    expect(R.turn(s, weekEnd(W))).toBeNull();
    expect(holds(s)).toBe(before);
  });

  it('takes the last five down from rubber on, keeps the first of the top group, and gives the last a paper crate', () => {
    for (const [g, to] of [
      [2, 2],
      [3, 2],
    ]) {
      const s = make({ w: W, g, top: [1], n: 1 });
      expect(R.turn(s, weekEnd(W))).toMatchObject({ place: FIELD, paint: false, gear: [] });
      expect(leagueOf(s).g).toBe(to);
      expect(coreOf(s).boxes).toMatchObject({ paper: 1 });
    }
    const s = make({ w: W, g: TOP_GROUP, top: [900_000], n: 1 });
    expect(R.turn(s, weekEnd(W))).toMatchObject({ place: 1, move: 0, paint: true });
    expect(leagueOf(s).g).toBe(TOP_GROUP);
  });

  it('gives a paint the player has no second time', () => {
    const s = make({ w: W, g: 3, top: [900_000], n: 1 });
    R.turn(s, weekEnd(W));
    Object.assign(leagueOf(s), { g: 3, top: [900_000], n: 1 });
    expect(R.turn(s, weekEnd(W + 1))).toMatchObject({ paint: false });
  });

  it('closes at a race that ends after midnight, and the race counts for the week it set out in (§3.3.205)', () => {
    const s = make();
    race(s, 500);
    const done = race(s, 90_000, weekEnd(W) + 1000, 1, W);
    expect(done).toMatchObject({ counts: true });
    expect(done.is).toBeGreaterThan(0);
    expect(leagueOf(s)).toMatchObject({ w: W + 1, top: [], n: 0, last: { w: W, pts: 90_500 } });
    expect(events).toHaveLength(1);
  });

  it('pays a race of a week settled behind its back, and counts it for neither week', () => {
    const s = make();
    week(s, 90_000);
    race(s, 500, weekEnd(W) + 1000);
    const { cash } = s;
    const done = race(s, 800, weekEnd(W) + 2000, 1, W);
    expect(done).toMatchObject({ counts: false });
    expect(s.cash).toBe(cash + done.cash);
    expect(leagueOf(s)).toMatchObject({ w: W + 1, top: [500], n: 1 });
  });
});

describe('a broken save', () => {
  it('costs the broken field only', () => {
    for (const bad of [null, 7, 'x', [], { w: 'x', g: 99, top: 'x', n: -1, last: 3, paid: {} }]) {
      const s = make(bad);
      expect(leagueOf(s)).toMatchObject({ w: 0, g: 0, top: [], n: 0, last: null, paid: [] });
      expect(R.turn(s, NOW)).toBeNull();
      expect(race(s, 100).is).toBeGreaterThan(0);
    }
    const s = make({ w: W, g: 4, top: [5, 'x', null, 900, -3], n: 'x', last: { w: 1 }, paid: [1, 'x', 2] });
    expect(leagueOf(s)).toMatchObject({ w: W, g: 4, top: [900, 5], n: 2, last: null, paid: [1, 2] });
    expect(R.turn(s, weekEnd(W))?.g).toBe(4);
  });

  it('keeps a last week’s card that is whole, and its move by the table', () => {
    const last = { w: 9, g: 2, place: 3, pts: 50, move: -1, gear: [1, 'x', 2], paint: 1, seen: true };
    expect(leagueOf(make({ last })).last).toEqual({ ...last, move: 1, gear: [1, 2], paint: false });
    for (const no of [{ place: 0 }, { place: 21 }, { g: 8 }, { pts: 'x' }])
      expect(leagueOf(make({ last: { ...last, ...no } })).last).toBeNull();
  });
});

describe('the department', () => {
  const lab = (s: Save) => s as unknown as LabSave;
  it('turns the week at any race and hands the row the result', () => {
    const s = make();
    R.rules.first?.(lab(s), 60);
    const f = (now: number) => ({ now }) as Parameters<NonNullable<typeof R.rules.settle>>[1];
    expect(R.rules.settle?.(lab(s), f(NOW))).toBeUndefined();
    week(s, 90_000);
    expect(R.rules.settle?.(lab(s), f(weekEnd(W)))).toMatchObject({ w: W, place: 1 });
  });

  it('has a dot while a week’s result waits, and none before the first race', () => {
    const dot = (s: Save, now: number) => R.rules.dot?.(lab(s), now);
    expect(dot(parseSave(null), NOW)).toBe(0);
    const s = make();
    week(s, 90_000);
    expect(dot(s, NOW)).toBe(0);
    expect(dot(s, weekEnd(W))).toBe(1);
    R.turn(s, weekEnd(W));
    expect(dot(s, weekEnd(W))).toBe(1);
    expect(R.unseen(s)?.w).toBe(W);
    R.see(s);
    expect([dot(s, weekEnd(W)), R.unseen(s)]).toEqual([0, null]);
    R.see(make());
  });
});
