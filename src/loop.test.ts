import { describe, expect, it } from 'vitest';
import * as C from './sim/config';
import { Loop, newFeel, CATCH_MAX, CATCH_MIN, CATCH_S, MAX_DT, MAX_LAG_S, MAX_TICKS, SLOW } from './loop';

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

  it('catches up faster the further behind it is, at most CATCH_MAX times the pace', () => {
    const l = new Loop(0);
    const feel = newFeel();
    expect(l.scale(0.1, feel, false, 0)).toBe(0.1);
    expect(l.scale(0.1, feel, false, CATCH_S / 2)).toBeCloseTo(0.15);
    expect(l.scale(0.1, feel, false, 0.001)).toBeCloseTo(0.1 * (1 + CATCH_MIN)); // the tail closes too
    expect(l.scale(0.1, feel, false, 5)).toBeCloseTo(0.1 * CATCH_MAX);
    // too far behind, the effects stop holding it back
    feel.hitstop = 1;
    expect(l.scale(0.1, feel, false, MAX_LAG_S + 0.1)).toBeCloseTo(0.1 * CATCH_MAX);
  });

  // §3.3.138: the race runs on through a hitstop and a slow-motion beat; only the picture waits
  describe('the picture behind the race', () => {
    /** 60 frames a second; `effect` on frame `at`. Returns the race's and the picture's ticks every frame. */
    function play(frames: number, at: number, effect: (f: ReturnType<typeof newFeel>) => void) {
      const l = new Loop(0);
      const feel = newFeel();
      let live = 0;
      let shown = 0;
      const out: [number, number][] = [];
      for (let i = 0; i < frames; i++) {
        if (i === at) effect(feel);
        const dt = 1 / 60;
        const sdt = l.scale(dt, feel, false, l.lag(live - shown));
        l.run(dt, () => live++);
        l.show(
          sdt,
          () => shown < live,
          () => shown++,
        );
        out.push([live, shown]);
      }
      return out;
    }

    /** The frame from which the picture never shows an older tick than the race's again. */
    const levelFrom = (out: [number, number][]): number => {
      let i = out.length;
      while (i > 0 && out[i - 1][0] === out[i - 1][1]) i--;
      return i;
    };

    /** The picture's pace every frame against the real one, from where it draws (whole ticks and the fraction). */
    function paces(frames: number, at: number, effect: (f: ReturnType<typeof newFeel>) => void): number[] {
      const l = new Loop(0);
      const feel = newFeel();
      let live = 0;
      let shown = 0;
      let last = 0;
      const out: number[] = [];
      for (let i = 0; i < frames; i++) {
        if (i === at) effect(feel);
        const dt = 1 / 60;
        const sdt = l.scale(dt, feel, false, l.lag(live - shown));
        l.run(dt, () => live++);
        l.show(
          sdt,
          () => shown < live,
          () => shown++,
        );
        const at2 = (shown + l.seen) * C.DT;
        out.push((at2 - last) / dt);
        last = at2;
      }
      return out;
    }

    it('never runs the race slower, and never shows a tick the race has not run', () => {
      const out = play(240, 30, (f) => (f.slow = 0.6));
      const real = play(240, 30, () => {});
      expect(out.map((x) => x[0])).toEqual(real.map((x) => x[0]));
      for (const [live, shown] of out) expect(shown).toBeLessThanOrEqual(live);
    });

    it('stands the picture still in a hitstop and brings it level again soon after', () => {
      const out = play(120, 30, (f) => (f.hitstop = 0.1));
      expect(out[30 + 5][1]).toBe(out[30][1]); // still, five frames in
      expect(out[30 + 5][0]).toBeGreaterThan(out[30][0]); // ...while the race ran on
      const level = levelFrom(out);
      expect(level).toBeGreaterThan(0);
      expect(level - 30).toBeLessThan(45); // within three quarters of a second of the hit
    });

    // §3.3.165: out of the freeze and through the catch-up the picture's speed changes a little each frame;
    // it was 0 to 1.8 times the pace in one frame after a hitstop and 1.3 -> 1.9 -> 1 on closing
    it('eases out of a hitstop and a slow-motion beat, with no frame that lurches', () => {
      const hit = (f: ReturnType<typeof newFeel>) => (f.hitstop = 0.13);
      const slow = (f: ReturnType<typeof newFeel>) => (f.slow = 0.6);
      for (const effect of [hit, slow]) {
        const pace = paces(150, 30, effect);
        for (let i = 31; i < pace.length; i++) {
          expect(pace[i]).toBeLessThanOrEqual(CATCH_MAX + 0.01);
          expect(Math.abs(pace[i] - pace[i - 1])).toBeLessThan(0.35);
        }
        expect(pace[pace.length - 1]).toBeCloseTo(1);
      }
    });

    it('slows the picture in slow motion and makes the time up afterwards', () => {
      const out = play(240, 30, (f) => (f.slow = 0.6));
      const [l0, s0] = out[30 + 30]; // half a second in
      expect(l0 - s0).toBeGreaterThan(6);
      const level = levelFrom(out);
      expect(level).toBeGreaterThan(0);
      expect(level - 30).toBeLessThan(100);
      expect(level).toBeLessThan(out.length - 30); // ...and stays level
    });
  });
});
