import { describe, expect, it } from 'vitest';
import { LOOK_OF } from './looks';
import { BARE, season } from './xmas';

describe('Christmas (§3.3.174)', () => {
  it('runs from 20 December to 6 January by the local date', () => {
    expect(season(new Date(2026, 11, 19), '')).toBe(false);
    expect(season(new Date(2026, 11, 20), '')).toBe(true);
    expect(season(new Date(2026, 11, 31, 23), '')).toBe(true);
    expect(season(new Date(2027, 0, 6, 23), '')).toBe(true);
    expect(season(new Date(2027, 0, 7), '')).toBe(false);
    expect(season(new Date(2026, 6, 1), '')).toBe(false);
  });
  it('can be forced either way from the address', () => {
    expect(season(new Date(2026, 6, 1), '?xmas=1')).toBe(true);
    expect(season(new Date(2026, 11, 24), '?a=1&xmas=0')).toBe(false);
  });
  it('keeps the hat off the rivals whose own look sits on the head', () => {
    // rider i wears LOOK_OF[i - 1]; the bandage is a wrap the hat sits over
    expect(BARE.map((i) => LOOK_OF[i - 1])).toEqual(['antenna', 'bubble']);
  });
});
