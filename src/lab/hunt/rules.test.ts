// G21: a hunt's week from the first run to the next boss: a line pays once wherever the clock goes, the level rises
// by one at a time and only for a full week, and a save that came in broken is a hunt all the same.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseSave, type Save } from '../../meta';
import { CLASSES } from '../../sim/classes';
import { HUNT } from '../../sim/hunt';
import { World } from '../../sim/world';
import { weekEnd, weekOf } from '../../weekly';
import type { LabSave } from '../core/dept';
import { coreOf } from '../core/state';
import { rideCard } from '../box/draw';
import { blockAt, fittedFor, huntOpts } from './ride';
import * as R from './rules';
import { huntOf, sumOf } from './state';
import * as T from './table';

const events: [string, Record<string, unknown>][] = [];
vi.mock('../../funnel', async (real) => ({
  ...(await real<typeof import('../../funnel')>()),
  event: (n: string, p: Record<string, unknown>) => events.push([n, p]),
}));

const NOW = Date.UTC(2026, 11, 24, 12);
const DAY = 86_400_000;
const W = weekOf(NOW);
const make = (hunt: unknown = {}, more: object = {}): Save =>
  parseSave(JSON.stringify({ v: 7, races: 80, cash: 1000, lab: { hunt }, ...more }));
const again = (s: Save): Save => parseSave(JSON.stringify(s));
const run = (s: Save, score: number, now = NOW, w = W): R.Done =>
  R.finish(
    s,
    { w, lv: huntOf(s).lv, score, bars: Math.floor(score / T.BAR), blows: 9, bumps: 2, falls: 1 },
    now,
    () => 0.5,
  );
const pieces = (s: Save): number => coreOf(s).gear.length;
/** What a line could add to. */
const holds = (s: Save): string => JSON.stringify([s.cash, coreOf(s).data, coreOf(s).cards, coreOf(s).gear]);

beforeEach(() => {
  events.length = 0;
});

describe('a run', () => {
  it('counts among the week’s best three', () => {
    const s = make();
    R.turn(s, NOW);
    for (const n of [300, 100, 200]) expect(run(s, n).counts).toBe(true);
    expect(run(s, 100).counts).toBe(false);
    expect(run(s, 250)).toMatchObject({ counts: true, was: 600, is: 750 });
    expect(huntOf(s)).toMatchObject({ top: [300, 250, 200], n: 5 });
    expect(run(s, 0).counts).toBe(false);
    expect(run(s, Number.NaN).score).toBe(0);
    expect(huntOf(s).n).toBe(5);
  });

  it('pays by what it knocked off, up to the first line’s worth', () => {
    const s = make();
    R.turn(s, NOW);
    const full = R.runPay(1, 0, T.FULL);
    expect(full).toBeGreaterThan(0);
    expect(R.runPay(1, 0, T.FULL * 9)).toBe(full);
    expect(R.runPay(1, 0, T.FULL / 2)).toBeCloseTo(full / 2, -1);
    for (let lv = 4; lv <= 21; lv += 3) expect(R.runPay(lv, 0, T.FULL)).toBeGreaterThan(R.runPay(lv - 3, 0, T.FULL));
    expect(R.runPay(99, 0, T.FULL)).toBe(R.runPay(21, 0, T.FULL));
    const d = run(s, 6000);
    expect(s.cash).toBe(1000 + d.cash);
  });

  it('pays each line it crosses, once', () => {
    const s = make();
    R.turn(s, NOW);
    expect(run(s, 11_999).paid.n).toBe(0);
    const d = run(s, 1);
    expect(d.paid).toMatchObject({ n: 1, data: 60, cards: { id: rideCard(s), n: 3 }, gear: [] });
    expect(coreOf(s).data).toBe(60);
    // one run over two lines pays both, the third with a piece of gear
    const two = run(s, 30_000);
    expect(two.paid).toMatchObject({ n: 2, data: 120, cards: { n: 6 } });
    expect(two.paid.gear).toHaveLength(1);
    expect(pieces(s)).toBe(1);
    const paid = holds(s);
    const cash = run(s, 90_000).cash;
    s.cash -= cash;
    expect(holds(s)).toBe(paid);
    expect(events.map(([n]) => n)).toEqual(Array(4).fill('hunt_end'));
    expect(events[2][1]).toEqual({
      w: W,
      who: T.BOSSES[T.bossIn(W)].who,
      lv: 1,
      score: 30_000,
      bars: 7,
      blows: 9,
      bumps: 2,
      falls: 1,
      n: 3,
      sum: 42_000,
      lines: 3,
      new: 2,
    });
  });

  it('keeps cards past the last star for the plates, as a crate does (§3.3.206)', () => {
    const s = make();
    R.turn(s, NOW);
    const id = rideCard(s);
    (coreOf(s).cards as Record<string, number>)[id] = 1000;
    const d = run(s, 12_000);
    expect(d.paid.cards).toMatchObject({ id });
    expect(d.paid.spare).toBe(0);
    expect(coreOf(s).cards[id]).toBe(1000 + (d.paid.cards?.n ?? 0));
    expect(s.cash).toBe(1000 + d.cash);
  });

  it('that outlasts its week pays its money and counts for neither', () => {
    const s = make();
    R.turn(s, NOW);
    run(s, 5000);
    const late = run(s, 30_000, weekEnd(W) + 1000);
    // it set off in the week the save still stands in: it counts there, and then the week turns
    expect(late).toMatchObject({ counts: true, paid: { n: 2 } });
    expect(huntOf(s)).toMatchObject({ w: W + 1, top: [], got: 0 });
    // the save was turned over meanwhile (another tab): only the money
    const gone = run(s, 30_000, weekEnd(W) + 2000, W);
    expect(gone).toMatchObject({ counts: false, paid: { n: 0 } });
    expect(gone.cash).toBeGreaterThan(0);
    expect(huntOf(s).n).toBe(0);
  });
});

