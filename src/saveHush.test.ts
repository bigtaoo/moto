import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SaveStore } from './saveStore';
import { samePlay } from './app/onePage';
import { GameFlow } from './gameFlow';

// §3.3.261: a page without the pen writes nothing, and what it compares when it has the pen again.

const S = new Map<string, string>();
beforeEach(() => {
  S.clear();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => S.get(k) ?? null,
    setItem: (k: string, v: string) => void S.set(k, v),
  });
});

describe('a store told to be quiet', () => {
  it('writes neither the save nor its copy, and says that it is off', async () => {
    const s = new SaveStore();
    s.write('{"cash":1}');
    s.hush(true);
    s.write('{"cash":2}');
    s.slot('bak', '{"cash":2}');
    expect([...S.values()]).toEqual(['{"cash":1}']);
    expect([s.off, s.last, await s.peek()]).toEqual([true, '{"cash":1}', '{"cash":1}']);
  });
  it('writes again when told to', () => {
    const s = new SaveStore();
    s.hush(true);
    s.hush(false);
    s.write('{"cash":3}');
    expect([s.off, [...S.values()]]).toEqual([false, ['{"cash":3}']]);
  });
  it('tells of each write that goes to the storage and of no other', () => {
    const s = new SaveStore();
    const told: string[] = [];
    s.onWrite = (j) => void told.push(j);
    s.write('1');
    s.hush(true);
    s.write('2');
    expect(told).toEqual(['1']);
  });
});

describe('whether anything was played elsewhere', () => {
  const a = { at: 1, clock: 5, clockLeft: 7, sessions: 3, cash: 10, cup: { race: 1, pts: [1, 2] } };
  const j = JSON.stringify;
  it('no: only what a launch writes, whatever the order of the fields', () => {
    const { cash, cup, ...rest } = a;
    expect(samePlay(j(a), j({ cup, cash, ...rest, at: 9, sessions: 4, clock: 6, clockLeft: 6 }))).toBe(true);
  });
  it('yes: money, a field more, a longer list, no save at all or a broken one', () => {
    for (const b of [
      { ...a, cash: 11 },
      { ...a, new: 1 },
      { ...a, cup: { race: 1, pts: [1, 2, 3] } },
    ])
      expect(samePlay(j(a), j(b))).toBe(false);
    expect([samePlay(j(a), null), samePlay(null, null), samePlay(j(a), '{')]).toEqual([false, false, false]);
  });
});

it('nothing steps while the game is played in another tab', () => {
  const f = new GameFlow();
  f.away = true;
  expect(f.stopped).toBe(true);
});
