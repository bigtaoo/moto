import { describe, expect, it } from 'vitest';
import { DOUBLE_CAP, LAB_AD_CAP } from '../../src/adCap';
import { CUP_RACES } from '../../src/cup';
import { steep } from '../../src/lab/core/build';
import { parseSave } from '../../src/meta';
import { armOpen, CARRY, carryPrice } from '../../src/shop';
import { SIM_VERSION, type WeaponKind } from '../../src/sim/config';
import { tunePrice } from '../../src/tune';
import type { Mark } from './checks';
import { ALL } from './depts';
import { judge, room } from './judge';
import { CAST, type Cast, JUDGED } from './lives';
import { type Buy, type State, watchAd } from './model';
import { Outcomes } from './outcome';
import { newToday } from './pay';
import { choose, play } from './play';
import { walls } from './rows';
import { season } from './season';
import { stale } from './stamp';
import { upkeep } from './upkeep';

// §3.3.220: the players the checks ask, how they are judged, and what the simulator's races are held against.

const HAS = new Set(ALL);
const life = (i: number, races = 300): State => play({ ...CAST[i], races }, HAS, 3);
const who = (name: string): number => CAST.findIndex((c) => c.name === name);

describe('the players', () => {
  it('one races the career and nothing else', () => {
    const kinds = (s: State) => new Set(s.book.log.map((e) => e.kind));
    expect([...kinds(life(who('只打生涯杯'), 900))]).toEqual(['main']);
    expect(kinds(life(who('每天 1 小时'), 900)).size).toBeGreaterThan(3);
  });

  it("one takes every ad up to the game's cap for the day, and the others none", () => {
    const caps = {
      double_cash: DOUBLE_CAP.double_cash,
      box_all: LAB_AD_CAP.box_all,
      idle_double: LAB_AD_CAP.idle_double,
    };
    for (const [slot, cap] of Object.entries(caps) as [keyof typeof caps, number][]) {
      const s = life(who('看满广告'), 1);
      s.today = newToday(9);
      let n = 0;
      while (n < 99 && watchAd(s, slot)) n++;
      expect([slot, n]).toEqual([slot, cap]);
      expect(watchAd(life(0, 1), slot)).toBe(false);
    }
    const got = (i: number) => life(i).book.got.广告翻倍 ?? 0;
    expect([got(who('看满广告')) > 0, got(0)]).toEqual([true, 0]);
  });

  it('one buys the dearest thing they have the money for, the others the cheapest', () => {
    const buy = (cash: number): Buy => ({ sink: 'x', cash, power: true, rank: 0, take: () => {} });
    const list = [50, 10, 90, 400].map(buy);
    const at = (dear: boolean) => ({ who: { dear }, cash: 120, jar: 20 }) as unknown as State;
    expect(choose(at(true), list)?.cash).toBe(90);
    expect(choose(at(false), list)?.cash).toBe(10);
    expect(choose(at(true), [buy(400)])).toBeUndefined();
  });
});

