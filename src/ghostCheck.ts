// T12 (§3.3.132): a ghost read from anywhere we did not write it ourselves this session -- Bridge storage,
// localStorage, and now the collector (server/), which hands out other players' daily runs. Until T12 this
// looked at the seed and three numbers' types; a ghost from the network is a stranger's JSON, so every field
// is checked for its type and range, the race's options keep only the keys the sim knows, and the rows must
// unpack and stay inside the race. What comes back is a new object built from the checked fields only.
//
// The collector bundles this file (server/sim.gen.ts, via src/ghostVerify.ts) and runs the same check on
// what it is sent, so the two ends cannot disagree on what a ghost is.

import { TICK_HZ, TIME_CAP_S, WEAPON } from './sim/config';
import { MUTATORS } from './sim/fun';
import { DIVISIONS, TIERS, VEHICLES } from './sim/ladder';
import { NEW_ROADS, OLD_ROADS } from './sim/roads';
import type { Upgrades, WorldOpts } from './sim/types';
import { unpackRows, type Ghost } from './ghostCode';

/** The longest ghost, as JSON: the same as the device's own cap (src/ghostStore.ts CAP.each). */
export const GHOST_MAX = 16_000;
/** The last tick a race can be kept at: the time cap, and a minute's slack for the countdown and the sweep. */
export const MAX_END = (TIME_CAP_S + 60) * TICK_HZ;

const B64 = /^[A-Za-z0-9+/]*={0,2}$/;
const HASH = /^[0-9a-f]{8}$/;

const int = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;
const num = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

function upgrades(v: unknown): Upgrades | null {
  if (!record(v)) return null;
  const { top, steer, hp } = v;
  return num(top, 0, 100) && num(steer, 0, 100) && num(hp, 0, 100) ? { top, steer, hp } : null;
}

/** Each key the sim reads, and what makes its value one it could have been given. */
const OPTS: { [K in keyof WorldOpts]-?: (v: unknown) => boolean } = {
  seed: (v) => int(v, 0, 0x7fffffff),
  upgrades: (v) => upgrades(v) !== null,
  grudges: (v) => Array.isArray(v) && v.length <= 16 && v.every((x) => int(x, 0, 99)),
  nemesis: (v) => int(v, 0, 99),
  length: (v) => num(v, 1, 1e6),
  div: (v) => int(v, 0, DIVISIONS.length - 1),
  road: (v) => int(v, 0, OLD_ROADS + NEW_ROADS.length - 1),
  tier: (v) => int(v, 0, TIERS.length - 1),
  endless: (v) => int(v, 0, 9999),
  vehicle: (v) => int(v, 0, VEHICLES.length - 1),
  weapon: (v) => Object.keys(WEAPON).includes(v as string),
  rookie: (v) => int(v, -1, 1e6),
  chase: (v) => typeof v === 'boolean',
  boss: (v) => typeof v === 'boolean',
  // G18b: a second boss and a mate's way of riding are the career's own
  twin: () => false,
  mate: () => false,
  mutator: (v) => (MUTATORS as readonly unknown[]).includes(v),
  heatCap: (v) => num(v, 0, 1000),
  wanted: () => false, // the crash tower's (§3.3.283), and a ghost is never a floor's
  wingman: (v) => typeof v === 'boolean',
  // a ghost is one rider's run: a multiplayer race (§3.3.138) is never one
  seats: () => false,
  even: () => false,
  // the player's progression (G02): only the cup and the shift ride with it (src/raceOpts.ts), and a ghost is a
  // free race's, the same for whoever is dared (G03)
  build: () => false,
  cls: () => false,
  arms: () => false,
  rivalBuild: () => false,
  // nor is a bounty hunt a free race (G21)
  hunt: () => false,
};

/** A race's options with only the keys the sim reads, each checked; null when one is out of range. */
export function readOpts(v: unknown): WorldOpts | null {
  if (!record(v) || !OPTS.seed(v.seed)) return null;
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(OPTS) as (keyof WorldOpts)[]) {
    const x = v[k];
    if (x === undefined) continue;
    if (!OPTS[k](x)) return null;
    out[k] = k === 'upgrades' ? upgrades(x) : Array.isArray(x) ? [...x] : x;
  }
  return out as unknown as WorldOpts;
}

/**
 * A ghost, or null for anything that is not one. `v` is the stored or sent value: a JSON string (held to
 * GHOST_MAX characters before it is parsed) or the object a storage API already parsed. One from another
 * SIM_VERSION is read, and found stale by the caller.
 */
export function readGhost(v: unknown): Ghost | null {
  try {
    if (typeof v === 'string' && v.length > GHOST_MAX) return null;
    const g: unknown = typeof v === 'string' ? JSON.parse(v) : v;
    if (!record(g)) return null;
    if (typeof v !== 'string' && JSON.stringify(g).length > GHOST_MAX) return null;
    const { v: ver, end, h, s, d } = g;
    if (!int(ver, 1, 9999) || !int(end, 1, MAX_END) || !int(s, 0, 1e7)) return null;
    if (typeof h !== 'string' || !HASH.test(h)) return null;
    if (typeof d !== 'string' || d.length > GHOST_MAX || d.length % 4 || !B64.test(d)) return null;
    const o = readOpts(g.o);
    if (!o) return null;
    const rows = unpackRows(d); // throws on rows it did not write
    if (rows.length > end || (rows.length && rows[rows.length - 1][0] >= end)) return null;
    return { v: ver, o, end, h, s, d };
  } catch {
    return null;
  }
}
