import { describe, expect, it } from 'vitest';
import * as C from './sim/config';
import { Loop, newFeel, MAX_DT, MAX_TICKS, SLOW } from './loop';

describe('Loop', () => {
  it('caps a stalled frame', () => {
    const l = new Loop(0);
    expect(l.clock(16)).toEqual({ ms: 16, dt: 0.016 });
    expect(l.clock(5016)).toEqual({ ms: 5000, dt: MAX_DT });
  });

  it('runs whole ticks and keeps the rest for the view', () => {
    const l = new Loop(0);
    let n = 0;
    l.run(C.DT * 2.5, () => n++);
    expect(n).toBe(2);
    expect(l.alpha).toBeCloseTo(0.5);
    l.reset();
    expect(l.alpha).toBe(0);
  });

  it('never runs more than MAX_TICKS in a frame', () => {
    const l = new Loop(0);
    let n = 0;
    l.run(C.DT * 50, () => n++);
    expect(n).toBe(MAX_TICKS);
    expect(l.alpha).toBe(1);
  });

  it('stands still in a hitstop and slows in slow motion, unless calm', () => {
    const l = new Loop(0);
    const feel = newFeel();
    feel.hitstop = 0.05;
    expect(l.scale(0.03, feel, false)).toBe(0);
    expect(feel.hitstop).toBeCloseTo(0.02);
    feel.hitstop = 0;
    feel.slow = 1;
    expect(l.scale(0.1, feel, false)).toBeCloseTo(0.1 * SLOW);
    expect(l.scale(0.1, feel, true)).toBe(0.1);
    expect(feel.slow).toBeCloseTo(0.8);
    feel.slow = 0;
    expect(l.scale(0.1, feel, false)).toBe(0.1);
  });
});
