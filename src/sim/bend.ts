// The shape of one course: how far the road centre sits sideways and how high it is at every distance z
// (doc 3.3.99, S06; in the sim since 3.3.114, S17). The sim's road is straight -- x across, z along, flat --
// and the view bends it by shearing: a sim point (x, y, z) is drawn at (-(x(z) + x), y(z) + lift(x, z) + y, z), where
// lift is the bank's (road.ts bankLift: the road tilted across in a bend, outside high, fading to level past
// the barriers). A shear never folds, however tight the bend, so every strip, tree and barrier lands somewhere
// sensible without a check.
//
// Built once per race from the zone and the race seed, as three tables a metre apart (sideways, height, bank),
// so the same race always has the same road and a look-up in the frame is a few array reads. Each zone has its own character (SHAPES):
// long straights and big sweepers on the meadow, dunes in the desert, S-bends through the autumn wood,
// rollers in the snow, a nearly flat coast road at dusk.
//
// No shader does this: the course is built into world space once, so materials, instancing, outlines,
// blob shadows, culling and every CPU projection agree because there is only the one formula (road.ts).
//
// 3.3.114 moved it here from the view: the World builds the race's course (World.bend) and the bends push
// everyone toward their outside (src/sim/corner.ts), so the road drawn is the road ridden. Being sim code
// it keeps to + - * /: the bends ease in and out along a polynomial (smootherstep) and the hills are
// polynomial bumps, where 3.3.99 used sin and cos, which are not bit-identical across engines.

import type { Division } from './ladder';
import { Prng } from './rng';

type Range = readonly [number, number];

/** One zone's road: the ranges the seed draws each bend and hill from. */
export interface BendShape {
  /** Peak curvature of a bend, 1/m (before the cap). */
  readonly k: Range;
  /** Length of one bend, easing in and out, m. */
  readonly bend: Range;
  /** Straight between two bends, m. */
  readonly straight: Range;
  /** The steepest the road may run across z (dx/dz). */
  readonly sMax: number;
  /** Chance the next bend swings back across the line rather than anywhere: S-bends. */
  readonly flip: number;
  /** Height of one crest or dip, m, and its length, m. */
  readonly hillA: Range;
  readonly hillL: Range;
  /** Level road between two hills, m. */
  readonly gap: Range;
  /** Chance a hill is a crest rather than a dip. */
  readonly crest: number;
  /** This zone's own cap on curvature, 1/m, under K_CAP (the rookie cup's road). */
  readonly kCap?: number;
}

/** No bend ever tighter than this (1/m), whatever a zone asks for: the road must stay readable (3.3.99). */
export const K_CAP = 1 / 120;
/** No crest sharper than this (1/m): from the landscape camera's 3.8 m the road stays in sight ~44 m on. */
export const CREST_CAP = 0.004;
/** No grade steeper than this. */
export const GRADE_CAP = 0.14;
/**
 * Banking: the road's cross-fall in a bend, as a slope across it (dy per m), BANK_PER_K per unit of curvature
 * and never more than BANK_MAX (5.7 degrees, at K_CAP). The outside of the bend is the high side.
 */
export const BANK_PER_K = 12;
export const BANK_MAX = 0.1;
/** Straight and level from the line, m, so the grid and the start arch sit square. */
export const START = 140;
/** The tables reach this far before the line and past the course's end, m; beyond them the road runs on straight. */
const BEFORE = 400;
const AFTER = 1000;

export type Zone = Division['env'];

/**
 * The race's road: the zone's own, except in the rookie cup (a new player's first races, the same span as
 * AI.firstCupBand), whose bends are held to well under half the meadow's (3.3.114).
 */
export function courseShape(env: Zone, rookieCup: boolean): BendShape {
  return rookieCup ? SHAPES.rookie : SHAPES[env];
}

