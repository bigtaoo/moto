import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { RACE_LEN } from '../sim/config';
import { DIVISIONS } from '../sim/ladder';
import { Prng } from '../sim/rng';
import { Road } from '../sim/road';
import { Bend, SHAPES } from '../sim/bend';
import { ENVS } from './env';
import { Landmarks, plan } from './landmarks';
import { RIGS } from './moverModels';
import { Movers, phaseOf } from './movers';
import { toWorld, useBend } from './road';

// The landmarks' moving parts (T09 3.3.128) are checked by eye in the zone shots; these hold what the eye can
// miss: every windmill, pumpjack, lift and crowd has its part, only what the camera sees is posed, and the same
// moment of the same race poses everything the same way every time (no dice anywhere).

function marks(env: keyof typeof ENVS, seed: number) {
  const i = DIVISIONS.findIndex((d) => d.env === env);
  const d = DIVISIONS[i];
  const road = new Road(RACE_LEN, d, new Prng(seed * 23 + 7));
  useBend(new Bend(SHAPES[d.env], seed, RACE_LEN));
  const all = plan(ENVS[env], seed, RACE_LEN, road);
  const m = new Landmarks(all, 5);
  m.build();
  return m;
}

/** A camera on the road at `z`, looking down it (+z) through toWorld's bend. */
function camAt(z: number): THREE.PerspectiveCamera {
  const cam = new THREE.PerspectiveCamera(60, 16 / 9, 0.3, 600);
  toWorld(0, 4, z, cam.position);
  cam.lookAt(toWorld(0, 3, z + 60, new THREE.Vector3()));
  cam.updateMatrixWorld();
  return cam;
}

afterEach(() => useBend(Bend.STRAIGHT));

describe('movers (3.3.128)', () => {
  it('give every landmark with a rig its parts, and none to the rest', () => {
    for (const env of ['meadow', 'desert', 'snow'] as const) {
      const m = marks(env, 3);
      const movers = m.movers!;
      for (const mesh of movers.meshes) {
        const kind = mesh.name.slice(7) as keyof typeof RIGS;
        const rig = RIGS[kind]!;
        const n = m.spots.filter((s) => s.kind === kind).length;
        expect(n).toBeGreaterThan(0);
        expect(mesh.instanceMatrix.count).toBe(n * rig.n);
      }
      const rigged = new Set(m.spots.filter((s) => RIGS[s.kind]).map((s) => s.kind));
      expect(movers.meshes.length).toBe(rigged.size);
    }
    // the zone's own moving landmark is there
    expect(marks('meadow', 3).movers!.meshes.some((x) => x.name === 'movers:windmill')).toBe(true);
    expect(marks('desert', 3).movers!.meshes.some((x) => x.name === 'movers:pumpjack')).toBe(true);
    expect(marks('snow', 3).movers!.meshes.some((x) => x.name === 'movers:lift')).toBe(true);
  });

  it('pose only what the camera sees, and hide a kind with nothing in sight', () => {
    const m = marks('meadow', 3);
    const movers = m.movers!;
    let seen = 0;
    for (let z = 0; z < RACE_LEN; z += 150) {
      movers.animate(1 / 60, camAt(z));
      const posed = movers.posed();
      for (const mesh of movers.meshes) {
        expect(mesh.count).toBeLessThanOrEqual(mesh.instanceMatrix.count);
        expect(mesh.visible).toBe(mesh.count > 0);
      }
      const all = Object.values(posed).reduce((a, b) => a + b, 0);
      const total = movers.meshes.reduce((a, x) => a + x.instanceMatrix.count, 0);
      expect(all).toBeLessThan(total);
      seen += all;
    }
    expect(seen).toBeGreaterThan(0);
  });

  it('pose the same moment the same way every time', () => {
    const read = () => {
      const m = marks('snow', 8);
      m.movers!.animate(12.5, camAt(600));
      return m.movers!.meshes.map((x) => Array.from(x.instanceMatrix.array.slice(0, x.count * 16)));
    };
    expect(read()).toEqual(read());
  });

  it('keep neighbours out of step', () => {
    const phases = [0, 40, 80, 120, 160].map((z) => phaseOf(-30, z));
    for (const p of phases) {
      expect(p).toBeGreaterThanOrEqual(0);
      expect(p).toBeLessThan(1);
    }
    expect(new Set(phases.map((p) => p.toFixed(2))).size).toBe(phases.length);
  });

  it('turn the sails and keep a chair at the cable end folded away', () => {
    const a = new THREE.Matrix4();
    const b = new THREE.Matrix4();
    RIGS.windmill!.pose(0, 0, 0, a);
    RIGS.windmill!.pose(2, 0, 0, b);
    expect(a.equals(b)).toBe(false);
    const s = new THREE.Vector3();
    for (let t = 0; t < 20; t += 0.1) {
      RIGS.lift!.pose(t, 0, 0.3, a);
      const p = new THREE.Vector3().setFromMatrixPosition(a);
      s.setFromMatrixScale(a);
      // a chair right at an end of the cable is all but gone
      if (Math.abs(p.z) > 6.95) expect(s.x).toBeLessThan(0.05);
      expect(Math.abs(p.z)).toBeLessThanOrEqual(7 + 1e-6);
    }
  });

  it('build nothing for a course without rigged landmarks', () => {
    expect(new Movers([]).meshes.length).toBe(0);
  });
});
