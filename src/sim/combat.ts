// Blows: who can be hit, swings and what they do, knock-offs and crashes, and who gets the credit.

import * as C from './config';
import * as LAW from './law';
import { clamp, type Rider, type Pickup, type CrashCause } from './types';
import type { World } from './world';
import { chainKo } from './flair';
import { onCredit } from './chase';
import { pour } from './hazards';
import { playerDowned } from './stunts';
import { BOSS } from './fun';
import { PERK } from './ladder';
import { land } from './build';
import { bagTakes } from './rideKnacks';
import { ARM, armFx, armReach, loaded, spend, strikeExtra, swung } from './armKnacks';
import { HABITS } from './wingman';
import { GIVE, hunted, hunting, pack } from './hunting';
import { knack, seatOf, type Seat } from './seats';
import { firstCup } from './traits';

/** The player and the teammate they hired never land a blow on each other (src/sim/wingman.ts). */
const friends = (w: World, a: Rider, b: Rider): boolean =>
  (a.isPlayer ? b.ally : a.ally && b.isPlayer) || pack(w, a, b);

/** The rider `r` could hit right now on either side, nearest first. */
export function targetFor(w: World, r: Rider, tol = 0): Rider | null {
  const reach = C.ATTACK.reachX + armReach(w, r) + tol;
  let best: Rider | null = null;
  let bestD = Infinity;
  for (const o of w.riders) {
    if (o === r || o.state !== 'ride' || o.airT > 0 || friends(w, r, o)) continue;
    const dx = Math.abs(o.x - r.x);
    const dz = Math.abs(o.z - r.z);
    if (dz > C.ATTACK.reachZ + tol || dx > reach || dx < C.ATTACK.minX) continue;
    if (w.road.apart(r.x, r.z, o.x, o.z)) continue;
    const d = dx + dz;
    if (d < bestD) {
      bestD = d;
      best = o;
    }
  }
  return best;
}

/** The player's blows from this tick's input: a tap slaps; holding winds up, and letting go throws a haymaker. */
export function playerAttack(w: World, s: Seat, p: Rider): void {
  const inp = s.input;
  if (inp.attack) tryAttack(w, p);
  inp.attack = false;
  const K = C.CHARGE;
  if (inp.charge && p.state === 'ride' && !p.finished) {
    // the toilet rocket's knack: winds up twice as fast (src/sim/ladder.ts PERK)
    p.charge = Math.min(K.full, p.charge + (knack(w, p, 'rocket') * PERK.rocket || 1));
    if (p.charge >= K.min) p.speed *= K.drag;
    return;
  }
  if (p.charge >= K.min) tryAttack(w, p, p.charge / K.full);
  p.charge = 0;
}

/** Start a swing; `power` (0..1) makes it a haymaker (C.CHARGE). */
export function tryAttack(w: World, r: Rider, power = 0): boolean {
  if (r.state !== 'ride' || r.airT > 0 || r.atkT > 0 || r.atkCd > 0 || r.blindT > 0) return false;
  // the oil can isn't swung: it is poured out behind; the cone is thrown
  const use = r.weapon && C.WEAPON[r.weapon].use;
  if (use === 'pour') return pour(w, r);
  if (use === 'throw') return toss(w, r);
  r.power = power;
  const t = targetFor(w, r, 0.3);
  r.atkSide = t ? (t.x >= r.x ? 1 : -1) : r.atkSide === 1 ? -1 : 1;
  r.atkT = r.isPlayer ? C.ATTACK.windup : C.ATTACK.windupAI;
  const wait = C.ATTACK.cooldown * ((r.weapon && C.WEAPON[r.weapon].cd) || 1);
  r.atkCd = wait * (1 - armFx(w, r, 'cd') * 1e-3) + r.atkT - C.ATTACK.windup;
  // the player's blow is out at once; an AI rider holds its pace through the wind-up and loses it on the blow
  if (r.isPlayer) r.speed *= C.ATTACK.selfSlow;
  r.aim = t ? t.id : -1;
  if (t) {
    r.aimX = t.x;
    r.aimZ = t.z;
    r.aimVx = (t.x - t.px) * C.TICK_HZ;
    r.aimV = t.speed;
  }
  w.events.push({ type: 'swing', rider: r.id, side: r.atkSide, aim: r.aim, windup: r.atkT, power });
  return true;
}

