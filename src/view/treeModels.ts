// The trees' shapes (T09 3.3.128): two per zone (env.ts grove), each built with a Kit from a handful of
// low solids, the trunk in the zone's bark colour and the crown white with `paint` 1, so the instance colour
// (one of env.leaves) tints the leaves and nothing else. Both shapes of a zone go into one geometry, the
// second PARK metres above the first: a tree of the first shape leaves the second up past the far plane, one
// of the second is lowered by PARK by its own matrix (DOWN), and one draw call per slice draws both kinds.
// No outlines: the cone trees before them had none, and two hundred hulls by the road would be noise.

import * as THREE from 'three';
import type { Env, Tree } from './env';
import { Kit } from './toon';

/** How far above the first shape the second sits in the shared geometry (see nightGlow.ts, the same trick). */
export const PARK = 1000;
/** Lowers a tree of the zone's second shape onto its spot. */
export const DOWN = new THREE.Matrix4().makeTranslation(0, -PARK, 0);
/** The sphere round any one tree of either shape at scale 1, before its matrix: middle height, radius. */
export const TREE_CY = 3;
export const TREE_R = 4.2;

const LEAF = 0xffffff;
const BIRCH = 0xe9e4d6;
const SNOW = 0xf2f6fb;

/** Low solids: a crown ball (7 by 4 is enough at the distances a tree is seen from), a cone, a trunk. (Not
 * markShapes' helpers: trees are in the first screen and those are in the scenery chunk.) */
const crown = (r: number) => new THREE.SphereGeometry(r, 7, 4);
const cyl = (top: number, bottom: number, h: number, seg: number) => new THREE.CylinderGeometry(top, bottom, h, seg);
const cone = (r: number, h: number, seg = 6) => new THREE.ConeGeometry(r, h, seg);

type Build = (k: Kit, bark: number, pale: (c: number) => number, y: number) => void;

