// Who is on the grid and what is on the road when a race opens. World's constructor did this inline until
// §3.3.98; the order of the dice rolls is the same, so a seed still opens the same race.

import * as C from './config';
import * as L from './ladder';
import { spawnCar } from './traffic';
import { newRider, type RiderSpec } from './rider';
import { TRAIT_OF, traitAccel } from './traits';
import type { World } from './world';
import type { WorldOpts } from './types';

function addRider(w: World, o: RiderSpec): void {
  w.riders.push(newRider(w.riders.length, o));
}

/**
 * The player at the back of the grid, the roster in rows ahead of them, two thugs off the road until an
 * ambush calls them and the player's hired teammate, if any; then each AI rider's reflexes. `rk` is the rookie count the race eases by (-1: none).
 */
export function lineUp(w: World, opts: WorldOpts, rk: number, bats: boolean): void {
  const up = opts.upgrades ?? { top: 0, steer: 0, hp: 0 };
  const v = L.VEHICLES[w.vehicle];
  const grid = (i: number) => ({ x: C.LANE_X[1 + (i % 3)] + (i >= 3 ? -0.9 : 0.9), z: 14 - Math.floor(i / 3) * 6 });
  // Player starts at the back of the grid so the first fight comes within seconds.
  addRider(w, {
    name: 'You',
    isPlayer: true,
    x: C.LANE_X[2],
    z: 2,
    top: C.PLAYER_BASE.top + v.top + up.top * L.UPGRADE_STEP.top,
    steer: C.PLAYER_BASE.steer + v.steer + up.steer * L.UPGRADE_STEP.steer,
    hp: C.PLAYER_BASE.hp + v.hp + up.hp * L.UPGRADE_STEP.hp,
    accel: C.PLAYER_BASE.accel + v.accel,
    aggr: 0,
    aware: 1,
    body: C.PLAYER_BODY,
    ride: C.PLAYER_RIDE,
    weapon: opts.weapon ?? (bats ? 'bat' : undefined),
    strap: opts.weapon !== undefined,
  });
  C.ROSTER.forEach((s, i) => {
    const g = grid(i);
    const d = w.div;
    const nem = i + 1 === w.nemesis;
    addRider(w, {
      name: s.name,
      isPlayer: false,
      x: g.x,
      z: g.z,
      top: s.top + d.top + C.rookieTop(rk) + (nem ? C.NEMESIS.top : 0),
      steer: (L.RIVAL_STEER * (s.top + d.top)) / L.RIVAL_SPEED,
      hp: C.RIVAL_HP + d.hp + (nem ? C.NEMESIS.hp : 0),
      hit: d.dmg,
      aggr: Math.min(1, s.aggr + d.mind + (nem ? C.NEMESIS.aggr : 0)),
      aware: Math.min(1, s.aware + d.mind),
      body: s.body,
      ride: s.ride,
      weapon: bats ? 'bat' : s.weapon,
      trait: TRAIT_OF[i],
      accel: C.PLAYER_BASE.accel * traitAccel(w, TRAIT_OF[i]),
    });
  });
  // Two thugs, off the road until an ambush calls them.
  for (let i = 0; i < 2; i++) {
    const G = C.GANG;
    addRider(w, {
      name: G.name,
      isPlayer: false,
      x: 0,
      z: -1000,
      top: G.top,
      steer: G.steer,
      hp: G.hp,
      aggr: G.aggr,
      aware: G.aware,
      body: G.body,
      ride: G.ride,
    });
    const t = w.riders[w.riders.length - 1];
    t.thug = true;
    t.state = 'away';
    t.accel = G.accel;
  }
  // the teammate hired at the pit (src/sim/wingman.ts), beside the player at the back of the grid
  if (opts.wingman && !opts.chase) {
    const p = w.riders[0];
    // WING's own fields (name, hp, steer, wits, colours) are a rider's; the rest newRider leaves alone
    addRider(w, {
      ...C.WING,
      isPlayer: false,
      x: C.LANE_X[3],
      z: p.z - 3,
      top: p.top * C.WING.top,
      accel: p.accel,
    });
    w.riders[w.riders.length - 1].ally = true;
  }
  // each AI rider's reflexes: the more aware, the quicker it sees and the slicker it changes line
  for (const r of w.riders) {
    if (r.isPlayer) continue;
    const A = C.AI;
    r.react = Math.round(A.react[1] - (A.react[1] - A.react[0]) * r.aware) + w.aiRng.int(3);
    r.latAcc = A.latAcc[0] + (A.latAcc[1] - A.latAcc[0]) * r.aware;
    r.intentT = w.aiRng.int(C.TICK_HZ);
  }
}

/** The traffic the race opens with, and the weapons lying on the road. */
export function openRoad(w: World, rk: number, bats: boolean): void {
  // the field of traffic the race opens with, spaced out by the same easing (else the rookie race starts
  // in the wall of cars its lower density was meant to take away)
  const fill = Math.max(0.2, C.rookieEase(rk, 'traffic'));
  for (let z = 70; z < 70 + C.TRAFFIC.ahead; z += (25 + w.traffic.float() * 20) / fill) spawnCar(w, z);
  for (const f of C.PICKUP_AT) {
    let x: number = C.LANE_X[1 + w.traffic.int(3)];
    let z = w.length * f;
    // not behind the cones, nor right in front of a ramp
    if (w.road.worksHi(z) < x + 0.5) x = C.LANE_X[2];
    for (const r of w.road.ramps) if (!r.trail && Math.abs(r.x - x) < 1 && Math.abs(r.z - z) < 15) z = r.z - 20;
    let roll = w.traffic.float();
    const kind = bats ? 'bat' : (C.PICK.find(([, p]) => (roll -= p) < 0)?.[0] ?? 'pan');
    w.pickups.push({ id: w.nextId++, x, z, kind });
  }
}
