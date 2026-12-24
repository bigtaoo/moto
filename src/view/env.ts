// Per-division look: sky, fog, light, ground and tree colours, and (S07, 3.3.102) what stands on the horizon and
// by the road. The road, the ground and the trees are the same meshes everywhere; the sky (sky.ts) and the
// landmarks (landmarks.ts) are drawn from what is listed here.

import type { Division } from '../sim/ladder';

/** What the far ring of the sky shows (sky.ts). */
export type Skyline = 'hills' | 'mesas' | 'woods' | 'peaks' | 'sea' | 'town';
/** A tree's shape (treeModels.ts, T09 3.3.128). */
export type Tree = 'oak' | 'poplar' | 'acacia' | 'shrub' | 'maple' | 'birch' | 'fir' | 'pine' | 'cypress' | 'bush';
/** A landmark of a road that comes with a licence class (G18a): its model and its rule are in that road's pack (zones/). */
export type PackMark =
  | 'crane'
  | 'ship'
  | 'shed'
  | 'mart'
  | 'pylon'
  | 'lamp'
  | 'shelter'
  | 'dancer'
  // G18b
  | 'jet'
  | 'tower'
  | 'hangar'
  | 'sock'
  | 'wheel'
  | 'coaster'
  | 'tent'
  | 'carousel'
  | 'stall'
  | 'hall'
  | 'drop'
  | 'swing'
  | 'wreck'
  | 'flood';
/** A landmark by the road (landmarks.ts). */
export type Mark = CoreMark | PackMark;
export type CoreMark =
  | 'farm'
  | 'windmill'
  | 'hay'
  | 'mesa'
  | 'cactus'
  | 'pumpjack'
  | 'bridge'
  | 'cabin'
  | 'leaves'
  | 'lift'
  | 'snowman'
  | 'chalet'
  | 'lighthouse'
  | 'palm'
  | 'neon'
  | 'wall'
  | 'target'
  | 'stand'
  | 'crowd';
/** The time of day a race is lit for (daytime.ts, T09). */
export type Daytime = 'morning' | 'noon' | 'dusk' | 'night';
/** What falls or flies round the camera (weather.ts); null: a clear day. */
export type Weather = 'dust' | 'leaves' | 'snow' | 'gulls' | 'fluff' | 'fireflies' | 'rain' | null;

export interface Env {
  sky: number;
  fogNear: number;
  fogFar: number;
  hemiSky: number;
  hemiGround: number;
  hemi: number;
  sun: number;
  sunI: number;
  /** Two ground colours, noise-blended. */
  ground: [number, number];
  /** Off-road dirt for the shortcut trails. */
  dirt: number;
  trunk: number;
  leaves: number[];
  /** Trees per 6 m of road (1: the meadow's). */
  trees: number;
  /** The zone's two tree shapes (treeModels.ts), the first the more common. */
  grove: [Tree, Tree];
  /** How steeply the ground climbs away from the road past 20 m, if not the usual 0.08: a quay and a car park are flat. */
  rise?: number;
  /** The top of the sky; `sky` is its colour at the horizon, where it meets the fog. */
  zenith: number;
  skyline: Skyline;
  /** The nearer ridge of the skyline; the farther one is this taken halfway to `sky`. */
  far: number;
  /** Sun (or moon) disc colour, and where it hangs: degrees off the road's line, above the horizon, and its radius. */
  sunDisc: number;
  sunAt: [number, number, number];
  cloud: number;
  /** Clouds, 1: the meadow's. */
  clouds: number;
  /** Landmarks along the road (the crash-test props every zone has are added to these: landmarks.ts PROPS). */
  marks: Mark[];
  weather: Weather;
  /** The time of day (daytime.ts, T09); unset: the zone's own look, lit as it always was. */
  time?: Daytime;
  /** Where the sun or moon shines from, a world point the light aims from at the origin; unset: noon's. */
  light?: [number, number, number];
  /** For a graded time, the zone's own daylight: what a studio screen borrows (Stage.envNow). */
  day?: Env;
}