export const SHAPES: Record<Zone | 'gentle' | 'rookie', BendShape> = {
  // long straights, wide bends, a few low rolls
  meadow: {
    k: [0.004, 0.006],
    bend: [130, 230],
    straight: [110, 260],
    sMax: 0.4,
    flip: 0.5,
    hillA: [2, 4],
    hillL: [170, 260],
    gap: [60, 200],
    crest: 0.6,
  },
  // long sweepers over big dunes
  desert: {
    k: [0.0035, 0.005],
    bend: [200, 340],
    straight: [80, 200],
    sMax: 0.45,
    flip: 0.5,
    hillA: [4, 8],
    hillL: [220, 320],
    gap: [20, 120],
    crest: 0.65,
  },
  // one bend into the next, mostly swinging back the other way
  autumn: {
    k: [0.006, 0.0082],
    bend: [90, 150],
    straight: [20, 80],
    sMax: 0.5,
    flip: 0.85,
    hillA: [2, 4],
    hillL: [150, 220],
    gap: [60, 160],
    crest: 0.6,
  },
  // short rollers one after another
  snow: {
    k: [0.004, 0.006],
    bend: [120, 200],
    straight: [60, 160],
    sMax: 0.4,
    flip: 0.6,
    hillA: [3, 5],
    hillL: [130, 180],
    gap: [0, 60],
    crest: 0.55,
  },
  // G18a. The quays: dead straight along the stacks, then a short hard corner round the end of one; flat
  harbour: {
    k: [0.0068, 0.0082],
    bend: [80, 130],
    straight: [120, 240],
    sMax: 0.45,
    flip: 0.6,
    hillA: [0.6, 1.4],
    hillL: [150, 220],
    gap: [140, 320],
    crest: 0.5,
  },
  // G18a. The car park: in and out between the rows, over the humps
  lot: {
    k: [0.0058, 0.0075],
    bend: [80, 130],
    straight: [10, 60],
    sMax: 0.4,
    flip: 0.95,
    hillA: [0.9, 1.8],
    hillL: [90, 130],
    gap: [30, 110],
    crest: 0.85,
  },
  // G18b. The airfield: a runway's length dead straight, then one long wide turn onto the next; as flat as roads get
  airport: {
    k: [0.0042, 0.0058],
    bend: [150, 240],
    straight: [180, 320],
    sMax: 0.42,
    flip: 0.45,
    hillA: [0.4, 1],
    hillL: [200, 300],
    gap: [180, 360],
    crest: 0.5,
  },
  // G18b. The funfair: round and round between the rides, one bend straight into the next, up and down with it
  park: {
    k: [0.0062, 0.0082],
    bend: [70, 120],
    straight: [0, 40],
    sMax: 0.55,
    flip: 0.75,
    hillA: [2, 4],
    hillL: [130, 190],
    gap: [10, 80],
    crest: 0.8,
  },
  // G18b. The proving ground: hard corners between short straights, and the hump test in between
  track: {
    k: [0.007, 0.0082],
    bend: [100, 170],
    straight: [40, 130],
    sMax: 0.5,
    flip: 0.6,
    hillA: [1.4, 2.6],
    hillL: [100, 140],
    gap: [40, 160],
    crest: 0.75,
  },
  // the coast road: long sweepers, nearly flat
  dusk: {
    k: [0.0045, 0.0065],
    bend: [180, 300],
    straight: [60, 160],
    sMax: 0.5,
    flip: 0.5,
    hillA: [0.8, 2],
    hillL: [200, 300],
    gap: [120, 300],
    crest: 0.5,
  },
  // the rookie cup (3.3.114): the meadow's hills, its bends opened out to a gentle sweep
  rookie: {
    k: [0.0012, 0.002],
    bend: [180, 280],
    straight: [140, 300],
    sMax: 0.25,
    flip: 0.5,
    hillA: [2, 4],
    hillL: [170, 260],
    gap: [60, 200],
    crest: 0.6,
    kCap: 0.0025,
  },
  // the launch field: about what every course had before 3.3.99
  gentle: {
    k: [0.0015, 0.0025],
    bend: [200, 300],
    straight: [100, 200],
    sMax: 0.25,
    flip: 0.5,
    hillA: [2, 4],
    hillL: [250, 350],
    gap: [100, 200],
    crest: 0.5,
  },
};

export class Bend {
  /** A straight, flat road: what is drawn before any course is built. */
  static readonly STRAIGHT = new Bend(null, 0, 0);

  readonly shape: BendShape | null;
  readonly seed: number;
  readonly length: number;

  private readonly xs: Float64Array;
  private readonly ys: Float64Array;
  private readonly bs: Float64Array;

  /**
   * `scale` multiplies every offset: 0.5 for a player who asked for less motion (MOTION.calm), which halves
   * every bend and hill. `shape` null is the straight road.
   */
  constructor(shape: BendShape | null, seed: number, length: number, scale = 1) {
    this.shape = shape;
    this.seed = seed;
    this.length = length;
    const n = BEFORE + Math.ceil(Math.max(0, length)) + AFTER + 1;
    this.xs = new Float64Array(shape ? n : 2);
    this.ys = new Float64Array(shape ? n : 2);
    this.bs = new Float64Array(shape ? n : 2);
    if (!shape) return;
    const rnd = new Prng(seed * 7919 + 17);
    lateral(shape, rnd, this.xs, scale);
    heights(shape, rnd, this.ys, scale);
    // the bank follows the curvature, so it eases in and out with the bend and halves with `scale`
    const xs = this.xs;
    for (let i = 1; i < n - 1; i++) {
      const b = BANK_PER_K * (xs[i + 1] - 2 * xs[i] + xs[i - 1]);
      this.bs[i] = Math.max(-BANK_MAX, Math.min(BANK_MAX, b));
    }
  }

  /** The same course with every offset times `scale` (the view's calm road). */
  scaled(scale: number): Bend {
    return new Bend(this.shape, this.seed, this.length, scale);
  }

