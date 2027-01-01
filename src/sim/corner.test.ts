import { describe, expect, it } from 'vitest';
import * as C from './config';
import { Bend, SHAPES } from './bend';
import { bendDrift } from './corner';
import { World } from './world';

// 3.3.114 (S17): the bends carry everyone toward their outside.

/** A point on the course where the curve is at its sharpest, and which way it turns there. */
function sharpest(w: World): number {
  let at = 0;
  for (let z = 0; z < w.length; z += 2) if (Math.abs(w.bend.k(z)) > Math.abs(w.bend.k(at))) at = z;
  return at;
}

/** Peak curvature of a shape over many seeds. */
function peakK(shape: keyof typeof SHAPES): number {
  let k = 0;
  for (let seed = 1; seed < 400; seed += 23) {
    const b = new Bend(SHAPES[shape], seed, 2400);
    for (let z = 0; z < 2400; z += 2) k = Math.max(k, Math.abs(b.k(z)));
  }
  return k;
}

/**
 * The player on the outside edge of the sharpest bend, hands off the keys, for one tick: where the bike ends
 * up and how fast it is going, on the course's curve and on a straight road from the same state.
 */
function atEdge(seed: number, div: number, straight: boolean): { x: number; edge: number; speed: number } {
  const w = new World({ seed, div });
  if (straight) (w as { bend: Bend }).bend = Bend.STRAIGHT;
  for (let t = 0; t < C.TICK_HZ * 3; t++) w.step();
  const p = w.player;
  const z = sharpest(new World({ seed, div }));
  const out = -Math.sign(new World({ seed, div }).bend.k(z));
  const [lo, hi] = w.road.bounds(p.x, z);
  const edge = out > 0 ? hi : lo;
  w.cars.length = 0;
  for (const r of w.riders) if (!r.isPlayer) r.z = z - 500;
  p.z = p.pz = z;
  p.x = p.px = edge - out * 0.01;
  p.speed = 30;
  w.input.steer = 0;
  w.input.targetX = null;
  w.step();
  return { x: p.x, edge, speed: p.speed };
}

describe('bends carry riders outward (3.3.114)', () => {
  it('reads the course off the same curve the view draws', () => {
    const w = new World({ seed: 41 });
    const b = new Bend(SHAPES[w.div.env], 41, w.length);
    for (let z = 0; z < w.length; z += 97) expect(w.bend.x(z)).toBe(b.x(z));
  });

  it('keeps the rookie cup nearly straight, and only the rookie cup', () => {
    expect(peakK('rookie')).toBeLessThan(peakK('meadow') / 2);
    for (const rookie of [0, 1, 2]) expect(new World({ seed: 5, rookie }).bend.shape).toBe(SHAPES.rookie);
    expect(new World({ seed: 5, rookie: 3 }).bend.shape).not.toBe(SHAPES.rookie);
    expect(new World({ seed: 5, rookie: 0, chase: true }).bend.shape).not.toBe(SHAPES.rookie);
  });

  it('pushes toward the outside, harder with speed, less on a nimbler ride', () => {
    const w = new World({ seed: 41 });
    const z = sharpest(w);
    const k = w.bend.k(z);
    const base = C.PLAYER_BASE.steer;
    const d = bendDrift(w, z, 20, base);
    // the road centre moves toward sim +x where k > 0, so its outside is -x
    expect(Math.sign(d)).toBe(-Math.sign(k));
    expect(Math.abs(bendDrift(w, z, 10, base))).toBeCloseTo(Math.abs(d) / 4, 6);
    // a steering upgrade of half again holds a third of the push off
    expect(bendDrift(w, z, 20, base * 1.5)).toBeCloseTo(d / 1.5, 6);
    expect(Math.abs(bendDrift(w, z, 1000, base))).toBe(C.BEND.max);
    expect(bendDrift(w, 50, 20, base)).toBe(0); // straight through the start
  });

  it('carries a rider to the barrier or the cones, never into them', () => {
    for (const div of [0, 2, 4]) {
      for (const seed of [3, 17, 41]) {
        const bent = atEdge(seed, div, false);
        const flat = atEdge(seed, div, true);
        // it got there, and no further: no scrape, so not a hair of speed lost to one
        expect(Math.abs(bent.x - bent.edge)).toBeLessThan(1e-9);
        expect(bent.speed).toBe(flat.speed);
      }
    }
  });

  it('has the AI lean into a bend early, so it holds its line better', () => {
    /** Mean distance an AI rider sits off the line it wants, in the sharper half of the bends. */
    const offLine = (lead: number): number => {
      const keep = C.BEND.lead;
      C.BEND.lead = lead;
      try {
        let sum = 0;
        let n = 0;
        for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) {
          const w = new World({ seed, div: 3 });
          for (let t = 0; t < C.TICK_HZ * 90; t++) {
            w.cars.length = 0;
            w.step();
            w.events.length = 0;
            for (const r of w.riders) {
              if (r.isPlayer || r.state !== 'ride' || r.airT > 0 || Math.abs(w.bend.k(r.z)) < 0.003) continue;
              sum += Math.abs(r.x - r.wantX);
              n++;
            }
          }
        }
        return sum / n;
      } finally {
        C.BEND.lead = keep;
      }
    };
    expect(offLine(1)).toBeLessThan(offLine(0) * 0.8);
  });
});
