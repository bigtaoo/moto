// The sky (S07, 3.3.102): a gradient dome, the sun, puffy clouds and two ridges of skyline, all in ONE mesh
// that stands round the camera. Its own chunk, fetched with the landmarks while the save loads (scenery.ts).
//
// Everything is built in a unit sphere and drawn without the depth buffer, first of all, in the order its
// triangles were laid down: dome, sun, clouds, the far ridge, the near one. Each frame the mesh is moved onto
// the camera and scaled to just inside its far plane, so whatever camera draws (the race's, the launch's, the
// highlight's) sees the same sky at the same angles. Nothing in it takes fog: at the horizon the dome is the
// fog's own colour (Env.sky), so the fogged ground meets it as it met the plain background before.
//
// The framing decides the sizes: the landscape camera sees up to about 18 degrees above the horizon and the
// portrait one about 12, so the sun, the clouds and the ridges all live below 12.

import * as THREE from 'three';
import { Prng } from '../sim/rng';
import type { Env, Skyline } from './env';

/** Clouds at each quality tier (times Env.clouds). */
const CLOUDS = [4, 6, 8, 10, 12, 14];
/**
 * Cloud drift (T09 3.3.128): each cloud swings round the vertical, back and forth over minutes, in the shader.
 * Its periods divide DRIFT_WRAP, so the clock handed to the shader can wrap without a jump.
 */
const PERIODS = [400, 450, 600, 720, 900];
const DRIFT_WRAP = 3600;
/** Columns round the skyline: one a degree, so a mesa's cliff is a degree or two wide. */
const COLS = 360;
const DEG = Math.PI / 180;
/** The dome's rings, degrees above the horizon: close together low down, where the frame sees them. */
const RINGS = [-90, -12, -3, 0, 2, 4, 7, 11, 16, 22, 30, 42, 58, 75, 90];
const SEGS = 32;

/** A point in the unit sphere at azimuth `az` (degrees right of the road's line, +z) and elevation `el`. */
function dir(az: number, el: number, r: number, out: THREE.Vector3): THREE.Vector3 {
  const ce = Math.cos(el * DEG);
  return out.set(-r * ce * Math.sin(az * DEG), r * Math.sin(el * DEG), r * ce * Math.cos(az * DEG));
}

/** Triangles and their corner colours, in drawing order. */
class Soup {
  readonly pos: number[] = [];
  readonly col: number[] = [];
  private readonly n = new THREE.Vector3();
  private readonly e1 = new THREE.Vector3();
  private readonly e2 = new THREE.Vector3();

  /** A triangle turned to face the centre (the camera), so the material can cull back faces. */
  face(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, ca: THREE.Color, cb = ca, cc = ca): void {
    this.n.crossVectors(this.e1.subVectors(b, a), this.e2.subVectors(c, a));
    const out = this.n.x * (a.x + b.x + c.x) + this.n.y * (a.y + b.y + c.y) + this.n.z * (a.z + b.z + c.z) > 0;
    if (out) this.raw(a, c, b, ca, cc, cb);
    else this.raw(a, b, c, ca, cb, cc);
  }

  raw(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, ca: THREE.Color, cb: THREE.Color, cc: THREE.Color): void {
    this.pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    this.col.push(ca.r, ca.g, ca.b, cb.r, cb.g, cb.b, cc.r, cc.g, cc.b);
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    return g;
  }
}

