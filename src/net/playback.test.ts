import { describe, expect, it } from 'vitest';
import { Pacer } from './playback';

/** A seeded 0..1, so a jittered run is the same every time. */
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

/**
 * Pulses every 100 ms confirming 3 ticks each, arriving `delay(k)` ms late; a 60 fps picture. Returns the
 * picture's step every frame (ticks), and its gap to the target at the end.
 */
function run(secs: number, delay: (k: number) => number, frameMs = 1000 / 60) {
  const p = new Pacer(3);
  const pulses: { at: number; to: number }[] = [];
  for (let k = 1; k * 100 <= secs * 1000 + 2000; k++) pulses.push({ at: k * 100 + delay(k), to: k * 3 });
  pulses.sort((a, b) => a.at - b.at);
  let avail = 0;
  let next = 0;
  const steps: number[] = [];
  const stalled: number[] = [];
  let prev = 0;
  for (let now = 0; now <= secs * 1000; now += frameMs) {
    while (next < pulses.length && pulses[next].at <= now) {
      avail = Math.max(avail, pulses[next].to);
      p.arrive(pulses[next].to, pulses[next].at);
      next++;
    }
    const pos = p.advance(frameMs / 1000, now, avail);
    steps.push(pos - prev);
    if (pos >= avail && now > 2000) stalled.push(now);
    prev = pos;
  }
  return { steps, stalled, gap: p.target(secs * 1000) - prev, pacer: p };
}

describe('Pacer (T16, §3.3.141)', () => {
  it('plays jittered 100 ms pulses at an even 30 ticks a second, never waiting on one', () => {
    const r = rng(7);
    const { steps, stalled } = run(22, () => r() * 80);
    // from 2 s on: every frame moves the picture on, within a quarter of the 0.5 ticks a 60 fps frame is
    const settled = steps.slice(120);
    expect(stalled).toEqual([]);
    for (const s of settled) {
      expect(s).toBeGreaterThan(0.5 * 0.75);
      expect(s).toBeLessThan(0.5 * 1.25);
    }
  });

  it('comes back level after the network holds pulses back for 0.8 s, with no gap left over', () => {
    // pulses 50-57 are held until the 58th is due: the classic burst
    const { gap, stalled } = run(12, (k) => (k >= 50 && k < 58 ? (58 - k) * 100 : 10));
    expect(stalled.length).toBeGreaterThan(0); // it did have to wait: the ticks were not there
    expect(Math.abs(gap)).toBeLessThan(1);
  });

  it('catches up from just under a second behind as surely as from far behind', () => {
    for (const behind of [10, 25, 29, 60]) {
      const p = new Pacer(3);
      for (let k = 1; k <= 30; k++) p.arrive(k * 3, k * 100);
      p.pos = p.target(3000) - behind;
      let now = 3000;
      for (let f = 0; f < 60 * 6; f++) {
        now += 1000 / 60;
        if (now % 100 < 1000 / 60) p.arrive(Math.floor(now / 100) * 3, now);
        p.advance(1 / 60, now, 1e9);
      }
      expect(Math.abs(p.target(now) - p.pos)).toBeLessThan(1);
    }
  });

  it('stands still through a hitstop and makes the time up after', () => {
    const p = new Pacer(3);
    for (let k = 1; k <= 30; k++) p.arrive(k * 3, k * 100);
    p.pos = p.target(3000);
    const before = p.pos;
    p.advance(0, 3100, 1e9);
    expect(p.pos).toBe(before);
    let now = 3100;
    for (let f = 0; f < 120; f++) {
      now += 1000 / 60;
      p.advance(1 / 60, now, 1e9);
    }
    expect(Math.abs(p.target(now) - p.pos)).toBeLessThan(0.5);
  });
});