describe('the verdicts', () => {
  it('are over every life, and say how much room is left', () => {
    const [good, bad] = [life(0, 400), life(0, 400)];
    // six races and a bit without a gift
    for (const e of bad.book.log) if (e.at > 100 && e.at < 112) e.gifts = 0;
    const cast = (many: State[]): Cast => ({ who: CAST[0].name, perDay: 18, many, endless: good });
    const two = (many: State[]) => judge(cast(many), HAS).find((v) => v.id === 2);
    const line = (many: State[]) => two(many)?.found[1] ?? '';
    expect(line([good, good])).not.toContain('✗');
    expect(line([good, good])).toMatch(/余 \d/);
    expect(line([good, bad])).toMatch(/✗.*余 -\d.*2 次里 1 次过线/);
    expect(two([good, bad])?.ok).toBe(false);
  });

  it('bind the player a check is about, and only look at the others', () => {
    const bad = life(0, 400);
    for (const e of bad.book.log) if (e.at > 100 && e.at < 112) e.gifts = 0;
    const ask = (i: number) => judge({ who: CAST[i].name, perDay: 18, many: [bad], endless: bad }, HAS);
    const two = (i: number) => ask(i).find((v) => v.id === 2);
    expect(JUDGED).toBe('每天 1 小时');
    expect([two(0)?.ok, two(0)?.binds]).toEqual([false, true]);
    for (let i = 1; i < CAST.length; i++) expect([two(i)?.ok, two(i)?.binds]).toEqual([false, false]);
    // every check binds the hour a day, or a quarter of an hour for check 5; two bind the career alone as well
    const by = CAST.flatMap((_, i) => ask(i).flatMap((v) => (v.binds ? [[v.id, v.who] as const] : [])));
    expect(by.filter(([, name]) => name === JUDGED).map(([id]) => id)).toEqual([1, 2, 3, 4, 6, 7, 8, 9]);
    expect(by.filter(([, name]) => name !== JUDGED)).toEqual([
      [5, '每天 15 分钟'],
      [3, '只打生涯杯'],
      [8, '只打生涯杯'],
    ]);
  });

  it('take the nearer limit', () => {
    const m = (have: number): Mark => ({ what: '', have, least: 100, most: 125 });
    expect([m(101), m(120), m(130), m(90)].map(room)).toEqual([1, 5, -5, -10]);
  });

  it('count a wall the life ends at', () => {
    const cups = [
      { at: 100, ready: 0, cls: 2 },
      { at: 110, ready: 102, cls: 2 },
    ];
    const s = { races: 200, cls: 3, at: { ladder: { cups, ready: -1 } } } as unknown as State;
    expect(walls(s)).toEqual([
      { at: 100, wait: 2, cls: 2 },
      { at: 110, wait: 90, cls: 3 },
    ]);
  });
});

describe('what the races are held against', () => {
  it("the cost of a race is made of the game's own prices", () => {
    for (const cls of [0, 3, 6]) {
      const at = { cls, tier: 1, div: 2, plus: 0 };
      const save = { ...parseSave(null), reborn: cls, tier: 1, div: 2 };
      const arms = (Object.keys(CARRY) as WeaponKind[]).filter((k) => armOpen(save, k)).map((k) => carryPrice(save, k));
      const arm = arms.reduce((a, b) => a + b, 0) / arms.length;
      expect(upkeep(at, 0, 0)).toBeCloseTo(arm, 6);
      const tune = Math.min(...(['top', 'steer', 'hp'] as const).map((k) => tunePrice(save, k)));
      expect(upkeep(at, CUP_RACES - 1, 0) - arm).toBeCloseTo(tune, 6);
      expect(upkeep(at, 0, 2)).toBeGreaterThan(upkeep(at, 0, 1));
    }
  });

  it('numbers of another sim are red', () => {
    expect(stale()).toEqual([]);
    expect(stale(SIM_VERSION + 1).length).toBeGreaterThan(4);
  });

  it('a season gives the podiums its own races gave', () => {
    const o = new Outcomes();
    const table = (a: Parameters<Outcomes['means']>[0]) => o.means(a);
    expect(season({ cls: 0, tier: 1 }, 1, table)).toEqual({ top3: 1, wins: 1 });
    // C's first season, over the rivals on its road (`HARD` in them): 51.5% on the podium at 0.679 of them, 67.5% at
    // 0.736. The table times the season has to say the same, or the wrong thing is held against the wrong one.
    const cell = { cls: 1, tier: 0 };
    const said = (over: number, lab: number): number => {
      const by = [0, 1, 2, 3, 4].map((div) => table({ ...cell, ratio: steep(over), lab, div, skill: 0.8 }).top3);
      return ((100 * by.reduce((a, b) => a + b, 0)) / by.length) * season(cell, over, table).top3;
    };
    expect(said(0.679, 0)).toBeCloseTo(51.5, 0);
    expect(said(0.736, 0.65)).toBeCloseTo(67.5, 0);
    const [low, mid, high] = [0.679, 0.7075, 0.736].map((p) => season(cell, p, table).top3);
    expect(mid).toBeCloseTo((low + high) / 2, 6);
    // Under the first point and over the last one it stays at that point.
    expect(season(cell, 0.1, table).top3).toBe(season(cell, 0.634, table).top3);
    expect(season(cell, 9, table).top3).toBe(season(cell, 8, table).top3);
  });
});
