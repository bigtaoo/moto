import * as THREE from 'three';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { RACE_LEN, ROAD_HALF } from '../../sim/config';
import { CUT } from '../../sim/roadConfig';
import { NEW_ROADS, ROAD_HAZARD } from '../../sim/roads';
import { Bend, SHAPES } from '../../sim/bend';
import { Prng } from '../../sim/rng';
import { Road } from '../../sim/road';
import { stage } from '../../sim/ladder';
import { Chunks } from '../chunks';
import { type TIMES, lit } from '../daytime';
import { ENVS, type Mark, type PackMark } from '../env';
import { Landmarks, PROPS, RULES, type Rule, plan } from '../landmarks';
import { useBend } from '../road';
import { KINDS, MAX, WeatherPool } from '../weather';
import { airport } from './airport';
import { harbour } from './harbour';
import { lot } from './lot';
import type { ZonePack } from './pack';
import { admit, dressing, loadPacks, pack, wet, wrong } from './packs';
import { park } from './park';
import { track } from './track';

// G18a, G18b: the roads the licence classes bring. How they look is judged by eye; these hold what the eye can miss
// on one course and not another: nothing stands on the road or a trail, the same race is dressed the same, and
// the models stay inside what the old roads' cost.

type Zone = 'harbour' | 'lot' | 'airport' | 'park' | 'track';
const PACKS: [Zone, number, ZonePack][] = [
  ['harbour', 5, harbour],
  ['lot', 6, lot],
  ['airport', 7, airport],
  ['park', 8, park],
  ['track', 9, track],
];

function course(zone: Zone, road: number, seed: number) {
  const st = stage(0, 0, 0, 0, road);
  const r = new Road(RACE_LEN, st, new Prng(seed * 23 + 7));
  return { env: ENVS[zone], road: r, bend: new Bend(SHAPES[zone], seed, RACE_LEN) };
}

const dressed = (p: ZonePack, zone: Zone, road: number, seed: number) => {
  const c = course(zone, road, seed);
  const all = plan(c.env, seed, RACE_LEN, c.road, p);
  const C = new Chunks();
  const d = dressing(p, all, { env: c.env, seed, length: RACE_LEN, tier: 5 }, c.road);
  d.dress(C);
  return { C, all, d, road: c.road };
};

/** Every instance's box in a dressing, in world coordinates. */
function boxes(C: Chunks): THREE.Box3[] {
  const out: THREE.Box3[] = [];
  const m = new THREE.Matrix4();
  for (const mesh of C.group.children)
    if (mesh instanceof THREE.InstancedMesh) {
      mesh.geometry.computeBoundingBox();
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, m);
        out.push((mesh.geometry.boundingBox as THREE.Box3).clone().applyMatrix4(m));
      }
    }
  return out;
}

beforeAll(async () => {
  await loadPacks(5);
});
afterEach(() => useBend(Bend.STRAIGHT));

