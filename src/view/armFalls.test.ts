// G17: the five weapons' falls. None may lose the body, hold it past the time a rider is down, or look like
// another; and the models each have something in them.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { NEW_ARMS, type NewArm } from '../sim/arms';
import { Fall } from './armFalls';
import { kit } from './newArms';
import { Ragdoll } from './ragdoll';
import { Kit } from './toon';

const KINDS = Object.keys(NEW_ARMS) as NewArm[];
const mat = new THREE.MeshBasicMaterial();

interface Film {
  /** Head and pelvis above the pelvis' start, per frame, for the first 0.9 s. */
  path: number[];
  held: number;
  bad: boolean;
  heard: number;
  scale: number[];
}
function film(arm: NewArm | null): Film {
  const rag = new Ragdoll(0, 0, mat);
  let r = 1;
  rag.throw(0, 50, 24, 5, () => (r = (r * 16807) % 2147483647) / 2147483647);
  const f: Film = { path: [], held: 0, bad: false, heard: 0, scale: [] };
  const fall = arm && new Fall(arm, rag, 24, 5, { slam: () => f.heard++, pop: () => f.heard++ });
  const at = new THREE.Vector3();
  for (let i = 0; i < 180; i++) {
    rag.update(1 / 60);
    fall?.after();
    if (fall?.on) f.held = (i + 1) / 60;
    rag.centre(at);
    if (![at.x, at.y, at.z].every(Number.isFinite) || Math.abs(at.y) > 30) f.bad = true;
    if (i < 54) f.path.push(at.y, fall?.points?.[0].y ?? 0);
    f.scale.push(rag.group.scale.y);
  }
  return f;
}

describe('the falls', () => {
  const films = new Map(KINDS.map((k) => [k, film(k)]));

  // the mop's spin and the sign's plank lie there till the get-up; the others end in the ordinary tumble, which
  // is what lands the baguette
  const LETS_GO: Record<NewArm, boolean> = { plunger: true, baguette: true, hammer: true, mop: false, sign: false };
  it.each(KINDS)('%s: keeps the body in sight, holds it as long as it should', (k) => {
    const f = films.get(k) as Film;
    expect(f.bad).toBe(false);
    expect(f.held).toBeGreaterThan(0.9);
    expect(f.held < 1.6).toBe(LETS_GO[k]);
    if (k !== 'baguette') expect(f.heard).toBeGreaterThan(0);
    expect(f.scale[f.scale.length - 1]).toBe(1);
  });

  it('are five different ones', () => {
    for (const [i, a] of KINDS.entries())
      for (const b of KINDS.slice(i + 1)) {
        const [p, q] = [films.get(a) as Film, films.get(b) as Film].map((f) => f.path);
        const gap = p.reduce((s, v, n) => s + Math.abs(v - q[n]), 0) / p.length;
        expect(gap, `${a} and ${b}`).toBeGreaterThan(0.15);
      }
  });

  it('only the hammer squashes', () => {
    for (const k of KINDS) expect(Math.min(...(films.get(k) as Film).scale) < 0.5, k).toBe(k === 'hammer');
  });

  it('leave an ordinary fall alone', () => {
    const [a, b] = [film(null), film(null)];
    expect(a.path).toEqual(b.path);
    expect(a.scale.every((s) => s === 1)).toBe(true);
  });
});

describe('the models', () => {
  it.each(KINDS)('%s: is there, in vertex colours, about as long as a weapon', (k) => {
    const made = new Kit();
    kit(k, made);
    const g = made.build();
    g.computeBoundingBox();
    const size = (g.boundingBox as THREE.Box3).getSize(new THREE.Vector3());
    expect(Math.max(size.x, size.y, size.z)).toBeGreaterThan(0.6);
    expect(Math.max(size.x, size.y, size.z)).toBeLessThan(3);
    expect(g.getAttribute('color')).toBeTruthy();
  });
});
