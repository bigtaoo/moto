import { describe, expect, it } from 'vitest';
import { askedFor, BACK, backFor, OUTGROWN, STAGES, STAKE_TOP } from '../../src/lab/rally/table';
import { DEPTS } from './depts';
import { type Race, type State } from './model';
import { play } from './play';
import { settle } from './rally';

// §3.3.211: the simulator pays what the game pays.

const crew = DEPTS.find((d) => d.dir === 'crew');
const life = (): State => {
  const s = play({ name: 't', perDay: 18, races: 60 }, new Set(DEPTS.map((d) => d.dir)));
  s.at.crew = { ids: [0, 1, 2], feuds: [0, 0, 0, 0, 0, 0, 0, 0], cups: 0 };
  // nobody hired, no grudge: what is left is the cup's own cards
  s.rng = () => 0.999;
  return s;
};
const race = (one: Race['one']): Race => ({ kind: 'main', one, cup: true, place: 1 }) as Race;
const cards = (s: State): number =>
  Object.entries((s.at.mods as { cards: Record<string, number> }).cards)
    .filter(([id]) => id[0] === 'm')
    .reduce((n, [, k]) => n + k, 0);

describe('a cup of one race', () => {
  it('pays the crew no cards, and is no race of the next cup', () => {
    const s = life();
    const was = cards(s);
    for (const one of ['exam', 'skip', 'exam', 'skip'] as const) crew?.race?.(s, race(one));
    expect(cards(s)).toBe(was);
    for (let i = 0; i < 3; i++) crew?.race?.(s, race(''));
    expect(cards(s)).toBe(was);
    crew?.race?.(s, race(''));
    expect(cards(s)).toBeGreaterThan(was);
  });
});

describe('a rally stake', () => {
  it('comes back by what the player was worth against the level', () => {
    const lv = 9;
    const at = (k: number) => settle(1000, backFor(askedFor(lv) * k, lv));
    expect(at(1)).toBe(1000 * (BACK - 1));
    expect(at(OUTGROWN)).toBe(0);
    expect(STAGES).toBe(8);
  });

  it('is never over the most the game takes', () => {
    const s = life();
    const rally = DEPTS.find((d) => d.dir === 'rally');
    s.cash = STAKE_TOP * 100;
    s.at.rally = { cleared: 0, playing: 0, stage: 0, slips: 2, stake: 0, back: BACK };
    rally?.mode?.offer(s);
    expect((s.at.rally as { stake: number }).stake).toBe(STAKE_TOP);
  });
});