describe('a week turned over', () => {
  it('raises the boss one level for three lines, and for nothing less', () => {
    const s = make();
    R.turn(s, NOW);
    expect(huntOf(s)).toMatchObject({ w: W, lv: 1, up: false });
    run(s, 200_000);
    expect(R.turn(s, weekEnd(W))).toBeNull(); // nothing is owed
    expect(huntOf(s)).toMatchObject({ w: W + 1, lv: 2, up: true, top: [], n: 0, got: 0 });
    run(s, 35_999, weekEnd(W), W + 1);
    R.turn(s, weekEnd(W + 1));
    expect(huntOf(s)).toMatchObject({ lv: 2, up: false });
    // months away: the same boss
    R.turn(s, NOW + 200 * DAY);
    expect(huntOf(s).lv).toBe(2);
  });

  it('has no last level', () => {
    const s = make({ w: W, lv: 60 }, { reborn: 6 });
    run(s, 200_000);
    R.turn(s, weekEnd(W));
    expect(huntOf(s).lv).toBe(61);
    expect(T.askedFor(61)).toBeGreaterThan(T.askedFor(60));
  });

  it('pays what is still owed when it is next looked at, once', () => {
    let s = make({ w: W - 3, lv: 5, top: [20_000, 10_000], n: 2, got: 1 });
    expect(R.turn(s, NOW)).toMatchObject({ n: 1, data: 60 });
    const paid = holds(s);
    for (const now of [NOW, NOW - 21 * DAY, NOW, NOW - 60 * DAY, NOW + 30 * DAY]) {
      expect(R.turn(s, now)).toBeNull();
      s = again(s);
    }
    expect(holds(s)).toBe(paid);
  });

  it('pays no line twice and raises no level twice for a clock put back', () => {
    const s = make();
    R.turn(s, NOW);
    run(s, 200_000);
    R.turn(s, weekEnd(W));
    R.turn(s, NOW);
    const before = [coreOf(s).data, pieces(s)];
    expect(huntOf(s)).toMatchObject({ w: W, lv: 2, got: 3 });
    run(s, 200_000);
    R.turn(s, weekEnd(W));
    expect(huntOf(s).lv).toBe(2);
    expect([coreOf(s).data, pieces(s)]).toEqual(before);
  });

  it('starts at the career’s season, and is never under the class’s first', () => {
    const s = make({}, { reborn: 2, tier: 1 });
    R.turn(s, NOW);
    expect(huntOf(s).lv).toBe(8);
    const up = make({ w: W - 1, lv: 2 }, { reborn: 3 });
    R.turn(up, NOW);
    expect(huntOf(up).lv).toBe(10);
  });
});