/**
 * Throw the cone at whoever is nearest ahead in its line (§3.3.110). A rival keeps it until someone is there;
 * the player's goes whether or not it finds anyone.
 */
function toss(w: World, r: Rider): boolean {
  let t: Rider | null = null;
  for (const o of w.riders)
    if (
      o !== r &&
      !friends(w, r, o) &&
      o.state === 'ride' &&
      o.invT === 0 &&
      o.z - r.z > 1 &&
      o.z - r.z < C.GEAR.throw + armFx(w, r, 'range') * 1e-3 &&
      Math.abs(o.x - r.x) < C.GEAR.throwX &&
      (!t || o.z < t.z)
    )
      t = o;
  if (!t && !r.isPlayer) return false;
  r.atkCd = C.ATTACK.cooldown;
  r.power = 0;
  w.events.push({ type: 'throw', rider: r.id, to: t ? t.id : -1 });
  if (t) {
    r.atkSide = t.x >= r.x ? 1 : -1;
    strike(w, r, t, false);
  }
  spend(w, r, true);
  return true;
}

export function resolveAttack(w: World, r: Rider): void {
  if (r.atkT <= 0) return;
  if (--r.atkT > 0 || r.state !== 'ride' || r.airT > 0) return;
  const A = C.ATTACK;
  if (!r.isPlayer) r.speed *= A.selfSlow;
  // the office chair's knack: it swivels, and the swing finds a rider on either side
  const swivel = knack(w, r, 'swivel');
  const reach = (A.reachX + armReach(w, r) + 0.4 + r.power * C.CHARGE.reach) * (swivel || 1);
  // an AI rider swings at where its target was heading when it wound up: off that line by now, it misses them
  let dodged: Rider | null = null;
  if (!r.isPlayer && r.aim >= 0) {
    const t = w.riders[r.aim];
    const k = A.windupAI * C.DT;
    if (Math.abs(t.x - (r.aimX + r.aimVx * k)) > A.dodgeX || Math.abs(t.z - (r.aimZ + r.aimV * k)) > A.dodgeZ)
      dodged = t;
  }
  /** The nearest in the swing's way on side `side` (0: either), but for `not`. */
  const inReach = (side: number, not: Rider | null): Rider | null => {
    let victim: Rider | null = null;
    let bestD = Infinity;
    for (const o of w.riders) {
      if (o === r || o === dodged || o === not || o.state !== 'ride' || o.invT > 0 || o.airT > 0 || friends(w, r, o))
        continue;
      if (w.road.apart(r.x, r.z, o.x, o.z)) continue;
      const dx = side ? (o.x - r.x) * side : Math.abs(o.x - r.x);
      const dz = Math.abs(o.z - r.z);
      if (dx < A.minX - 0.2 || dx > reach || dz > A.reachZ + 0.4) continue;
      if (dx + dz < bestD) {
        bestD = dx + dz;
        victim = o;
      }
    }
    return victim;
  };
  const victim = inReach(swivel ? 0 : r.atkSide, null);
  if (!victim) {
    // swung at a human and missed: overbalanced and wide open for a moment
    if (!r.isPlayer && r.aim >= 0 && w.riders[r.aim].isPlayer) {
      r.openT = A.open;
      r.speed *= 0.94;
      w.events.push({ type: 'whiff', rider: r.id, dodged: dodged !== null });
    }
    return;
  }
  if (swivel) r.atkSide = victim.x >= r.x ? 1 : -1;
  // the road sign goes through a second rider beside the first
  const held = r.weapon;
  const next = held === 'sign' || armFx(w, r, 'sweep') ? inReach(r.atkSide, victim) : null;
  strike(w, r, victim, r.isPlayer && victim.openT > 0);
  if (next) strike(w, r, next, false);
  // the extinguisher sprays rather than strikes, and runs dry
  if (r.weapon === 'foam') {
    victim.blindT = C.GEAR.blind;
    spend(w, r, false);
  }
  swung(w, r, held);
}