export const ENVS: Record<Division['env'], Env> = {
  meadow: {
    sky: 0xbfe2f2,
    fogNear: 110,
    fogFar: 330,
    hemiSky: 0xffffff,
    hemiGround: 0x5f8a4a,
    hemi: 1.25,
    sun: 0xfff4e0,
    sunI: 1.5,
    ground: [0x7cc25a, 0x5fa847],
    dirt: 0xa8865a,
    trunk: 0x7a5236,
    grove: ['oak', 'poplar'],
    leaves: [0x3f8f45, 0x4f9e3a, 0x2f7a4a, 0x6aa83c],
    trees: 1,
    zenith: 0x5ea8e0,
    skyline: 'hills',
    far: 0x6f9f78,
    sunDisc: 0xfff8dc,
    sunAt: [24, 7, 1.6],
    cloud: 0xffffff,
    clouds: 1,
    marks: ['farm', 'windmill', 'hay'],
    weather: null,
  },
  desert: {
    sky: 0xf3dfb8,
    fogNear: 120,
    fogFar: 360,
    hemiSky: 0xfff3dc,
    hemiGround: 0xb08850,
    hemi: 1.3,
    sun: 0xffe2b0,
    sunI: 1.6,
    ground: [0xe0bd7e, 0xcda469],
    dirt: 0xb07a48,
    trunk: 0x8a6a3a,
    grove: ['acacia', 'shrub'],
    leaves: [0x7a9a48, 0x8aa65a, 0x6d8a3e],
    trees: 0.15,
    zenith: 0x7fb6e0,
    skyline: 'mesas',
    far: 0xb86a48,
    sunDisc: 0xfffbea,
    sunAt: [-22, 9, 1.9],
    cloud: 0xfff6e8,
    clouds: 0.35,
    marks: ['mesa', 'cactus', 'pumpjack'],
    weather: 'dust',
  },
  autumn: {
    sky: 0xd8e2ea,
    fogNear: 100,
    fogFar: 310,
    hemiSky: 0xfff0dc,
    hemiGround: 0x7a6a3a,
    hemi: 1.2,
    sun: 0xffd8a8,
    sunI: 1.45,
    ground: [0xa3aa58, 0x8c9446],
    dirt: 0x9a6a42,
    trunk: 0x5e3e28,
    grove: ['maple', 'birch'],
    leaves: [0xd9622b, 0xe8a33a, 0xb8432a, 0xc9b03a, 0x8a9a3a],
    trees: 1.2,
    zenith: 0x86a8c8,
    skyline: 'woods',
    far: 0x9a6e48,
    sunDisc: 0xfff2d6,
    sunAt: [28, 6, 1.5],
    cloud: 0xf2f2f0,
    clouds: 1.4,
    marks: ['bridge', 'cabin', 'leaves'],
    weather: 'leaves',
  },
  snow: {
    sky: 0xdbe6ef,
    fogNear: 70,
    fogFar: 250,
    hemiSky: 0xffffff,
    hemiGround: 0x9aaabb,
    hemi: 1.35,
    sun: 0xeef4ff,
    sunI: 1.3,
    ground: [0xf4f7fa, 0xdfe7ef],
    dirt: 0x9a9088,
    trunk: 0x4e3a2c,
    grove: ['fir', 'pine'],
    leaves: [0x2f5d4a, 0x3a6b52, 0x29503f],
    trees: 1.1,
    zenith: 0x8eaed0,
    skyline: 'peaks',
    far: 0x7d93ad,
    sunDisc: 0xffffff,
    sunAt: [-26, 8, 1.3],
    cloud: 0xffffff,
    clouds: 1.1,
    marks: ['lift', 'chalet', 'snowman'],
    weather: 'snow',
  },
  dusk: {
    sky: 0xf2a07a,
    fogNear: 90,
    fogFar: 300,
    hemiSky: 0xffc6a8,
    hemiGround: 0x4a4a78,
    hemi: 1.15,
    sun: 0xff9a6a,
    sunI: 1.4,
    ground: [0x7a8a5a, 0x5f7050],
    dirt: 0x8a6448,
    trunk: 0x5a3a30,
    grove: ['cypress', 'bush'],
    leaves: [0x2a8a7a, 0x3aa08a, 0x1f6f6a],
    trees: 0.8,
    zenith: 0x5b4f8e,
    skyline: 'sea',
    far: 0x4f4472,
    sunDisc: 0xffe39a,
    sunAt: [8, 2.2, 3.6],
    cloud: 0xf7b49a,
    clouds: 0.8,
    marks: ['lighthouse', 'neon', 'palm'],
    weather: 'gulls',
  },
  // G18a: a container quay, sea on one side (zones/harbour.ts)
  harbour: {
    sky: 0xcfe3ea,
    fogNear: 105,
    fogFar: 330,
    hemiSky: 0xffffff,
    hemiGround: 0x74868e,
    hemi: 1.25,
    sun: 0xfff0d8,
    sunI: 1.5,
    ground: [0xbdbcb2, 0xa9aaa4],
    dirt: 0x8d8478,
    trunk: 0x6a4e38,
    grove: ['shrub', 'cypress'],
    leaves: [0x5f8f4e, 0x74a05a, 0x4d8058],
    trees: 0.14,
    rise: 0.01,
    zenith: 0x4f9fd0,
    skyline: 'sea',
    far: 0x7893a6,
    sunDisc: 0xfff8dc,
    sunAt: [-24, 8, 1.7],
    cloud: 0xffffff,
    clouds: 1,
    marks: ['crane', 'ship', 'shed'],
    weather: 'gulls',
  },
  // G18a: a supermarket's car park, bays and parked cars both sides (zones/lot.ts)
  lot: {
    sky: 0xd3e2ec,
    fogNear: 100,
    fogFar: 295,
    hemiSky: 0xffffff,
    hemiGround: 0x7c7f88,
    hemi: 1.25,
    sun: 0xfff2dc,
    sunI: 1.5,
    ground: [0x8d9197, 0x7e838a],
    dirt: 0xa7a59c,
    trunk: 0x6e4c34,
    grove: ['oak', 'bush'],
    leaves: [0x4c9a48, 0x62aa44, 0x3d8850],
    trees: 0.22,
    rise: 0.012,
    zenith: 0x68a8dc,
    skyline: 'town',
    far: 0x8c9cae,
    sunDisc: 0xfff8dc,
    sunAt: [22, 7, 1.6],
    cloud: 0xffffff,
    clouds: 1.1,
    marks: ['mart', 'pylon', 'lamp', 'shelter', 'dancer'],
    weather: null,
  },
  // G18b: an airfield, taxiways both sides (zones/airport.ts)
  airport: {
    sky: 0xd6e9f2,
    fogNear: 115,
    fogFar: 340,
    hemiSky: 0xffffff,
    hemiGround: 0x7c8a68,
    hemi: 1.25,
    sun: 0xfff2dc,
    sunI: 1.5,
    ground: [0x9db561, 0x88a553],
    dirt: 0xb0a78f,
    trunk: 0x6e4c34,
    grove: ['bush', 'shrub'],
    leaves: [0x5c9a48, 0x72ac50, 0x4d8850],
    trees: 0.14,
    rise: 0.012,
    zenith: 0x4fa4e4,
    skyline: 'hills',
    far: 0x86a88c,
    sunDisc: 0xfff8dc,
    sunAt: [20, 8, 1.7],
    cloud: 0xffffff,
    clouds: 1.3,
    marks: ['jet', 'tower', 'hangar', 'sock'],
    weather: null,
  },
  // G18b: a funfair (zones/park.ts)
  park: {
    sky: 0xfbe3e4,
    fogNear: 100,
    fogFar: 300,
    hemiSky: 0xffffff,
    hemiGround: 0x9a8478,
    hemi: 1.25,
    sun: 0xfff0d0,
    sunI: 1.5,
    ground: [0xdcc49c, 0xcdb288],
    dirt: 0xc09a68,
    trunk: 0x6e4c34,
    grove: ['oak', 'bush'],
    leaves: [0x58ae52, 0x74bc4c, 0xf08ab0],
    trees: 0.22,
    rise: 0.012,
    zenith: 0x6cb8ee,
    skyline: 'town',
    far: 0xb79ab4,
    sunDisc: 0xfff4d0,
    sunAt: [-20, 8, 1.8],
    cloud: 0xffffff,
    clouds: 1.2,
    marks: ['wheel', 'coaster', 'tent', 'carousel', 'stall'],
    weather: null,
  },
  // G18b: the proving ground the dummies come from (zones/track.ts)
  track: {
    sky: 0xf0e2cc,
    fogNear: 100,
    fogFar: 300,
    hemiSky: 0xffffff,
    hemiGround: 0x7a7470,
    hemi: 1.25,
    sun: 0xffecc8,
    sunI: 1.5,
    ground: [0x757983, 0x696d78],
    dirt: 0xa79a86,
    trunk: 0x6a4e38,
    grove: ['shrub', 'bush'],
    leaves: [0x7f9454, 0x94a05a, 0x6c8450],
    trees: 0.1,
    rise: 0.01,
    zenith: 0x74aad4,
    skyline: 'mesas',
    far: 0xa88a78,
    sunDisc: 0xfff0cc,
    sunAt: [18, 7, 1.8],
    cloud: 0xfffaf0,
    clouds: 0.8,
    marks: ['hall', 'drop', 'swing', 'wreck', 'flood'],
    weather: 'dust',
  },
};
