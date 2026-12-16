import { describe, expect, it } from 'vitest';
import { Delay, lagParams } from './simLag';

describe('simulated lag (§3.3.143)', () => {
  it('reads ?lag and ?jitter, and nothing without a lag', () => {
    expect(lagParams('?lag=60&jitter=20')).toEqual({ lag: 60, jitter: 20 });
    expect(lagParams('?lag=30&jitter=90')).toEqual({ lag: 30, jitter: 30 });
    expect(lagParams('?jitter=20')).toBeNull();
    expect(lagParams('?lag=abc')).toBeNull();
    expect(lagParams('')).toBeNull();
  });

  it('holds each message lag ± jitter and never lets one overtake another', () => {
    const rolls = [1, 0, 0.5, 0];
    const d = new Delay(60, 20, () => rolls.shift() ?? 0.5);
    expect(d.due(0)).toBe(80); // +20
    expect(d.due(10)).toBe(80); // would be 50: waits behind the first
    expect(d.due(100)).toBe(160); // ±0
    expect(d.due(200)).toBe(240); // -20
  });
});