/** `r`'s blow (or thrown cone) lands on `victim`. */
function strike(w: World, r: Rider, victim: Rider, counter: boolean): void {
  const A = C.ATTACK;
  // the boss is armoured: a blow does one damage (a full haymaker two) and barely moves it
  const prize = hunted(w, victim); // a hunt's boss takes the whole blow, off its own bar (hunt.ts)
  const base =
    victim.boss && !prize
      ? r.power >= 1
        ? 2
        : 1
      : (r.weapon ? C.WEAPON[r.weapon].dmg : 1) +
        r.hit +
        (counter ? A.counterDmg : 0) +
        (r.power >= 1 ? C.CHARGE.dmg : 0) +
        (r.ammo === 1 ? armFx(w, r, 'last') : 0);
  const bag = bagTakes(w, victim);
  const dmg = bag ? 0 : prize ? (hunting.rules?.huntBlow(w, r, victim, base) ?? 0) : land(w, r, victim, base);
  if (!prize) victim.hp -= dmg;
  victim.vx +=
    r.atkSide *
    (prize ? GIVE : 1) *
    (r.weapon && C.WEAPON[r.weapon].pull ? -1 : 1) *
    (1 + armFx(w, r, 'push') * 1e-3) *
    (A.push + (r.weapon ? C.WEAPON[r.weapon].push : 0) + r.power * C.CHARGE.push) *
    (victim.boss ? BOSS.push : 1) *
    (knack(w, r, 'heavy') * PERK.heavy || 1) *
    (r.isPlayer && w.build ? w.build.push * 1e-3 : 1);
  victim.latV = 0;
  victim.stagT = victim.isPlayer ? A.stagger.player : A.stagger.ai;
  victim.shoveT = C.SHOVE.ticks;
  victim.openT = 0;
  // level with whoever strikes it, a hunt's boss stays level: they lose as much pace by the swing
  victim.speed *= prize ? A.selfSlow : A.slow;
  strikeExtra(w, r, victim);
  victim.hitT = 6;
  victim.hitBy = r.id;
  const ko = victim.hp <= 0;
  w.events.push({
    type: 'hit',
    from: r.id,
    to: victim.id,
    side: r.atkSide,
    dmg,
    ko,
    counter,
    power: r.power,
  });
  if (r.isPlayer && patrolSees(w, r)) addHeat(w, ko ? LAW.HEAT.hit + LAW.HEAT.down : LAW.HEAT.hit);
  if (ko) {
    if (r.id === 0 && r.weapon) w.countArm(r.weapon);
    return knockOff(w, victim, r);
  }
  // the blow can knock their weapon loose: an empty hand takes it, an armed one knocks it to the road
  const loose = counter ? 1 : r.isPlayer ? C.STEAL.player + armFx(w, r, 'steal') * 1e-3 : C.STEAL.ai;
  if (victim.weapon && !armFx(w, victim, 'keep') && w.combatRng.float() < loose) {
    const kind = victim.weapon;
    victim.weapon = null;
    victim.strap = false; // knocked clean out of their hands, strapped on or not
    const took = r.weapon === null && !r.thug && !r.ally;
    if (took) {
      r.weapon = kind;
      loaded(w, r);
    } else
      w.pickups.push({
        id: w.nextId++,
        x: w.road.clampX(victim.x + r.atkSide * 1.2, victim.z + 6),
        z: victim.z + 6,
        kind,
      });
    w.events.push({ type: 'steal', from: r.id, to: victim.id, kind, took });
  }
}

/** A security buggy is close enough to see what human `r` is up to. */
export function patrolSees(w: World, r: Rider): boolean {
  return w.patrol.active && Math.abs(w.patrol.z - r.z) < LAW.HEAT.near;
}

export function addHeat(w: World, v: number): void {
  w.heat = clamp(w.heat + v, 0, w.heatCap);
}

/**
 * Whoever put `v` down gets the credit: the player's settle grudges, a rival's on the player starts one.
 * A multiplayer race keeps no grudges (§1.3 of the multiplayer plan): the credit goes to the human's seat.
 */
export function credit(w: World, v: Rider, by: Rider): void {
  if (by.isPlayer && w.grudges.has(v.id)) {
    w.grudgeKos++;
    w.grudges.delete(v.id);
  }
  if (by.isPlayer) {
    const s = seatOf(w, by);
    chainKo(w, s, by);
    playerDowned(w, s, v, by);
    v.koByPlayer++;
    if (v.id === w.nemesis) w.revenge++;
    if (w.chase) onCredit(w, v);
  }
  if (v.isPlayer && !by.isPlayer && !by.thug) {
    by.koPlayer++;
    if (by.koPlayer >= C.GRUDGE_AT && !w.more && !w.grudges.has(by.id) && by.id !== w.nemesis) {
      w.grudges.add(by.id);
      w.events.push({ type: 'grudge', rider: by.id });
    }
  }
}