/** Each shape about as big as the old cone tree (1.4 m across, 4.9 m tall), standing at y on its own axis. */
const SHAPES: Record<Tree, Build> = {
  // meadow: a round oak, two lobes of crown on a short trunk; a narrow poplar
  oak: (k, bark, _p, y) => {
    k.add(cyl(0.2, 0.3, 2, 5), bark, { at: [0, y + 1, 0] });
    k.add(crown(1.6), LEAF, { at: [0, y + 3.3, 0], scale: [1, 0.85, 1], paint: 1 });
    k.add(crown(1.05), LEAF, { at: [0.85, y + 2.7, 0.35], paint: 1 });
  },
  poplar: (k, bark, _p, y) => {
    k.add(cyl(0.14, 0.22, 1.4, 5), bark, { at: [0, y + 0.7, 0] });
    k.add(crown(0.95), LEAF, { at: [0, y + 3.6, 0], scale: [1, 2.6, 1], paint: 1 });
  },
  // desert: a flat-topped acacia on a leaning trunk; a low dry shrub
  acacia: (k, bark, _p, y) => {
    k.add(cyl(0.12, 0.2, 3, 5), bark, { at: [0.25, y + 1.5, 0], rot: [0, 0, -0.16] });
    k.add(cyl(2.3, 1.5, 0.7, 7), LEAF, { at: [0.5, y + 3.25, 0], paint: 1 });
  },
  shrub: (k, bark, _p, y) => {
    k.add(cyl(0.1, 0.14, 0.5, 4), bark, { at: [0, y + 0.25, 0] });
    k.add(crown(1.1), LEAF, { at: [0, y + 0.85, 0], scale: [1.35, 0.75, 1.2], paint: 1 });
    k.add(crown(0.7), LEAF, { at: [0.9, y + 0.6, -0.3], paint: 1 });
  },
  // autumn: a broad maple in three lobes; a birch, white bark and a narrow crown
  maple: (k, bark, _p, y) => {
    k.add(cyl(0.2, 0.3, 2.2, 5), bark, { at: [0, y + 1.1, 0] });
    k.add(crown(1.25), LEAF, { at: [-0.6, y + 3, 0], paint: 1 });
    k.add(crown(1.25), LEAF, { at: [0.6, y + 3.1, 0.2], paint: 1 });
    k.add(crown(1.1), LEAF, { at: [0, y + 4, -0.1], paint: 1 });
  },
  birch: (k, _b, pale, y) => {
    k.add(cyl(0.12, 0.17, 3.2, 5), pale(BIRCH), { at: [0, y + 1.6, 0] });
    k.add(crown(0.9), LEAF, { at: [0, y + 3.9, 0], scale: [1, 1.7, 1], paint: 1 });
  },
  // snow: a fir in three tiers; a pine with snow on its tiers
  fir: (k, bark, _p, y) => {
    k.add(cyl(0.16, 0.22, 1, 5), bark, { at: [0, y + 0.5, 0] });
    k.add(cone(1.6, 2.2), LEAF, { at: [0, y + 2, 0], paint: 1 });
    k.add(cone(1.2, 1.9), LEAF, { at: [0, y + 3.1, 0], paint: 1 });
    k.add(cone(0.8, 1.6), LEAF, { at: [0, y + 4.1, 0], paint: 1 });
  },
  pine: (k, bark, pale, y) => {
    k.add(cyl(0.15, 0.2, 1.2, 5), bark, { at: [0, y + 0.6, 0] });
    k.add(cone(1.35, 2.4), LEAF, { at: [0, y + 2.2, 0], paint: 1 });
    k.add(cone(1.05, 0.7), pale(SNOW), { at: [0, y + 3.05, 0] });
    k.add(cone(0.95, 2), LEAF, { at: [0, y + 3.6, 0], paint: 1 });
    k.add(cone(0.6, 0.85), pale(SNOW), { at: [0, y + 4.45, 0] });
  },
  // coast: a dark cypress like a flame; a round bush
  cypress: (k, bark, _p, y) => {
    k.add(cyl(0.12, 0.18, 0.8, 5), bark, { at: [0, y + 0.4, 0] });
    k.add(crown(0.75), LEAF, { at: [0, y + 3, 0], scale: [1, 3, 1], paint: 1 });
  },
  bush: (k, bark, _p, y) => {
    k.add(cyl(0.1, 0.14, 0.6, 4), bark, { at: [0, y + 0.3, 0] });
    k.add(crown(1.2), LEAF, { at: [0, y + 1.15, 0], scale: [1.2, 0.9, 1.2], paint: 1 });
  },
};

const a = new THREE.Color();
const b = new THREE.Color();

/**
 * A light colour graded the way the time of day grades the zone's bark (daytime.ts mixes it toward the
 * grade's tint): the ratio of this race's bark to the zone's daylight bark, applied to `c`, so birch bark and
 * snow on a pine darken at night with the rest of the tree instead of shining.
 */
function graded(env: Env, c: number): number {
  if (!env.day || env.day.trunk === env.trunk) return c;
  a.setHex(env.trunk);
  b.setHex(env.day.trunk);
  const k = (x: number, y: number) => Math.min(1.2, x / Math.max(0.02, y));
  return new THREE.Color(c).multiply(new THREE.Color(k(a.r, b.r), k(a.g, b.g), k(a.b, b.b))).getHex();
}

/** A zone's two tree shapes in one geometry, the second PARK above the first, its sphere round the first only. */
export function groveGeo(env: Env): THREE.BufferGeometry {
  const k = new Kit(0);
  const pale = (c: number) => graded(env, c);
  SHAPES[env.grove[0]](k, env.trunk, pale, 0);
  SHAPES[env.grove[1]](k, env.trunk, pale, PARK);
  const g = k.build();
  // the shapes are drawn by their slices' own spheres (trees.ts); this one keeps a stray raycast honest
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, TREE_CY, 0), TREE_R);
  return g;
}
