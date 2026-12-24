// G20: the dummies: who they are and what they have is the week's, the group's and the moment's alone.
import { describe, expect, it } from 'vitest';
import { DIVISIONS } from '../../sim/ladder';
import { parseSave } from '../../meta';
import { weekEnd } from '../../weekly';
import { bestSum, buildOf, fieldOf, LABS, meetOf, ptsAt } from './field';
import { leagueOpts } from './ride';
import { board } from './rules';
import { askedFor, cellOf, FIELD, GROUPS, KEEP, moveOf, PAR, PRIZES, prizeOf, RIVALS, TOP_GROUP } from './table';

const DAY = 86_400_000;
const W = 2973;
const START = weekEnd(W - 1);
const groups = GROUPS.map((_, g) => g);
const at = (g: number, now: number) => board({ w: W, g, top: [], n: 0 }, now);

describe('the table', () => {
  it('has a class, a power and a par for every group, each stronger than the one before', () => {
    expect(PAR).toHaveLength(GROUPS.length);
    for (const g of groups.slice(1)) expect(askedFor(g)).toBeGreaterThan(askedFor(g - 1));
    expect(cellOf(TOP_GROUP)).toEqual({ cls: 6, tier: 2 });
  });

  it('gives every place a prize, and never less to a better one', () => {
    expect(PRIZES[PRIZES.length - 1].to).toBe(FIELD);
    for (let p = 2; p <= FIELD; p++) expect(prizeOf(p - 1).gear).toBeGreaterThanOrEqual(prizeOf(p).gear);
    expect([1, 5, 6, 15, 16].map((p) => prizeOf(p).gear)).toEqual([3, 2, 1, 1, 0]);
  });

  it('moves five up, and five down from rubber on', () => {
    for (const g of groups) {
      const moves = Array.from({ length: FIELD }, (_, i) => moveOf(g, i + 1));
      expect(moves.filter((m) => m > 0)).toHaveLength(g < TOP_GROUP ? 5 : 0);
      expect(moves.filter((m) => m < 0)).toHaveLength(g >= 3 ? 5 : 0);
      expect(moves.slice(5, 15).every((m) => !m)).toBe(true);
    }
  });
});

describe('a group’s dummies', () => {
  it('are nineteen different ones, the same every time, and others next week', () => {
    for (const g of groups) {
      const all = fieldOf(W, g);
      expect(all).toHaveLength(FIELD - 1);
      expect(new Set(all.map((d) => `${d.lab}.${d.no}`)).size).toBe(FIELD - 1);
      expect(all.every((d) => d.lab < LABS && d.no >= 1)).toBe(true);
      expect(fieldOf(W, g)).toEqual(all);
      expect(fieldOf(W + 1, g)).not.toEqual(all);
    }
  });

  it('only gain through the week, from nothing to all of it, and a clock put back shows what was', () => {
    for (const g of groups) {
      const hours = Array.from({ length: 24 * 7 + 1 }, (_, i) => START + i * 3_600_000);
      const seen = hours.map((now) => fieldOf(W, g).map((d) => ptsAt(d, W, now)));
      expect(seen[0].reduce((a, b) => a + b)).toBeLessThan(PAR[g] * 3);
      for (let i = 1; i < seen.length; i++)
        expect(seen[i].every((p, k) => p >= seen[i - 1][k] && Number.isInteger(p))).toBe(true);
      expect(fieldOf(W, g).map((d) => ptsAt(d, W, START - DAY))).toEqual(Array(FIELD - 1).fill(0));
      expect(at(g, hours[50])).toEqual(at(g, hours[50]));
      expect(fieldOf(W, g).map((d) => ptsAt(d, W, START + 90 * DAY))).toEqual(seen[seen.length - 1]);
    }
  });

  // the card's own try-out: look on a Wednesday, and somebody next to you is moving
  it('move next to the player: one of the three before and after gained in the last day, Tuesday to Sunday', () => {
    let moving = 0;
    let all = 0;
    for (const g of groups)
      for (let w = W; w < W + 10; w++)
        for (let d = 1; d < 7; d++)
          for (const share of [0.6, 1, 1.4]) {
            const now = weekEnd(w - 1) + d * DAY + DAY / 2;
            const top = Array.from({ length: Math.min(KEEP, d + 2) }, () => PAR[g] * share);
            const lines = board({ w, g, top, n: top.length }, now);
            const i = lines.findIndex((l) => !l.dummy);
            all++;
            if (lines.slice(Math.max(0, i - 3), i + 4).some((l) => l.up > 0)) moving++;
          }
    expect(moving / all).toBeGreaterThanOrEqual(0.95);
  });

  it('count their best ten', () => {
    expect(bestSum([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])).toBe(75);
    expect(bestSum([])).toBe(0);
  });
});

describe('a race', () => {
  it('is against seven of the group, weak and strong ones, and another seven next time', () => {
    for (const g of groups)
      for (let n = 0; n < 12; n++) {
        const m = meetOf(W, g, n);
        expect(m).toEqual(meetOf(W, g, n));
        expect(new Set(m.foes).size).toBe(RIVALS);
        expect(Math.min(...m.foes)).toBeLessThan(3);
        expect(Math.max(...m.foes)).toBeGreaterThan(15);
        expect(Math.max(...m.foes)).toBeLessThan(FIELD - 1);
        expect(m.div).toBeLessThan(DIVISIONS.length);
      }
    expect(meetOf(W, 0, 1).foes).not.toEqual(meetOf(W, 0, 2).foes);
  });

  it('gives each of them a build of its own from the group’s power', () => {
    for (const g of groups) {
      const all = fieldOf(W, g);
      for (const d of all) {
        const b = buildOf(d, g);
        for (const times of [b.dealt / askedFor(g), 1e9 / b.taken / askedFor(g)]) {
          expect(times).toBeGreaterThan(0.15);
          expect(times).toBeLessThan(5);
        }
        expect(b.top).toBe(d.kind === 2 ? 600 : 0);
      }
      const same = { ...all[0], kind: 0 as const };
      expect(buildOf({ ...same, power: 1.2 }, g).dealt).toBeGreaterThan(buildOf({ ...same, power: 0.85 }, g).dealt);
    }
  });

  it('carries the group’s class and the seven, and lends a garage to a class just begun', () => {
    const s = parseSave(null);
    const o = leagueOpts(s, { w: W, g: 4, n: 2 }, [], 300);
    expect(o).toMatchObject({ ...cellOf(4), div: meetOf(W, 4, 2).div, seed: meetOf(W, 4, 2).seed, length: 300 });
    expect(o.rivalBuild).toHaveLength(RIVALS);
    expect(o.upgrades?.hp).toBeGreaterThan(0);
  });
});
