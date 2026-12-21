// §3.3.163: every sound made in ./synth comes out as a usable sample buffer -- finite, not silent, peaking
// under full scale (norm), short enough to sit in the voice budget, and ending quiet (make's fade) so a
// buffer cut off at its end does not click.

import { describe, expect, it } from 'vitest';
import { SYNTHS } from './synth';

const SR = 48000;

describe('the made sounds', () => {
  for (const [name, gen] of Object.entries(SYNTHS)) {
    it(`${name}: finite, audible, under full scale, at most 1.2 s, fades out`, () => {
      const b = gen(SR);
      let peak = 0;
      for (const v of b) {
        expect(Number.isFinite(v)).toBe(true);
        peak = Math.max(peak, Math.abs(v));
      }
      expect(peak).toBeGreaterThan(0.3);
      expect(peak).toBeLessThanOrEqual(0.9 + 1e-6);
      expect(b.length / SR).toBeLessThanOrEqual(1.2);
      expect(Math.abs(b[b.length - 1])).toBeLessThan(0.01);
    });
  }
});
