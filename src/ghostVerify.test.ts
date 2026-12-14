import { describe, expect, it } from 'vitest';
import { rideDaily } from '../scripts/dailyRide';
import { dailyOpts } from './dailyDay';
import { GHOST_MAX, MAX_END, readGhost, readOpts } from './ghostCheck';
import { packRows, unpackRows, type Ghost } from './ghostCode';
import { dayOfOpts, verifyDaily } from './ghostVerify';
import { SIM_VERSION, TICK_HZ, TIME_CAP_S } from './sim/config';

const DAY = 20801;
const run = rideDaily(DAY);
const why = (g: unknown, day = DAY) => {
  const v = verifyDaily(g, day);
  return v.ok ? 'ok' : v.why;
};

describe('the daily-run check (T12, §3.3.132)', () => {
  it('scores an honest run as the game did, from its JSON or the object', () => {
    const v = verifyDaily(JSON.stringify(run), DAY);
    expect(v.ok && v.score).toBe(run.s);
    expect(v.ok && v.day).toBe(DAY);
    expect(why(run)).toBe('ok');
    expect(run.s).toBeGreaterThan(0);
  });

  it('takes a run for the day before or after the server clock, not further', () => {
    expect(why(run, DAY + 1)).toBe('ok');
    expect(why(run, DAY - 1)).toBe('ok');
    expect(why(run, DAY + 2)).toBe('ok');
    expect(why(run, DAY - 2)).toBe('road');
    expect(why(run, DAY + 3)).toBe('road');
  });

  it('turns down a claimed score other than the replay', () => {
    expect(why({ ...run, s: run.s + 1 })).toBe('score');
    expect(why({ ...run, s: 0 })).toBe('score');
  });

  it('turns down changed inputs, since the world no longer lands on the hash or the tick', () => {
    // the brake held down from halfway: the same rows and the same claims, a different race
    const rows = unpackRows(run.d).map(([t, x, st, b, bits]) => [t, x, st, t > run.end / 2 ? 1 : b, bits]);
    const d = packRows(rows as ReturnType<typeof unpackRows>) as string;
    expect(['hash', 'early', 'late']).toContain(why({ ...run, d }));
    expect(why({ ...run, h: run.h === '00000000' ? '00000001' : '00000000' })).toBe('hash');
  });

  it('turns down gear, a seed or a twist that is not the day', () => {
    const o = dailyOpts(DAY);
    expect(why({ ...run, o: { ...o, upgrades: { top: 99, steer: 99, hp: 99 } } })).toBe('road');
    expect(why({ ...run, o: { ...o, seed: o.seed + 1 } })).toBe('road');
    expect(why({ ...run, o: { ...o, vehicle: ((o.vehicle ?? 0) + 1) % 3 } })).toBe('road');
    expect(why({ ...run, o: { ...o, weapon: 'pan' } })).toBe('road');
    expect(why({ ...run, o: { ...o, wingman: true } })).toBe('road');
    expect(why({ ...run, o: { ...o, length: 400 } })).toBe('road');
  });

  it('turns down another sim build, a run cut short and one that ran on past the end', () => {
    expect(why({ ...run, v: SIM_VERSION - 1 })).toBe('version');
    const cut = packRows(unpackRows(run.d).filter((r) => r[0] < run.end - 30)) as string;
    expect(why({ ...run, d: cut, end: run.end - 30 })).toBe('late');
    expect(why({ ...run, end: run.end + 30 })).toBe('early');
    expect(why({ ...run, end: MAX_END + 1 })).toBe('junk');
  });

  it('finds the day a run was for, or none', () => {
    expect(dayOfOpts(dailyOpts(DAY - 1), DAY)).toBe(DAY - 1);
    expect(dayOfOpts({ seed: 1 }, DAY)).toBeNull();
  });
});

describe('reading a ghost field by field (T12)', () => {
  const ok: Ghost = run;

  it('reads what it was given back as a new object, with only the keys the sim knows', () => {
    const g = readGhost({ ...ok, extra: 'x', o: { ...ok.o, name: 'Bob', __proto__: { seed: 1 } } });
    expect(g).not.toBeNull();
    expect(Object.keys(g as Ghost).sort()).toEqual(['d', 'end', 'h', 'o', 's', 'v']);
    expect(g?.o).toEqual(readOpts(ok.o));
    expect((g as Ghost).o).not.toHaveProperty('name');
  });

  it('turns down anything too long, before parsing it', () => {
    expect(readGhost(JSON.stringify(ok).padEnd(GHOST_MAX + 1, ' '))).toBeNull();
    expect(readGhost({ ...ok, junk: 'x'.repeat(GHOST_MAX) })).toBeNull();
    expect(readGhost({ ...ok, d: 'A'.repeat(GHOST_MAX + 4) })).toBeNull();
  });

  it.each([
    ['v', 0],
    ['v', 1.5],
    ['v', '53'],
    ['end', 0],
    ['end', (TIME_CAP_S + 61) * TICK_HZ],
    ['s', -1],
    ['s', Number.NaN],
    ['s', 1e8],
    ['h', 'ABCDEF01'],
    ['h', '1234567'],
    ['h', 7],
    ['d', 7],
    ['d', '!!!!'],
    ['d', 'AAA'],
    ['o', null],
    ['o', []],
    ['o', { seed: -1 }],
    ['o', { seed: 1.5 }],
  ])('turns down %s = %j', (k, v) => {
    expect(readGhost({ ...ok, [k]: v })).toBeNull();
  });

  it.each([
    ['upgrades', { top: 1, steer: 1 }],
    ['upgrades', { top: 1, steer: 1, hp: Infinity }],
    ['grudges', [1, 'x']],
    ['grudges', Array(17).fill(0)],
    ['div', 99],
    ['tier', -1],
    ['vehicle', 99],
    ['weapon', 'gun'],
    ['mutator', 'nukes'],
    ['chase', 1],
    ['rookie', -2],
    ['length', 0],
    ['heatCap', -1],
  ])('turns down race option %s = %j', (k, v) => {
    expect(readGhost({ ...ok, o: { ...ok.o, [k]: v } })).toBeNull();
  });

  it('turns down rows that do not unpack or run past the end', () => {
    expect(readGhost({ ...ok, d: btoa('\u0003') })).toBeNull(); // a steer of 3
    expect(readGhost({ ...ok, d: btoa('\u0080') })).toBeNull(); // a tick gap cut off
    expect(readGhost({ ...ok, end: 5 })).toBeNull();
    const rows = unpackRows(ok.d);
    expect(readGhost({ ...ok, end: rows[rows.length - 1][0] })).toBeNull();
  });
});
