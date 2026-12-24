// G13: the hired teammate dressed as the crew has him.
import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { parseSave } from '../meta';
import { hired, riderLabel } from '../names';
import { ROSTER, WING } from '../sim/config';
import { World } from '../sim/world';
import { crewOn } from './looks';
import type { RaceView } from './scene';

afterEach(() => {
  hired.name = '';
});

/** Who rides beside the player with `wing` in the post, and what was put on every rider. */
function dressed(wing: number, wingman = true) {
  const save = parseSave(JSON.stringify({ v: 7, races: 9, lab: { crew: { signed: [1, 2, 3, 4, 5, 6, 7], wing } } }));
  const w = new World({ seed: 1, div: 0, wingman });
  const riders = w.riders.map(() => {
    const torso = new THREE.Group();
    return { torso, dress: (o: THREE.Object3D) => torso.add(o) };
  });
  const view = { riders, ragdolls: w.riders.map(() => ({ dress: () => {} })) };
  crewOn(view as unknown as RaceView, w, save);
  return { on: riders.map((r) => r.torso.children.length), ally: w.riders.findIndex((r) => r.ally) };
}

describe('the teammate on the road', () => {
  it('wears the bib, and a twin his own piece too; nobody else is touched', () => {
    for (let id = 0; id <= ROSTER.length; id++) {
      const { on, ally } = dressed(id);
      expect(ally).toBeGreaterThan(0);
      expect(on[ally], `${id}`).toBe(id ? 2 : 1);
      expect(on.filter((n) => n)).toHaveLength(1);
      expect(riderLabel(WING.name)).toBe(id ? `${ROSTER[id - 1].name} #2` : 'Mate');
    }
  });

  it('is nobody in a race he was not hired for', () => {
    expect(dressed(3, false)).toMatchObject({ ally: -1 });
  });
});