/** Heights of one ridge, degrees above the horizon, one per column (wrapping round). */
export function ridge(kind: Skyline, back: boolean, rnd: Prng): Float32Array {
  const h = new Float32Array(COLS);
  const ph = () => rnd.float() * 6.283;
  const [p1, p2, p3, p4] = [ph(), ph(), ph(), ph()];
  const rolling = (base: number, a: number) => (i: number) => {
    const t = (i / COLS) * 6.283;
    return base + a * (Math.sin(3 * t + p1) + 0.6 * Math.sin(7 * t + p2) + 0.3 * Math.sin(13 * t + p3));
  };
  /** Lumps at random places: `shape(d)` for d in -1..1 across one, the highest lump wins. */
  const lumps = (n: number, hR: [number, number], wR: [number, number], shape: (d: number) => number) => {
    for (let k = 0; k < n; k++) {
      const at = rnd.float() * COLS;
      const top = hR[0] + rnd.float() * (hR[1] - hR[0]);
      const w = wR[0] + rnd.float() * (wR[1] - wR[0]);
      for (let i = Math.floor(at - w); i <= Math.ceil(at + w); i++) {
        const d = (i - at) / w;
        if (d <= -1 || d >= 1) continue;
        const j = ((i % COLS) + COLS) % COLS;
        h[j] = Math.max(h[j], top * shape(d));
      }
    }
  };
  if (kind === 'hills') {
    const f = rolling(back ? 3.4 : 2.3, back ? 0.9 : 0.75);
    for (let i = 0; i < COLS; i++) h[i] = Math.max(0.6, f(i));
  } else if (kind === 'woods') {
    const f = rolling(back ? 3 : 2.1, back ? 0.7 : 0.6);
    for (let i = 0; i < COLS; i++) {
      const crowns = Math.sqrt(Math.abs(Math.sin((i / COLS) * 6.283 * 45 + p4)));
      h[i] = Math.max(0.6, f(i) + (back ? 0.25 : 0.45) * crowns);
    }
  } else if (kind === 'mesas') {
    h.fill(back ? 1.1 : 0.7);
    // flat tops and cliffs: a trapezoid whose top is 70% of its width
    const mesa = (d: number) => Math.min(1, (1 - Math.abs(d)) / 0.3);
    if (back) lumps(9, [2.4, 4], [8, 18], mesa);
    else lumps(11, [3.2, 6.5], [3, 9], mesa);
  } else if (kind === 'peaks') {
    const f = rolling(back ? 2.2 : 1.6, 0.5);
    for (let i = 0; i < COLS; i++) h[i] = f(i);
    // sharp tops: |d| linear, with a little saw on the flanks
    const peak = (d: number) => (1 - Math.abs(d)) * (0.92 + 0.08 * Math.abs(Math.sin(d * 9)));
    if (back) lumps(16, [6, 10.5], [7, 14], peak);
    else lumps(14, [4, 8], [4, 9], peak);
  } else if (kind === 'town') {
    // blocks, some of them towers
    h.fill(back ? 1 : 0.6);
    lumps(back ? 60 : 70, back ? [1.6, 5] : [1, 3], [0.7, 2.4], () => 1);
  } else {
    // the sea: a line just above the horizon, and a few islands
    h.fill(0.15);
    const isle = (d: number) => Math.sqrt(1 - d * d);
    if (back) lumps(4, [0.7, 1.4], [3, 6], isle);
    else lumps(4, [1, 2.6], [2, 5], isle);
  }
  return h;
}

/**
 * A cloud: round puffs (x, y, radius), one unit wide along x, cut flat at y = 0, back ones first so the
 * front ones' shaded undersides draw over them. 3.3.122: these were piles of boxes, and seen square-on a box
 * is a white rectangle -- on r58 a player took the sky for a texture that had failed to load.
 */
const PUFFS: [number, number, number][][] = [
  [
    [-0.33, 0.06, 0.13],
    [0.34, 0.05, 0.12],
    [-0.1, 0.12, 0.22],
    [0.16, 0.1, 0.19],
    [-0.36, 0.0, 0.11],
    [0.02, 0.02, 0.15],
    [0.38, 0.0, 0.1],
  ],
  [
    [-0.28, 0.08, 0.15],
    [0.1, 0.16, 0.24],
    [0.36, 0.04, 0.12],
    [-0.12, 0.04, 0.16],
    [0.24, 0.02, 0.14],
    [-0.4, 0.0, 0.09],
  ],
  [
    [-0.2, 0.1, 0.19],
    [0.18, 0.08, 0.17],
    [-0.4, 0.02, 0.1],
    [0.4, 0.02, 0.09],
    [0.0, 0.03, 0.14],
  ],
];
/** Rim points round a puff. */
const ARC = 16;
/** Height of the tallest puff top (PUFFS): where a cloud's colour reaches its brightest. */
const TOP = 0.4;

