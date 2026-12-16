import { describe, expect, it, vi } from 'vitest';
import { Delay, Queue, lagParams } from './simLag';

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

  it('delivers in the order things went on, each at its time', () => {
    vi.useFakeTimers({ now: 0 });
    try {
      const q = new Queue(() => Date.now());
      const got: number[] = [];
      // the same due time put on from different moments: one timer each could fire these either way round
      q.put(100, () => got.push(1));
      vi.advanceTimersByTime(5);
      q.put(100, () => got.push(2));
      q.put(101, () => got.push(3));
      q.put(140, () => got.push(4));
      vi.advanceTimersByTime(94);
      expect(got).toEqual([]);
      vi.advanceTimersByTime(1);
      expect(got).toEqual([1, 2]);
      vi.advanceTimersByTime(1);
      expect(got).toEqual([1, 2, 3]);
      q.stopped = true; // a closed socket delivers nothing more
      vi.advanceTimersByTime(100);
      expect(got).toEqual([1, 2, 3]);
    } finally {
      vi.useRealTimers();
    }
  });
});