describe('the roads of the licence classes (G18a)', () => {
  it('are fetched by class: none in D, the harbour and the rain from C, the car park from B, the rest from A up', () => {
    expect(NEW_ROADS.map((r) => r.env)).toEqual(PACKS.map(([zone]) => zone));
    for (const [zone, , p] of PACKS) expect(pack(zone), zone).toBe(p);
    expect(pack('meadow')).toBeUndefined();
    expect(wet()?.Water).toBeTypeOf('function');
    expect(wrong()?.WrongLook).toBeTypeOf('function');
  });

  it.each(PACKS)(
    '%s: every landmark of its own has a rule and a model, and stands along the course',
    (zone, road, p) => {
      const { env, road: r } = course(zone, road, 5);
      for (const k of env.marks as PackMark[]) {
        expect(p.rules[k], k).toBeDefined();
        expect(p.models[k], k).toBeDefined();
      }
      const kinds = new Set(plan(env, 5, RACE_LEN, r, p).map((s) => s.kind));
      for (const k of [...env.marks, ...PROPS] as Mark[]) expect(kinds.has(k), k).toBe(true);
    },
  );

  it.each(PACKS)('%s: nothing but its common props is planned without the pack’s rules', (zone, road) => {
    const { env, road: r } = course(zone, road, 5);
    const own = env.marks as PackMark[];
    const kept = own.map((k) => RULES[k]);
    for (const k of own) delete RULES[k];
    const kinds = new Set(plan(env, 5, RACE_LEN, r).map((s) => s.kind));
    own.forEach((k, i) => (RULES[k] = kept[i] as Rule));
    expect([...kinds].sort()).toEqual([...PROPS].sort());
  });

  it.each(PACKS)('%s: landmarks and dressing keep off the road, the trails and one another', (zone, road, p) => {
    for (let seed = 1; seed <= 12; seed++) {
      const { C, all, road: r } = dressed(p, zone, road, seed);
      for (const s of all) expect(Math.abs(s.x) - s.r).toBeGreaterThanOrEqual(ROAD_HALF + 6);
      const bs = boxes(C);
      expect(bs.length).toBeGreaterThan(200);
      for (const b of bs) {
        const near = b.min.x > 0 ? b.min.x : b.max.x < 0 ? -b.max.x : 0;
        expect(near).toBeGreaterThan(ROAD_HALF + 4);
        // sim +x is world -x, and sim +z is world -z
        const side = b.min.x > 0 ? -1 : 1;
        for (const c of r.cuts)
          if (side === c.side && near < CUT.outer) expect(-b.min.z < c.z0 || -b.max.z > c.z1).toBe(true);
      }
    }
  });

  it.each(PACKS)('%s: the same race is dressed the same, another one another way', (zone, road, p) => {
    const at = (seed: number) => boxes(dressed(p, zone, road, seed).C).map((b) => b.min.toArray());
    expect(at(3)).toEqual(at(3));
    expect(at(3)).not.toEqual(at(4));
  });

  it.each(PACKS)('%s: no tree by the road where the paving is, the lamps lit from dusk', (zone, road, p) => {
    const { d, road: r, all } = dressed(p, zone, road, 2);
    expect(d.bare(40)).toBe(true);
    expect(d.bare(-40)).toBe(true);
    const dark = (time: (typeof TIMES)[typeof zone][number]) =>
      dressing(p, all, { env: lit(zone, time), seed: 2, length: RACE_LEN, tier: 5 }, r).dark;
    expect(dark('noon')).toBe(false);
    expect(dark('night')).toBe(true);
    const meshes = (b: ReturnType<typeof dressing>) => {
      const L = new Landmarks(all, 5, b);
      L.build();
      return L.group.children.length;
    };
    const lamps = (time: 'noon' | 'night') =>
      meshes({ ...dressing(p, all, { env: lit(zone, time), seed: 2, length: RACE_LEN, tier: 5 }, r), dress: () => {} });
    expect(lamps('night')).toBeGreaterThan(lamps('noon'));
  });

  it.each(PACKS)('%s: its models and its cars stay cheap', (zone, _road, p) => {
    const tris = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.getAttribute('position').count) / 3;
    for (const k of ENVS[zone].marks as PackMark[]) {
      const g = (p.models[k] as () => THREE.BufferGeometry)();
      expect(tris(g), k).toBeGreaterThan(20);
      expect(tris(g), k).toBeLessThan(2600);
    }
    // what crosses the road is about the size the sim has it, on the ground
    const g = p.hazard();
    g.computeBoundingBox();
    const b = g.boundingBox as THREE.Box3;
    const { lift, cart, tug, cup, sled } = ROAD_HAZARD;
    const h = { harbour: lift.halfW, lot: cart.r, airport: tug.halfL, park: cup.r, track: sled.halfL }[zone];
    expect(b.min.y).toBeGreaterThan(-0.2);
    expect(b.min.y).toBeLessThan(0.2);
    expect(b.max.x).toBeGreaterThan(h * 0.5);
    expect(b.max.x).toBeLessThan(h * 2);
  });

  it('puts the harbour’s cranes and ships on the water’s side and its sheds on the other', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { env, road } = course('harbour', 5, seed);
      const sea = harbour.side?.(seed) as number;
      for (const s of plan(env, seed, RACE_LEN, road, harbour)) {
        if (s.kind === 'crane' || s.kind === 'ship') expect(Math.sign(s.x)).toBe(sea);
        else if (s.kind === 'shed') expect(Math.sign(s.x)).toBe(-sea);
        else expect(harbour.off?.(s.x, s.r, seed)).toBe(false);
      }
    }
    expect(new Set([1, 2, 3, 4, 5, 6, 7, 8].map((s) => harbour.side?.(s))).size).toBe(2);
  });
});

describe('the rain (G18a)', () => {
  it('falls in every zone once its look is here, thinner on the cheap tiers, and not before', () => {
    const env = lit('snow', 'noon', true);
    expect(env.weather).toBe('rain');
    expect(WeatherPool.count(env, 5)).toBeGreaterThan(WeatherPool.count(env, 0));
    expect(WeatherPool.count(env, 5)).toBeLessThanOrEqual(MAX);
    const { rain } = KINDS;
    delete KINDS.rain;
    expect(WeatherPool.count(env, 5)).toBe(0);
    KINDS.rain = rain;
  });

  it('lets a pack be put in again without harm', () => {
    admit('lot', lot);
    expect(pack('lot')).toBe(lot);
  });
});
