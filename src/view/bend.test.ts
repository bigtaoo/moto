import { describe, expect, it } from 'vitest';
import { BANK_MAX, Bend, CREST_CAP, GRADE_CAP, K_CAP, SHAPES, START, type Zone } from './bend';

const ZONES: Zone[] = ['meadow', 'desert', 'autumn', 'snow', 'dusk'];
const LEN = 2400;
const BEFORE_CHECK = 300;

/** Worst curvature, heading, grade and crest curvature over the course, sampled a metre apart. */
function worst(b: Bend, from = -300, to = LEN + 600) {
  let k = 0;
  let s = 0;
  let g = 0;
  let c = 0;
  for (let z = from + 1; z < to - 1; z++) {
    k = Math.max(k, Math.abs(b.x(z + 1) - 2 * b.x(z) + b.x(z - 1)));
    s = Math.max(s, Math.abs(b.x(z + 1) - b.x(z)));
    g = Math.max(g, Math.abs(b.y(z + 1) - b.y(z)));
    c = Math.max(c, Math.abs(b.y(z + 1) - 2 * b.y(z) + b.y(z - 1)));
  }
  return { k, s, g, c };
}

describe('Bend (3.3.99)', () => {
  it('is straight and flat through the start and before it', () => {
    for (const zone of ZONES) {
      const b = new Bend(SHAPES[zone], 12345, LEN);
      for (const z of [-300, -60, 0, 60, 120]) {
        expect(b.x(z)).toBe(0);
        expect(b.y(z)).toBe(0);
      }
    }
  });

  it('draws the same road from the same seed and another from another', () => {
    const a = new Bend(SHAPES.autumn, 7, LEN);
    const b = new Bend(SHAPES.autumn, 7, LEN);
    const c = new Bend(SHAPES.autumn, 8, LEN);
    let diff = 0;
    for (let z = 0; z < LEN; z += 50) {
      expect(a.x(z)).toBe(b.x(z));
      expect(a.y(z)).toBe(b.y(z));
      diff += Math.abs(a.x(z) - c.x(z));
    }
    expect(diff).toBeGreaterThan(50);
  });

  it('keeps every zone under the caps, over many seeds', () => {
    for (const zone of ZONES) {
      for (let seed = 1; seed < 400; seed += 37) {
        const w = worst(new Bend(SHAPES[zone], seed, LEN));
        expect(w.k).toBeLessThanOrEqual(K_CAP + 1e-6);
        expect(w.s).toBeLessThanOrEqual(SHAPES[zone].sMax + 0.02);
        expect(w.g).toBeLessThanOrEqual(GRADE_CAP + 0.005);
        expect(w.c).toBeLessThanOrEqual(CREST_CAP + 0.0005);
      }
    }
  });

  it('actually bends and rolls in every zone', () => {
    for (const zone of ZONES) {
      let side = 0;
      let rise = 0;
      for (let seed = 1; seed < 200; seed += 41) {
        const b = new Bend(SHAPES[zone], seed, LEN);
        for (let z = 0; z < LEN; z += 10) {
          side = Math.max(side, Math.abs(b.x(z)));
          rise = Math.max(rise, Math.abs(b.y(z)));
        }
      }
      expect(side, zone).toBeGreaterThan(20);
      expect(rise, zone).toBeGreaterThan(zone === 'dusk' ? 0.5 : 1.5);
    }
  });

  it('gives each zone its own character', () => {
    const turns = (zone: Zone) => {
      let n = 0;
      for (let seed = 1; seed < 200; seed += 41) {
        const b = new Bend(SHAPES[zone], seed, LEN);
        for (let z = 200; z < LEN; z++) if (Math.abs(b.x(z + 1) - 2 * b.x(z) + b.x(z - 1)) > 0.003) n++;
      }
      return n;
    };
    const hills = (zone: Zone) => {
      let h = 0;
      for (let seed = 1; seed < 200; seed += 41) {
        const b = new Bend(SHAPES[zone], seed, LEN);
        for (let z = 0; z < LEN; z += 5) h = Math.max(h, Math.abs(b.y(z)));
      }
      return h;
    };
    expect(turns('autumn')).toBeGreaterThan(turns('meadow'));
    expect(hills('desert')).toBeGreaterThan(hills('dusk') * 2);
  });

  it('halves every offset for a player who asked for less motion', () => {
    const full = new Bend(SHAPES.desert, 99, LEN);
    const calm = new Bend(SHAPES.desert, 99, LEN, 0.5);
    for (let z = 0; z < LEN; z += 37) {
      expect(calm.x(z)).toBeCloseTo(full.x(z) / 2, 9);
      expect(calm.y(z)).toBeCloseTo(full.y(z) / 2, 9);
    }
  });

  it('banks each bend toward its inside, within the cap, and not at the start', () => {
    for (const zone of ZONES) {
      const b = new Bend(SHAPES[zone], 77, LEN);
      let most = 0;
      for (let z = -300; z < LEN + 600; z += 3) {
        const k = b.x(z + 1) - 2 * b.x(z) + b.x(z - 1);
        const bank = b.bank(z);
        expect(Math.abs(bank)).toBeLessThanOrEqual(BANK_MAX + 1e-9);
        if (Math.abs(k) > 1e-3) expect(Math.sign(bank)).toBe(Math.sign(k));
        most = Math.max(most, Math.abs(bank));
      }
      // level up to the metre before the first bend may begin, half a metre at a time
      for (let z = -BEFORE_CHECK; z <= START - 1; z += 0.5) expect(b.bank(z)).toBe(0);
      expect(most).toBeGreaterThan(0.03);
    }
    const calm = new Bend(SHAPES.autumn, 77, LEN, 0.5);
    const full = new Bend(SHAPES.autumn, 77, LEN);
    for (let z = 0; z < LEN; z += 37) expect(calm.bank(z)).toBeCloseTo(full.bank(z) / 2, 9);
    expect(Bend.STRAIGHT.bank(500)).toBe(0);
  });

  it('runs on straight past the ends of its tables', () => {
    const b = new Bend(SHAPES.meadow, 3, 500);
    const far = 500 + 1000;
    const d1 = b.x(far + 100) - b.x(far + 99);
    const d2 = b.x(far + 500) - b.x(far + 499);
    expect(d2).toBeCloseTo(d1, 9);
    expect(Bend.STRAIGHT.x(1e5)).toBe(0);
    expect(Bend.STRAIGHT.y(-1e5)).toBe(0);
  });
});
