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
 * Pulses confirming `fpb` ticks each, one every `fpb` × 33.3 ms (§3.3.143's relay sends 1; the old one sent 3
 * every 100 ms), arriving `delay(k)` ms late; a 60 fps picture. Returns the picture's step every frame
 * (ticks), and its gap to the target at the end.
 */
function run(secs: number, delay: (k: number) => number, fpb = 1, frameMs = 1000 / 60) {
  const p = new Pacer(fpb);
  const every = (fpb * 1000) / 30;
  const pulses: { at: number; to: number }[] = [];
  for (let k = 1; k * every <= secs * 1000 + 2000; k++) pulses.push({ at: k * every + delay(k), to: k * fpb });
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
  it.each([
    [1, 40],
    [3, 80],
  ])('plays %i-tick pulses jittered by up to %i ms at an even 30 ticks a second, never standing still', (fpb, ms) => {
    const r = rng(7);
    const { steps } = run(22, () => r() * ms, fpb);
    // from 2 s on: every frame moves the picture on, and no faster than a quarter over the 0.5 ticks a 60 fps
    // frame is. With no margin (§3.3.143) the latest pulses find the picture at the newest tick, and it is
    // held back a little there: at most 1 frame in 40 runs under three quarters pace, none under 40 %.
    const settled = steps.slice(120);
    for (const s of settled) {
      expect(s).toBeGreaterThan(0.5 * 0.4);
      expect(s).toBeLessThan(0.5 * 1.25);
    }
    expect(settled.filter((s) => s < 0.5 * 0.75).length).toBeLessThan(settled.length / 40);
  });

  it('sits no further behind the newest tick than the pulse and the jitter it has seen (§3.3.143)', () => {
    const r = rng(3);
    const { pacer } = run(10, () => r() * 40);
    // newest pulse (to 300, at 10 000 ms + up to 40) less the pulse's 1 tick and ~1.2 ticks of jitter
    expect(300 - pacer.target(10_000)).toBeLessThan(3);
  });

  it('comes back level after the network holds pulses back for 0.8 s, with no gap left over', () => {
    // pulses 150-173 are held until the 174th is due: the classic burst
    const { gap, stalled } = run(12, (k) => (k >= 150 && k < 174 ? ((174 - k) * 100) / 3 : 10));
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