describe('the department', () => {
  const at = (s: Save) => s as unknown as LabSave;
  it('turns the week at any race’s settlement and adds no line to its cards', () => {
    const s = make();
    expect(R.rules.dot?.(at(s), NOW)).toBe(0);
    R.rules.first?.(at(s), NOW as never);
    expect(R.rules.dot?.(at(s), NOW)).toBe(0);
    expect(R.rules.settle?.(at(s), { now: NOW } as never)).toBeUndefined();
    expect(R.rules.dot?.(at(s), NOW)).toBe(1);
    run(s, 10);
    expect(R.rules.dot?.(at(s), NOW)).toBe(0);
    expect(R.rules.dot?.(at(s), weekEnd(W))).toBe(1);
  });

  it('reads any save there is', () => {
    for (const bad of [null, 7, [], { top: 'x', old: [1, [2], ['a', 1]], w: -4, lv: 0, n: null, got: 99, up: 1 }]) {
      const p = huntOf(make(bad));
      expect(p.lv).toBe(1);
      expect(sumOf(p)).toBe(0);
      expect(p.up).toBe(false);
    }
    expect(huntOf(make({ old: [[5, 9]], top: [1, 5, 'x', 3, 9] }))).toMatchObject({
      old: [[5, 3]],
      top: [9, 5, 3],
      n: 3,
    });
    const long = Array.from({ length: 300 }, (_, i) => [i + 1, 1]);
    expect(huntOf(make({ old: long })).old).toHaveLength(104);
  });
});

describe('the bosses', () => {
  it('take turns: the five divisions’ and the examiner, on a road of its own', () => {
    expect(Array.from({ length: 6 }, (_, i) => T.BOSSES[T.bossIn(W + i)].div).sort()).toEqual([0, 0, 1, 2, 3, 4]);
    expect(T.bossIn(W + 6)).toBe(T.bossIn(W));
    expect(T.bossIn(-1)).toBe(5);
    expect(T.BOSSES[T.EXAMINER].road).toBe(9);
  });

  it('ask what the season’s rivals are worth, and more at every level', () => {
    for (let lv = 1; lv <= 21; lv++) {
      const { cls, tier } = T.cellOf(lv);
      expect(T.askedFor(lv)).toBe(CLASSES[cls].foe[tier]);
      expect(T.startAt(cls, tier)).toBe(lv);
    }
    for (let lv = 2; lv < 60; lv++) expect(T.askedFor(lv)).toBeGreaterThan(T.askedFor(lv - 1));
  });

  it('stand on a course nobody gets to the end of, with the player’s numbers whole', () => {
    const s = make();
    for (let w = W; w < W + 6; w++) {
      const o = huntOpts(s, { w, lv: 1, n: 0 }, []);
      const { who, div, road } = T.BOSSES[T.bossIn(w)];
      expect(o).toMatchObject({ div, hunt: { who, hp: T.BAR }, cls: 0 });
      expect(o.road).toBe(road);
      // as fast as anything here goes, all the way (scripts/grow/huntProbe.ts: 3,500 m at the most)
      expect(o.length).toBeGreaterThan(HUNT.secs * 46);
      expect(new World(o).hunt).toMatchObject({ left: T.BAR, score: 0 });
    }
    const seeds = [0, 1, 2].map((n) => huntOpts(s, { w: W, lv: 1, n }, []).seed);
    expect(new Set(seeds).size).toBe(3);
    // the same numbers against a stronger boss count for less, and past the last season still
    const add = [{ attack: 12_000, defence: 12_000 }] as never;
    expect(blockAt(add, 21)).not.toEqual(blockAt(add, 25));
    expect(fittedFor({ top: 99, steer: 0, hp: 0 }, 21).top).toBe(99);
    expect(fittedFor({ top: 0, steer: 0, hp: 0 }, 21).top).toBeGreaterThan(0);
  });
});
