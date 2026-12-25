import { describe, expect, it } from 'vitest';
import { SIDE_RACE } from '../../src/lab/box/table';
import { SIM_VERSION } from '../../src/sim/config';
import { MUTATOR } from '../../src/sim/fun';
import { DEPTS } from './depts';
import { mainRace, passes } from './licence';
import type { Kind, Race, State } from './model';
import { cupPay } from './pay';
import { play } from './play';
import { measured, stale } from './stamp';

// §3.3.220: what a race counts for, pays and passes in the simulator is what it does in the game.

const life = (races = 1500): State => play({ name: 't', perDay: 18, races }, new Set(DEPTS.map((d) => d.dir)));
const dept = (dir: string) => DEPTS.find((d) => d.dir === dir);
const mode = (dir: string) => dept(dir)?.mode;

describe("a side race's share", () => {
  it('is a half in the league and the hunt, its length in the rally and the tower', () => {
    const s = life();
    const share = (dir: string) => {
      // a fresh week, and a life strong enough for whatever is next
      Object.assign(s.at.league as object, { pts: [] });
      Object.assign(s.at.hunt as object, { runs: [] });
      return mode(dir)?.offer(s)?.share;
    };
    expect(share('league')).toBe(0.5);
    expect(share('hunt')).toBe(0.5);
    expect(share('rally')).toBe(0.6);
  });

  it('counts toward a crate as six tenths where it is a half, and whole in a cup', () => {
    const s = life();
    const toward = (kind: Kind, cup: boolean, share: number) => {
      const m = s.at.box as { toward: number };
      m.toward = 0;
      dept('box')?.race?.(s, { kind, cup, share, weight: 1 } as Race);
      return m.toward;
    };
    expect(toward('league', false, 0.5)).toBe(SIDE_RACE);
    expect(toward('hunt', false, 0.5)).toBe(SIDE_RACE);
    expect(toward('tower', false, 0.4)).toBe(0.4);
    expect(toward('free', true, 1)).toBe(1);
  });

  it('halves the crash data of a league race', () => {
    const s = life();
    const data = (share: number) => {
      const was = s.data;
      const r = { kind: 'league', share, weight: 1, falls: 4, kos: 8, shoves: 2, near: 2 } as Race;
      dept('research')?.race?.(s, r);
      return s.data - was;
    };
    expect(data(0.5) / data(1)).toBeCloseTo(0.5, 1);
  });
});

describe("a cup's race", () => {
  it('pays the week its bigger prize in the second race alone', () => {
    const at = { cls: 2, tier: 1, div: 3, plus: 0, place: 1, kos: 0, shoves: 0, grudge: 0 };
    expect(cupPay({ ...at, race: MUTATOR.race }) / cupPay({ ...at, race: 0 })).toBeCloseTo(MUTATOR.prize, 3);
    expect(cupPay({ ...at, race: 2 })).toBe(cupPay({ ...at, race: 0 }));
  });
});

describe('the exam', () => {
  it('is passed in front of the examiner, wherever that is', () => {
    expect(passes(1, 0.999)).toBe(true);
    expect(passes(2, 0.999)).toBe(false);
    expect(passes(5, 0)).toBe(true);
    expect(passes(8, 0)).toBe(false);
  });

  it('lets a fifth place through, once he is behind it', () => {
    const s = life(300);
    const m = s.at.ladder as { exam: boolean };
    m.exam = true;
    const { cls } = s;
    s.rng = () => 0;
    mainRace(s, { place: 5 } as Race, 'exam');
    expect(s.cls).toBe(cls + 1);
  });
});

describe('a number measured by hand', () => {
  it('is out of date with another SIM_VERSION', () => {
    expect(stale()).toEqual([]);
    measured(SIM_VERSION - 1, 'a test', []);
    expect(stale().join()).toContain('a test');
  });
});
