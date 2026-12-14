// Times of day (T09, §3.3.125): each zone has three or four, morning, noon, dusk and night, and the races
// of one cup go through them. A time is the zone's own palette pulled toward the time's colours, plus where
// the light comes from (stage.ts aims the sun at it; props.ts lays the round shadows away from it).
//
// Which race gets which time comes from what the view already knows: the zone, and the race's place in its
// cup; a race outside a cup (free, daily, chase) takes it from its seed. No dice, nothing in the sim.
// The zone's own look (noon; dusk on the coast) comes first in every list, so a cup's first race looks as the
// zone always has, and night comes fourth, so the rookie cup (three races) has none: a new player meets the
// dark only after the first cup.

import { ENVS, type Daytime, type Env, type Weather } from './env';
import type { Division } from '../sim/ladder';

type Zone = Division['env'];

/** Where the sun shines from at noon, as stage.ts always had it: behind the camera, high, a little right. */
export const NOON_LIGHT: [number, number, number] = [-30, 60, -20];

/** Each zone's times, in the order a cup's races go through them. */
export const TIMES: Record<Zone, Daytime[]> = {
  meadow: ['noon', 'morning', 'dusk', 'night'],
  desert: ['noon', 'morning', 'dusk', 'night'],
  autumn: ['noon', 'morning', 'dusk', 'night'],
  snow: ['noon', 'morning', 'dusk', 'night'],
  dusk: ['dusk', 'night', 'morning'],
};

/** A colour pulled `t` of the way to `to` (0: as it is). */
function pull(a: number, to: number, t: number): number {
  const ch = (s: number) => {
    const x = (a >> s) & 255;
    return Math.round(x + (((to >> s) & 255) - x) * t) << s;
  };
  return ch(16) | ch(8) | ch(0);
}

/** How a time grades a zone: the colours it pulls toward, and how far, then what it sets outright. */
interface Grade {
  sky: [number, number];
  zenith: [number, number];
  hemiSky: [number, number];
  hemiGround: [number, number];
  ground: [number, number];
  leaves: [number, number];
  far: [number, number];
  cloud: [number, number];
  /** Times the zone's hemisphere and sun strength, fog distances and clouds. */
  hemi: number;
  sunI: number;
  fog: number;
  clouds: number;
  sun: number;
  sunDisc: number;
  sunAt: [number, number, number];
  light: [number, number, number];
}

const GRADES: Record<Exclude<Daytime, 'noon'>, Grade> = {
  // low and pink-gold from the left, a cooler fog, the ridges paler in the haze
  morning: {
    sky: [0xf7d6c4, 0.5],
    zenith: [0x8fb0de, 0.35],
    hemiSky: [0xffe8d8, 0.4],
    hemiGround: [0x6a7a9a, 0.3],
    ground: [0x9ab8a8, 0.18],
    leaves: [0x6a8aa0, 0.12],
    far: [0xc8b8c8, 0.45],
    cloud: [0xffe0d4, 0.55],
    hemi: 0.95,
    sunI: 0.95,
    fog: 0.85,
    clouds: 0.9,
    sun: 0xffd2a8,
    sunDisc: 0xfff0d0,
    sunAt: [-30, 4, 1.9],
    light: [25, 18, -30],
  },
  // the coast's evening carried to the other zones: orange at the horizon, violet above, long shadows
  dusk: {
    sky: [0xf2a07a, 0.62],
    zenith: [0x5b4f8e, 0.62],
    hemiSky: [0xffc6a8, 0.6],
    hemiGround: [0x4a4a78, 0.55],
    ground: [0x8a6a5a, 0.25],
    leaves: [0x6a4a5a, 0.2],
    far: [0x4f4472, 0.55],
    cloud: [0xf7b49a, 0.7],
    hemi: 0.92,
    sunI: 0.93,
    fog: 0.9,
    clouds: 0.85,
    sun: 0xff9a6a,
    sunDisc: 0xffe39a,
    sunAt: [26, 1.6, 3.2],
    light: [-35, 12, -25],
  },
  // navy, a cool moon high on the left, stars; the fog closes in, which also leaves the far chunks undrawn
  // and pays for the lamps (nightGlow.ts). Light stays bright enough that a toon body keeps its three bands.
  night: {
    sky: [0x1c2747, 0.86],
    zenith: [0x060a1c, 0.92],
    hemiSky: [0x9db0e8, 0.75],
    hemiGround: [0x2c3050, 0.7],
    ground: [0x2a3a58, 0.42],
    leaves: [0x1a2a40, 0.4],
    far: [0x10162a, 0.75],
    cloud: [0x3a4668, 0.82],
    hemi: 0.78,
    sunI: 0.5,
    fog: 0.62,
    clouds: 0.5,
    sun: 0xb8c8ff,
    sunDisc: 0xf2f4ff,
    sunAt: [-16, 10, 1.1],
    light: [10, 50, -25],
  },
};