export function knockOff(w: World, v: Rider, by: Rider): void {
  if (hunted(w, v)) return hunting.rules?.shrug(w, v, 'ko', by.atkSide * 6);
  if (by.isPlayer) seatOf(w, by).kos++;
  credit(w, v, by);
  crash(w, v, 'ko', by.atkSide * 6 * (by.weapon === 'hammer' ? ARM.hammer.fling : 1), by.weapon);
}

export function crash(w: World, r: Rider, c: CrashCause, vx: number, arm?: C.WeaponKind | null): void {
  if (r.state !== 'ride') return;
  if (hunted(w, r)) return hunting.rules?.shrug(w, r, c, vx);
  r.state = 'down';
  r.downT = C.DOWN.lie[c];
  r.bandT = Math.round((firstCup(w) ? C.AI.firstCupBand : C.AI.band).downSecs * C.TICK_HZ);
  r.runT = 0;
  r.vx = vx;
  r.bikeX = r.bikePX = r.x;
  r.bikeZ = r.bikePZ = r.z;
  r.bikeV = r.speed;
  r.bikeVx = vx * C.DOWN.bikeSide;
  r.atkT = 0;
  r.huntT = 0;
  r.latV = 0;
  r.airT = 0;
  r.slide = 0;
  r.bowled = 0;
  if (!r.thug) {
    r.intent = 'race';
    r.intentT = 0;
  }
  if (r.isPlayer) {
    seatOf(w, r).crashes++;
    w.threatCd = Math.max(w.threatCd, Math.round(C.LEADER.mercy * C.TICK_HZ));
  }
  w.events.push({ type: 'crash', rider: r.id, cause: c, vx, speed: r.speed, ...(arm ? { arm } : null) });
  // knocked into a car or the barrier just after a blow: that one counts for whoever struck
  if (c !== 'ko' && r.shoveT > 0 && r.hitBy >= 0) {
    const by = w.riders[r.hitBy];
    if (by.isPlayer) {
      seatOf(w, by).shoves++;
      if (patrolSees(w, by)) addHeat(w, LAW.HEAT.down);
    }
    credit(w, r, by);
    w.events.push({ type: 'shove', from: by.id, to: r.id, into: c });
  }
  r.shoveT = r.stagT = r.openT = 0;
  // What they bought is strapped to the scooter and goes down with them; anything picked up off the road
  // flies out of their hands.
  if (r.weapon && !r.strap && !armFx(w, r, 'keep')) {
    const p: Pickup = {
      id: w.nextId++,
      x: w.road.clampX(r.x + Math.sign(vx || 1) * 1.2, r.z + 6),
      z: r.z + 6,
      kind: r.weapon,
    };
    w.pickups.push(p);
    r.weapon = null;
  }
}

/**
 * A rider in the race running over a weapon on the road picks it up. And each tick: a blinded rider loses
 * pace (C.GEAR), and the shopping cart's second weapon comes to hand once the first is gone.
 */
export function updatePickups(w: World): void {
  for (const r of w.riders) {
    if (r.blindT > 0) {
      r.blindT--;
      r.speed *= C.GEAR.blindSlow;
    }
    if (!r.weapon && r.spare) {
      r.weapon = r.spare;
      r.spare = null;
      loaded(w, r);
    }
  }
  for (let i = w.pickups.length - 1; i >= 0; i--) {
    const k = w.pickups[i];
    for (const r of w.riders) {
      // a teammate leaves them for the player, but for the one who lives off them (wingman.ts)
      if (r.state !== 'ride' || r.finished || r.thug || (r.ally && !HABITS[w.mate ?? 0]?.forage)) continue;
      // the test scooter's knack: it picks things up from further off (src/sim/ladder.ts PERK)
      const m = knack(w, r, 'magnet') * PERK.magnet || 1;
      if (Math.abs(r.x - k.x) < 1.2 * m && Math.abs(r.z - k.z) < 1.6 * m) {
        if (knack(w, r, 'two') && r.weapon && !r.spare) r.spare = k.kind;
        else {
          r.weapon = k.kind;
          r.strap = false; // picked up off the road: held in a hand, not strapped on
          loaded(w, r);
        }
        w.pickups.splice(i, 1);
        w.events.push({ type: 'pickup', rider: r.id, kind: k.kind });
        w.events.push({ type: 'drop', pickup: k.id });
        break;
      }
    }
  }
}
