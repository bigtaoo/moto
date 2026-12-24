// G14: the trophy room's part of the save, and its score. `read` checks every field each time and writes nothing,
// so the score of a save is a pure function of it; what came in broken is back at none and the rest stands.

import { cupRaces } from '../../cup';
import type { Save } from '../../meta';
import { ROSTER, type WeaponKind } from '../../sim/config';
import type { LabSave } from '../core/dept';
import { classOf } from '../core/price';
import { count, isRec, part } from '../core/state';
import {
  CLASSES,
  FEATS,
  type Level,
  levelOf,
  MASTER_CASH,
  MEDALS,
  POINTS,
  RIDE_AT,
  RIDES,
  ROADS,
  reached,
  WEAPON_AT,
  WEAPONS,
} from './table';

/** A cup with one race to go: what the last one is added to (./medals.ts). */
export interface LastRace {
  cls: number;
  div: number;
  of: number;
  /** Points per rider id, 0 the player. */
  pts: number[];
}

/** What an old career had coming on its first visit, until it is taken. */
export interface Owe {
  /** Levels of mastery, medals and tiers it already had. */
  master: number;
  medals: number;
  feats: number;
  /** Before the class. */
  cash: number;
}

export interface Room {
  /** Races on each ride (VEHICLES index). */
  rides: number[];
  /** Knockdowns with each weapon. */
  weapons: Record<WeaponKind, number>;
  /** Medals by `class,road`: 0 to 3. */
  medals: Record<string, number>;
  /** Tiers of each feat. They are kept, as a count can fall: a rebuilt career starts its nemeses again. */
  feats: Record<string, number>;
  last: LastRace | null;
  /** `save.titles` at the last race settled. */
  titles: number;
  /** `save.played` when the room opened: the race that opened it is in the old counts already. */
  since: number;
  owe: Owe | null;
}

export const medalAt = (cls: number, div: number): string => `${cls},${div}`;

function lastOf(v: unknown): LastRace | null {
  if (!isRec(v) || !Array.isArray(v.pts) || v.pts.length !== ROSTER.length + 1) return null;
  const [cls, div, of] = [count(v.cls), count(v.div), count(v.of)];
  const pts = v.pts.map(count);
  if (cls === null || cls >= CLASSES || div === null || div >= ROADS || !of || pts.includes(null)) return null;
  return { cls, div, of, pts: pts as number[] };
}

/** All the levels of mastery, medals and tiers there are: nobody has more coming than that. */
const ALL = {
  master: RIDES * RIDE_AT.length + WEAPONS.length * WEAPON_AT.length,
  medals: CLASSES * ROADS * MEDALS,
  feats: FEATS.reduce((n, f) => n + f.steps.length, 0),
};

/** The cash is for the levels of mastery, so it can be no more than those pay in full. */
function oweOf(v: unknown): Owe | null {
  if (!isRec(v)) return null;
  const [master, medals, feats] = (['master', 'medals', 'feats'] as const).map((k) =>
    Math.min(ALL[k], count(v[k]) ?? 0),
  );
  const cash = Math.min(master * MASTER_CASH, count(v.cash) ?? 0);
  return cash ? { master, medals, feats, cash } : null;
}

export function read(save: LabSave): Room {
  const p = isRec(save.lab.trophy) ? save.lab.trophy : {};
  const rides = Array.isArray(p.rides) ? p.rides : [];
  const [weapons, medals, feats] = [p.weapons, p.medals, p.feats].map((x) => (isRec(x) ? x : {}));
  const room: Room = {
    rides: Array.from({ length: RIDES }, (_, i) => count(rides[i]) ?? 0),
    weapons: Object.fromEntries(WEAPONS.map((k) => [k, count(weapons[k]) ?? 0])) as Room['weapons'],
    medals: {},
    feats: Object.fromEntries(FEATS.map((f) => [f.id, Math.min(f.steps.length, count(feats[f.id]) ?? 0)])),
    last: lastOf(p.last),
    titles: count(p.titles) ?? save.titles,
    since: count(p.since) ?? 0,
    owe: oweOf(p.owe),
  };
  for (let c = 0; c < CLASSES; c++)
    for (let d = 0; d < ROADS; d++) {
      const n = count(medals[medalAt(c, d)]);
      if (n) room.medals[medalAt(c, d)] = Math.min(MEDALS, n);
    }
  return room;
}

/** Back onto the save. A newer build's own fields stay. */
export const put = (save: LabSave, room: Room): void => {
  Object.assign(part(save as Save, 'trophy'), room);
};

const sum = (of: readonly number[]): number => of.reduce((a, n) => a + n, 0);

export const mastered = (r: Room): number =>
  sum(r.rides.map((n) => reached(RIDE_AT, n))) + sum(WEAPONS.map((k) => reached(WEAPON_AT, r.weapons[k])));
export const medalled = (r: Room): number => sum(Object.values(r.medals));
export const tiered = (r: Room): number => sum(Object.values(r.feats));

export const points = (r: Room): number =>
  POINTS.master * mastered(r) + POINTS.medal * medalled(r) + POINTS.feat * tiered(r);

/** The room's level on this save. */
export const standing = (save: LabSave): Level => levelOf(points(read(save)));

/** The cup as it stands, if only its last race is left. */
export const lastRace = (save: LabSave): LastRace | null =>
  save.cup.race > 0 && save.cup.race === cupRaces(save.cup) - 1
    ? { cls: classOf(save as Save), div: save.div, of: cupRaces(save.cup), pts: [...save.cup.pts] }
    : null;