/**
 * How much harder a zone pulls toward a time than the grade says: the coast's own look is already evening, so
 * its morning has further to go before it stops reading as a second dusk.
 */
const PULL: Partial<Record<Zone, number>> = { dusk: 1.7 };

function grade(zone: Zone, time: Exclude<Daytime, 'noon'>): Env {
  const base = ENVS[zone];
  const g = GRADES[time];
  const k = time === 'morning' ? (PULL[zone] ?? 1) : 1;
  const mix = (a: number, to: number, t: number) => pull(a, to, Math.min(1, t * k));
  return {
    ...base,
    time,
    day: { ...base },
    sky: mix(base.sky, ...g.sky),
    zenith: mix(base.zenith, ...g.zenith),
    hemiSky: mix(base.hemiSky, ...g.hemiSky),
    hemiGround: mix(base.hemiGround, ...g.hemiGround),
    ground: [mix(base.ground[0], ...g.ground), mix(base.ground[1], ...g.ground)],
    dirt: mix(base.dirt, ...g.ground),
    leaves: base.leaves.map((c) => mix(c, ...g.leaves)),
    trunk: mix(base.trunk, ...g.leaves),
    far: mix(base.far, ...g.far),
    cloud: mix(base.cloud, ...g.cloud),
    hemi: base.hemi * g.hemi,
    sunI: base.sunI * g.sunI,
    fogNear: Math.round(base.fogNear * g.fog),
    fogFar: Math.round(base.fogFar * g.fog),
    clouds: base.clouds * g.clouds,
    sun: g.sun,
    sunDisc: g.sunDisc,
    sunAt: g.sunAt,
    light: g.light,
  };
}

const made = new Map<string, Env>();

/**
 * The zone lit for one time, the same object every time it is asked for (the sky is rebuilt only when the
 * Env changes). The zone's own time is its palette as it was, with the time written on it; the coast's dusk
 * light comes from where the dusk grade puts it.
 */
export function lit(zone: Zone, time: Daytime): Env {
  const key = `${zone}/${time}`;
  let e = made.get(key);
  if (!e) {
    const base = ENVS[zone];
    if (time === 'noon' || time === TIMES[zone][0])
      e = { ...base, time, light: time === 'noon' ? NOON_LIGHT : GRADES[time].light };
    else e = grade(zone, time);
    e.weather = weatherAt(zone, time);
    made.set(key, e);
  }
  return e;
}

/**
 * What flies in a race at a time (T09 3.3.128): the zone's own weather, except that the meadow, clear before,
 * has seed fluff by day and fireflies from dusk, and the coast's night has fireflies where its gulls were.
 */
export function weatherAt(zone: Zone, time: Daytime): Weather {
  const dark = time === 'dusk' || time === 'night';
  if (zone === 'meadow') return dark ? 'fireflies' : 'fluff';
  if (zone === 'dusk' && time === 'night') return 'fireflies';
  return ENVS[zone].weather;
}

/** The time a race is run at: `slot` is its place in the cup (from 0), or -1 outside a cup, where `seed` picks. */
export function timeFor(zone: Zone, slot: number, seed: number): Daytime {
  const list = TIMES[zone];
  const i = slot >= 0 ? slot : Math.abs(seed);
  return list[i % list.length];
}

/** The Env a race is drawn in. */
export function raceEnv(zone: Zone, slot: number, seed: number): Env {
  return lit(zone, timeFor(zone, slot, seed));
}
