import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import type { World } from '../sim/world';
import type { Stage } from './stage';
import { MOTION } from './motion';
import { RaceFx } from './screenFx';

/** Indices in the overlay's ring alone (32 segments, two triangles each): no speed line drawn. */
const RING_ONLY = 32 * 6;

const player = {
  x: 0,
  z: 100,
  px: 0,
  pz: 99,
  speed: 30,
  top: 28.6,
  braking: false,
  state: 'ride',
  finished: false,
  airT: 0,
};
const world = { road: { ramps: [] }, riders: [player], player } as unknown as World;

function stage(tier: number): Stage {
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.5, 300);
  camera.position.set(0, 2, 92);
  camera.lookAt(0, 1, 170);
  camera.updateMatrixWorld();
  return { tier, camera, cssW: 1280, cssH: 720 } as unknown as Stage;
}

/** Two seconds of frames at full speed. */
function run(fx: RaceFx, cine = false): void {
  for (let i = 0; i < 120; i++) fx.update(world, 1 / 60, cine);
}

const drawn = (fx: RaceFx) => fx.overlay.mesh.geometry.drawRange.count;

describe('RaceFx (3.3.104)', () => {
  const calm = MOTION.calm;
  afterEach(() => {
    MOTION.calm = calm;
  });

  it('draws speed lines at full speed', () => {
    MOTION.calm = false;
    const fx = new RaceFx(stage(3));
    run(fx);
    expect(fx.overlay.mesh.visible).toBe(true);
    expect(drawn(fx)).toBe(RING_ONLY + 30 * 6);
  });

  it('draws nothing at tier 0, and stops when the tier drops there mid-race', () => {
    MOTION.calm = false;
    const s = stage(0);
    const fx = new RaceFx(s);
    run(fx);
    expect(fx.overlay.mesh.visible).toBe(false);
    expect(fx.skids.mesh.visible).toBe(false);
    (s as { tier: number }).tier = 2;
    run(fx);
    expect(fx.overlay.mesh.visible).toBe(true);
    expect(fx.skids.mesh.visible).toBe(true);
    (s as { tier: number }).tier = 0;
    run(fx);
    expect(fx.overlay.mesh.visible).toBe(false);
    expect(fx.skids.mesh.visible).toBe(false);
  });

  it('draws no speed lines with reduced motion', () => {
    MOTION.calm = true;
    const fx = new RaceFx(stage(5));
    run(fx);
    expect(drawn(fx)).toBe(RING_ONLY);
  });

  it('draws no speed lines in the highlight, from its first frame', () => {
    MOTION.calm = false;
    const fx = new RaceFx(stage(5));
    run(fx);
    expect(drawn(fx)).toBeGreaterThan(RING_ONLY);
    fx.update(world, 1 / 60, true);
    expect(drawn(fx)).toBe(RING_ONLY);
  });

  it('flashes on a hit, but not with reduced motion (§3.3.120)', () => {
    const flash = (fx: RaceFx) => (fx.overlay.mesh.material as THREE.ShaderMaterial).uniforms.uFlash.value as number;
    MOTION.calm = false;
    const fx = new RaceFx(stage(3));
    fx.flash(1);
    fx.update(world, 1 / 60);
    expect(flash(fx)).toBeGreaterThan(0.4);
    MOTION.calm = true;
    const still = new RaceFx(stage(3));
    still.flash(1);
    still.update(world, 1 / 60);
    expect(flash(still)).toBe(0);
  });
});