  /**
   * Curvature at z, 1/m: how fast the heading turns, positive where the centre curves toward sim +x (whose
   * outside is sim -x). The second difference a metre either side, which on these metre tables is the
   * curvature at the marks, linear between them.
   */
  k(z: number): number {
    return look(this.xs, z + 1) - 2 * look(this.xs, z) + look(this.xs, z - 1);
  }

  /** Sideways offset of the road centre at z, m. */
  x(z: number): number {
    return look(this.xs, z);
  }

  /** Height of the road at z, m. */
  y(z: number): number {
    return look(this.ys, z);
  }

  /**
   * Cross-fall at z: how much the road rises per metre toward sim -x. Positive where the centre curves
   * toward sim +x (x'' > 0), whose outside is sim -x. Zero past the tables, where the road runs straight.
   */
  bank(z: number): number {
    const f = z + BEFORE;
    if (f <= 0 || f >= this.bs.length - 1) return 0;
    return look(this.bs, z);
  }
}

const span = (rnd: Prng, r: Range): number => r[0] + rnd.float() * (r[1] - r[0]);

/** Linear between the metre marks; past either end, on along the end's slope. */
function look(t: Float64Array, z: number): number {
  const f = z + BEFORE;
  const last = t.length - 1;
  if (f <= 0) return t[0] + (t[1] - t[0]) * f;
  if (f >= last) return t[last] + (t[last] - t[last - 1]) * (f - last);
  const i = Math.floor(f);
  return t[i] + (t[i + 1] - t[i]) * (f - i);
}

/** Smootherstep: 0 to 1 with no slope and no bend at either end; its slope 30u^2(1-u)^2 peaks at 15/8. */
const ease = (u: number): number => u * u * u * (10 + u * (6 * u - 15));
const EASE_PEAK = 15 / 8;
/**
 * A bump 0 to 1 to 0 with no slope at either end or at the top: a smoothstep up and the same one back down.
 * It bends by 24 at its feet and at its top alike (a single 16u^2(1-u)^2 bends twice as hard at its feet as at
 * its top, so a dip's rims would break the crest cap), and its steepest slope is 3.
 */
const bump = (u: number): number => {
  const t = u < 0.5 ? 2 * u : 2 - 2 * u;
  return t * t * (3 - 2 * t);
};
const BUMP_TOP = 24;
const BUMP_STEEP = 3;

/**
 * The road centre: straights and bends in turn. A bend eases its curvature in and out (smootherstep's
 * 30u^2(1-u)^2, about the sin^2 of 3.3.99), turning the road from one heading (dx/dz) to the next, drawn
 * within +-sMax. Index i is z = i - BEFORE.
 */
function lateral(s: BendShape, rnd: Prng, out: Float64Array, scale: number): void {
  const n = out.length;
  const cap = Math.min(K_CAP, s.kCap ?? K_CAP);
  let i = BEFORE + START;
  let x = 0;
  let h = 0; // heading, dx/dz
  const run = (to: number, at: (u: number) => number, len: number, from: number): void => {
    for (; i < to && i < n - 1; i++) {
      const hNext = at((i + 1 - from) / len);
      x += (h + hNext) / 2;
      h = hNext;
      out[i + 1] = x * scale;
    }
  };
  while (i < n - 1) {
    // the next heading: well away from this one, sometimes forced back across the line
    let target = (rnd.float() * 2 - 1) * s.sMax;
    if (rnd.float() < s.flip && h !== 0) target = -Math.sign(h) * Math.abs(target);
    if (Math.abs(target - h) < 0.15) target = h + (target >= h ? 0.15 : -0.15);
    if (Math.abs(target) > s.sMax) target = h - Math.sign(target) * 0.15;
    let d = target - h;
    let k = span(rnd, s.k);
    let len = (EASE_PEAK * Math.abs(d)) / k;
    if (len < s.bend[0]) len = s.bend[0];
    if (len > s.bend[1]) len = s.bend[1];
    k = (EASE_PEAK * Math.abs(d)) / len;
    if (k > cap) d = (Math.sign(d) * cap * len) / EASE_PEAK;
    const h0 = h;
    const from = i;
    // the integral of the eased curvature: h runs from h0 to h0 + d with no kink at either end
    run(i + Math.round(len), (u) => h0 + d * ease(u), len, from);
    const flat = h;
    run(i + Math.round(span(rnd, s.straight)), () => flat, 1, i);
  }
}

/** The road's height: level stretches and crests and dips (polynomial bumps), each held to the caps. */
function heights(s: BendShape, rnd: Prng, out: Float64Array, scale: number): void {
  const n = out.length;
  let i = BEFORE + START;
  while (i < n - 1) {
    i += Math.round(span(rnd, s.gap));
    const len = Math.round(span(rnd, s.hillL));
    const a = Math.min(span(rnd, s.hillA), (CREST_CAP * len * len) / BUMP_TOP, (GRADE_CAP * len) / BUMP_STEEP);
    const sign = rnd.float() < s.crest ? 1 : -1;
    for (let j = 0; j <= len && i + j < n; j++) out[i + j] = sign * a * scale * bump(j / len);
    i += len;
  }
}
