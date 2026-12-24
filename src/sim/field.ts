// Who is on the grid and what is on the road when a race opens. World's constructor did this inline until
// §3.3.98; the order of the dice rolls is the same, so a seed still opens the same race.

import * as C from './config';
import * as L from './ladder';
import { spawnCar } from './traffic';
import { newRider, type RiderSpec } from './rider';
import { TRAIT_OF, traitAccel } from './traits';
import { EVEN_LEVEL, knack, newSeat, rivalSlot, seatId, seatSlot, seatsIn, type MoreSeat } from './seats';
import { through, type Fighter } from './build';
import { Prng } from './rng';
import { CLASSES } from './classes';
import { NIGHT } from './roads';
import { loaded, onRoad } from './armKnacks';
import type { World } from './world';
import type { Rider, SeatOpts, WorldOpts } from './types';

function addRider(w: World, o: RiderSpec): void {
  w.riders.push(newRider(w.riders.length, o));
}

/** A human seat's rider: its ride, its upgrades, its weapon, at its slot at the back of the grid. */
function addHuman(w: World, k: number, s: SeatOpts, even: boolean, bats: boolean): void {
  const up = even
    ? { top: EVEN_LEVEL, steer: EVEN_LEVEL, hp: EVEN_LEVEL }
    : (s.upgrades ?? { top: 0, steer: 0, hp: 0 });
  const v = L.VEHICLES[Math.min(Math.max(Math.floor(s.vehicle ?? 0), 0), L.VEHICLES.length - 1)];
  const at = seatSlot(k);
  const b = w.build;
  addRider(w, {
    name: 'You',
    isPlayer: true,
    x: at.x,
    z: at.z,
    top: C.PLAYER_BASE.top + v.top + up.top * L.UPGRADE_STEP.top + (b ? b.top * 1e-3 : 0),
    steer: (C.PLAYER_BASE.steer + v.steer + up.steer * L.UPGRADE_STEP.steer) * (b ? b.steer * 1e-3 : 1),
    hp: C.PLAYER_BASE.hp + v.hp + up.hp * L.UPGRADE_STEP.hp,
    accel: (C.PLAYER_BASE.accel + v.accel) * (b ? b.accel * 1e-3 : 1),
    aggr: 0,
    aware: 1,
    body: C.PLAYER_BODY,
    ride: C.PLAYER_RIDE,
    weapon: s.weapon ?? (bats ? 'bat' : undefined),
    strap: s.weapon !== undefined,
  });
}

/**
 * The player at the back of the grid, the roster in rows ahead of them, two thugs off the road until an
 * ambush calls them and the player's hired teammate, if any; then each AI rider's reflexes. `rk` is the rookie count the race eases by (-1: none).
 *
 * A multiplayer race (WorldOpts.seats, §3.3.138) puts every human at the back, and the roster's last ones
 * stay home to keep the grid at eight: rider 0 is seat 0, the rivals come next and the other seats after
 * them (seatId), so the two thugs keep ids 8 and 9. Returns the seats past the first, if any.
 */
export function lineUp(w: World, opts: WorldOpts, rk: number, bats: boolean): MoreSeat[] | undefined {
  const n = seatsIn(opts);
  const even = opts.even === true && n > 1; // a multiplayer race only: single player rides what it bought
  // Player starts at the back of the grid so the first fight comes within seconds.
  addHuman(w, 0, { vehicle: w.vehicle, weapon: opts.weapon, upgrades: opts.upgrades }, even, bats);
  C.ROSTER.slice(0, C.ROSTER.length + 1 - n).forEach((s, i) => {
    const g = rivalSlot(i);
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
      weapon: bats || (w.night && i % NIGHT.armed === 0) ? 'bat' : s.weapon,
      trait: TRAIT_OF[i],
      accel: C.PLAYER_BASE.accel * traitAccel(w, TRAIT_OF[i]),
    });
  });
  const more: MoreSeat[] = [];
  for (let k = 1; k < n; k++) {
    const s = opts.seats?.[k - 1] ?? {};
    addHuman(w, k, s, even, bats);
    const id = seatId(k, n);
    more.push(newSeat(id, w.riders[id].x, Math.min(Math.max(Math.floor(s.vehicle ?? 0), 0), L.VEHICLES.length - 1)));
  }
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
      hp: w.night ? NIGHT.hp : G.hp,
      aggr: G.aggr,
      aware: w.night ? NIGHT.aware : G.aware,
      body: G.body,
      ride: G.ride,
    });
    const t = w.riders[w.riders.length - 1];
    t.thug = true;
    t.state = 'away';
    t.accel = G.accel;
  }
  // the teammate hired at the pit (src/sim/wingman.ts), beside the player at the back of the grid
  if (opts.wingman && !opts.chase && n === 1) {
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
  return n > 1 ? more : undefined;
}

/**
 * Everyone's attack and defence, in a race that has a licence class, a league's rivals or the player's block
 * (G02, WorldOpts). The class arms the whole field, the thugs too; the teammate has the block's `wing`.
 */
export function arm(w: World, opts: WorldOpts): void {
  const set = (r: Rider, f: Fighter) => {
    r.dealt = f.dealt;
    r.taken = f.taken;
  };
  const foe = opts.cls === undefined ? 0 : CLASSES[opts.cls].foe[w.div.tier];
  for (const r of w.riders) {
    const own = opts.rivalBuild?.[r.id - 1];
    if (r.isPlayer || r.ally) {
      if (w.build) set(r, r.ally ? w.build.wing : w.build);
    } else if (own && !r.thug) {
      set(r, own);
      r.top += own.top * 1e-3;
    } else if (foe) set(r, { dealt: r.thug && w.night ? Math.round(foe * NIGHT.hit) : foe, taken: through(foe) });
  }
  if (!foe && !w.build && !opts.rivalBuild) return;
  // where each side's leftovers start, anywhere in a blow: from nought, every race's first blow would do
  // nothing at all on a rider 1% above the field
  const at = new Prng(w.seed * 31 + 17);
  w.due = [at.int(1024) / 1024, at.int(1024) / 1024];
  if (!w.build) return;
  const p = w.player;
  p.steer *= knack(w, p, 'grip') || 1;
  if (knack(w, p, 'two') > 1) p.spare = 'pan';
  loaded(w, p);
}

/** The traffic the race opens with, and the weapons lying on the road. */
export function openRoad(w: World, rk: number, bats: boolean, arms: number): void {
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
    const roll = w.traffic.float();
    const kind = bats ? 'bat' : onRoad(roll, arms);
    w.pickups.push({ id: w.nextId++, x, z, kind });
  }
}
