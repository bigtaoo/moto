// A rider as the race starts them: every field at rest, and a memory in which they have always been where
// they stand. World built this inline until §3.3.98.

import * as C from './config';
import { nearestLane } from './lanes';
import type { Rider, Trait } from './types';

/** What differs from one rider to the next when the race lines them up. */
export interface RiderSpec {
  name: string;
  isPlayer: boolean;
  x: number;
  z: number;
  top: number;
  steer: number;
  hp: number;
  hit?: number;
  accel?: number;
  aggr: number;
  aware: number;
  body: number;
  ride: number;
  weapon?: C.WeaponKind;
  strap?: boolean;
  trait?: Trait;
}

export function newRider(id: number, o: RiderSpec): Rider {
  const r: Rider = {
    id,
    name: o.name,
    isPlayer: o.isPlayer,
    x: o.x,
    z: o.z,
    px: o.x,
    pz: o.z,
    vx: 0,
    speed: 0,
    top: o.top,
    accel: o.accel ?? C.PLAYER_BASE.accel,
    steer: o.steer,
    hp: o.hp,
    maxHp: o.hp,
    hit: o.hit ?? 0,
    wantX: o.x,
    braking: false,
    state: 'ride',
    bandT: 0,
    downT: 0,
    runT: 0,
    bikeX: o.x,
    bikeZ: o.z,
    bikePX: o.x,
    bikePZ: o.z,
    bikeV: 0,
    bikeVx: 0,
    invT: 0,
    atkT: 0,
    atkSide: 1,
    atkCd: 0,
    charge: 0,
    power: 0,
    hitT: 0,
    weapon: o.weapon ?? null,
    strap: o.strap ?? false,
    finished: false,
    place: 0,
    aggr: o.aggr,
    aware: o.aware,
    body: o.body,
    ride: o.ride,
    koPlayer: 0,
    koByPlayer: 0,
    rubT: 0,
    rubSide: 1,
    thug: false,
    ally: false,
    huntT: 0,
    gang: 'lurk',
    gangT: 0,
    role: 'strike',
    pace: 0,
    react: 10,
    latV: 0,
    latAcc: 16,
    intent: 'race',
    intentT: 0,
    lane: nearestLane(o.x),
    escX: o.x,
    escT: 0,
    foe: -1,
    foeSide: 1,
    foeOff: 1.6,
    wob: 0,
    wobTo: 0,
    hitBy: -1,
    hx: [],
    hz: [],
    hv: [],
    stagT: 0,
    shoveT: 0,
    openT: 0,
    aim: -1,
    aimX: 0,
    aimZ: 0,
    aimVx: 0,
    aimV: 0,
    lo: -C.EDGE,
    hi: C.EDGE,
    airT: 0,
    airMax: 0,
    cutId: -1,
    cutTake: false,
    boss: false,
    blindT: 0,
    ammo: C.GEAR.shots,
    spare: null,
    slide: 0,
    bowled: 0,
    trait: o.trait ?? 'none',
    traitT: 0,
    traitCd: 0,
    traitN: 0,
  };
  resetMemory(r);
  return r;
}

/** Forget where a rider was: it has always been where it is now (a thug pulling onto the road). */
export function resetMemory(r: Rider): void {
  for (let i = 0; i < C.AI.memory; i++) {
    r.hx[i] = r.x;
    r.hz[i] = r.z;
    r.hv[i] = r.speed;
  }
}