/** One zone's sky: its geometry, and where each cloud's vertices start (and, last, where the clouds end). */
export interface Built {
  geo: THREE.BufferGeometry;
  clouds: number[];
}

export class Sky {
  readonly mesh: THREE.Mesh;
  private env: Env | null = null;
  private clouds = -1;
  /** Vertex starts of this zone's clouds (see Built), and their positions as built, to put back. */
  private cut: number[] = [];
  private full = new Float32Array(0);
  /** Seconds for the clouds' drift (see PERIODS), wrapped. */
  private readonly clock = { value: 0 };

  constructor() {
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, depthTest: false, depthWrite: false });
    // a cloud's corners carry (rate, phase, reach); everything else carries zeros and stays put
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uDrift = this.clock;
      sh.vertexShader = `attribute vec3 drift;\nuniform float uDrift;\n${sh.vertexShader}`.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float dA = drift.z * sin(drift.x * uDrift + drift.y);
        float dc = cos(dA), ds = sin(dA);
        transformed.xz = mat2(dc, ds, -ds, dc) * transformed.xz;`,
      );
    };
    mat.customProgramCacheKey = () => 'sky-drift';
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat);
    this.mesh.renderOrder = -1000;
    this.mesh.frustumCulled = false;
    this.mesh.name = 'sky';
  }

  /**
   * Before each frame: build a new zone's sky (with the top tier's clouds), show as many clouds as this tier
   * has, then stand round the camera just inside its far plane. A tier change, which comes when frames are
   * already slow, rewrites only the clouds' share of one buffer.
   */
  follow(cam: THREE.PerspectiveCamera, env: Env, tier: number, t = 0): void {
    this.clock.value = t % DRIFT_WRAP;
    if (env !== this.env) {
      this.env = env;
      this.clouds = -1;
      this.mesh.geometry.dispose();
      const b = build(env, Math.round(CLOUDS[CLOUDS.length - 1] * env.clouds));
      this.mesh.geometry = b.geo;
      this.cut = b.clouds;
      const pos = b.geo.getAttribute('position') as THREE.BufferAttribute;
      this.full = (pos.array as Float32Array).slice(b.clouds[0] * 3, b.clouds[b.clouds.length - 1] * 3);
    }
    const n = Math.min(Math.round(CLOUDS[tier] * env.clouds), this.cut.length - 1);
    if (n !== this.clouds) {
      this.clouds = n;
      this.show(n);
    }
    this.mesh.position.copy(cam.position);
    this.mesh.scale.setScalar(cam.far * 0.9);
  }

  /** The first `n` clouds as built; the rest folded to a point, where they draw nothing. */
  private show(n: number): void {
    const pos = this.mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    const a = pos.array as Float32Array;
    const from = this.cut[0] * 3;
    const keep = this.cut[n] * 3;
    const end = this.cut[this.cut.length - 1] * 3;
    a.set(this.full.subarray(0, keep - from), from);
    a.fill(0, keep, end);
    pos.clearUpdateRanges();
    pos.addUpdateRange(from, end - from);
    pos.needsUpdate = true;
  }
}

/** Stars, each a speck of two triangles, laid down after the dome so they draw over it. */
function stars(s: Soup, sky: THREE.Color, a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3): void {
  const rnd = new Prng(0x57a75);
  const k = new THREE.Color();
  const white = new THREE.Color(0xf4f6ff);
  for (let i = 0; i < 220; i++) {
    const az = rnd.float() * 360;
    const el = 3 + 60 * rnd.float() ** 1.6;
    const r = (0.08 + rnd.float() * 0.12) * (1 + el / 40);
    k.copy(sky).lerp(white, Math.min(1, 0.35 + el / 25) * (0.5 + rnd.float() * 0.5));
    dir(az, el + r, 0.99, a);
    dir(az - r, el, 0.99, b);
    dir(az + r, el, 0.99, c);
    s.face(a, b, c, k);
    dir(az, el - r, 0.99, a);
    s.face(a, c, b, k);
  }
}

/** The whole sky for one zone with `clouds` clouds, as one geometry in drawing order. */
export function build(env: Env, clouds: number): Built {
  const s = new Soup();
  const sky = new THREE.Color(env.sky);
  const zen = new THREE.Color(env.zenith);
  const at = (el: number, out: THREE.Color) =>
    el <= 0 ? out.copy(sky) : out.copy(sky).lerp(zen, 1 - (1 - Math.min(el, 50) / 50) ** 2);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const d = new THREE.Vector3();
  const k1 = new THREE.Color();
  const k2 = new THREE.Color();

  // the dome
  for (let r = 0; r < RINGS.length - 1; r++) {
    at(RINGS[r], k1);
    at(RINGS[r + 1], k2);
    for (let i = 0; i < SEGS; i++) {
      const az0 = (i / SEGS) * 360;
      const az1 = ((i + 1) / SEGS) * 360;
      dir(az0, RINGS[r], 1, a);
      dir(az1, RINGS[r], 1, b);
      dir(az1, RINGS[r + 1], 1, c);
      dir(az0, RINGS[r + 1], 1, d);
      s.face(a, b, c, k1, k1, k2);
      s.face(a, c, d, k1, k2, k2);
    }
  }

  // a night's stars (T09): specks over the dome, thicker and dimmer toward the horizon's haze
  if (env.time === 'night') stars(s, sky, a, b, c);

  // the sun: a halo halfway to the sky round it, then the disc
  const [sAz, sEl, sR] = env.sunAt;
  const sun = new THREE.Color(env.sunDisc);
  const halo = at(sEl, new THREE.Color()).lerp(sun, 0.45);
  const centre = dir(sAz, sEl, 0.97, new THREE.Vector3());
  const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), centre).normalize();
  const up = new THREE.Vector3().crossVectors(centre, right).normalize();
  for (const [rad, col] of [
    [sR * 1.7, halo],
    [sR, sun],
  ] as const) {
    const w = Math.tan(rad * DEG) * 0.97;
    for (let i = 0; i < 24; i++) {
      const t0 = (i / 24) * 6.283;
      const t1 = ((i + 1) / 24) * 6.283;
      b.copy(centre)
        .addScaledVector(right, Math.cos(t0) * w)
        .addScaledVector(up, Math.sin(t0) * w);
      c.copy(centre)
        .addScaledVector(right, Math.cos(t1) * w)
        .addScaledVector(up, Math.sin(t1) * w);
      s.face(centre, b, c, col);
    }
  }

  // clouds: flat puffs standing square to the centre, lit from above. A corner's colour is half where it
  // stands in the whole cloud (dark underside, bright top) and half where it stands on its own puff, so a
  // front puff's lower rim shows against the puff behind it.
  // a time of day (daytime.ts) keeps its zone's clouds and ridges where they were: the dice go by the day's colours
  const day = env.day ?? env;
  const rnd = new Prng(day.sky ^ 0x5eed);
  const top = new THREE.Color(env.cloud);
  const under = top.clone().lerp(sky, 0.3).multiplyScalar(0.86);
  const m = new THREE.Matrix4();
  const sc = new THREE.Matrix4();
  const toward = new THREE.Vector3();
  const tone = (y: number, own: number, out: THREE.Color) =>
    out.copy(under).lerp(top, Math.min(1, 0.5 * Math.min(1, Math.max(0, y) / TOP) + 0.5 * own) ** 0.8);
  const [cc, ca, cb] = [new THREE.Color(), new THREE.Color(), new THREE.Color()];
  const starts: number[] = [];
  for (let i = 0; i < clouds; i++) {
    starts.push(s.pos.length / 3);
    const az = rnd.float() < 0.7 ? (rnd.float() - 0.5) * 140 : rnd.float() * 360;
    const el = 3 + rnd.float() * 7.5;
    const width = (7 + rnd.float() * 9) * DEG * 0.95;
    const puffs = PUFFS[rnd.int(PUFFS.length)];
    const flip = rnd.float() < 0.5 ? -1 : 1;
    dir(az, el, 0.95, toward);
    // square to the centre, its x along the horizon
    m.lookAt(toward, new THREE.Vector3(), new THREE.Vector3(0, 1, 0));
    m.setPosition(toward);
    m.multiply(sc.makeScale(width * flip, width, width));
    for (const [x, y, r] of puffs) {
      a.set(x, Math.max(0, y), 0).applyMatrix4(m);
      tone(y, 0.62, cc);
      for (let k = 0; k < ARC; k++) {
        const t0 = (k / ARC) * Math.PI * 2;
        const t1 = ((k + 1) / ARC) * Math.PI * 2;
        const y0 = y + Math.sin(t0) * r;
        const y1 = y + Math.sin(t1) * r;
        b.set(x + Math.cos(t0) * r, Math.max(0, y0), 0).applyMatrix4(m);
        c.set(x + Math.cos(t1) * r, Math.max(0, y1), 0).applyMatrix4(m);
        tone(y0, (Math.sin(t0) + 1) / 2, ca);
        tone(y1, (Math.sin(t1) + 1) / 2, cb);
        s.face(a, b, c, cc, ca, cb);
      }
    }
  }
  starts.push(s.pos.length / 3);
  // their drift: a dice of its own, so the clouds keep the shapes and places they had
  const swing = new Prng(day.sky ^ 0xd21f7);
  const drift: number[] = new Array(starts[0] * 3).fill(0);
  for (let i = 0; i < clouds; i++) {
    const rate = (Math.PI * 2) / PERIODS[swing.int(PERIODS.length)];
    const phase = swing.float() * Math.PI * 2;
    const reach = (14 + swing.float() * 14) * DEG;
    for (let v = starts[i]; v < starts[i + 1]; v++) drift.push(rate, phase, reach);
  }

  // the skyline: the far ridge paler and higher, then the near one over it
  const far = new THREE.Color(env.far);
  // the peaks' snow takes the time's light: pink at dusk, blue-grey under the moon
  const snow = new THREE.Color(0xf4f8fc);
  if (env.day) snow.lerp(top, 0.5);
  const rr = new Prng(day.far ^ 0x51e7);
  for (const back of [true, false]) {
    const h = ridge(env.skyline, back, rr);
    const body = far.clone().lerp(sky, back ? 0.5 : 0);
    const foot = body.clone().lerp(sky, 0.7);
    const R = back ? 0.92 : 0.9;
    for (let i = 0; i < COLS; i++) {
      // a town's walls are straight up: each column is flat across
      const j = env.skyline === 'town' ? i : (i + 1) % COLS;
      const az0 = (i / COLS) * 360;
      const az1 = ((i + 1) / COLS) * 360;
      // snow on whatever stands above 6 degrees, from a quarter of the way down
      const cap0 = env.skyline === 'peaks' && h[i] > 6 ? h[i] * 0.78 : h[i];
      const cap1 = env.skyline === 'peaks' && h[j] > 6 ? h[j] * 0.78 : h[j];
      const capped = cap0 < h[i] || cap1 < h[j];
      dir(az0, -3, R, a);
      dir(az1, -3, R, b);
      dir(az1, cap1, R, c);
      dir(az0, cap0, R, d);
      s.face(a, b, c, foot, foot, body);
      s.face(a, c, d, foot, body, body);
      dir(az0, h[i], R, a);
      dir(az1, h[j], R, b);
      const top = capped ? snow : body;
      s.face(d, c, b, cap1 < h[j] || cap0 < h[i] ? top : body, top, top);
      s.face(d, b, a, top, top, top);
    }
  }
  const geo = s.geometry();
  drift.length = s.pos.length;
  drift.fill(0, starts[starts.length - 1] * 3);
  geo.setAttribute('drift', new THREE.Float32BufferAttribute(drift, 3));
  return { geo, clouds: starts };
}
