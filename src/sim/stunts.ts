// The player's showing off and the big moments: bowling riders over with the tumbling body, landing a ramp on
// someone, the taunt after a takedown, and the boss of the cup's last race.

import * as C from './config';
import * as RC from './roadConfig';
import { BOWL, TAUNT, BOSS, BOSS_MOVE } from './fun';
import { Prng } from './rng';
import { clamp, type Rider } from './types';
import type { World } from './world';
import { knockOff } from './combat';
import { by, seatOf, type Seat } from './seats';

/** Down and tumbling: the player leans the body sideways, and riders in its way are bowled over. */
export function bowl(w: World, r: Rider): void {
  if (!r.isPlayer || r.speed < BOWL.minSpeed) return;
  const s = seatOf(w, r);
  const inp = s.input;
  const dir = inp.targetX !== null ? clamp((inp.targetX - r.x) * 0.7, -1, 1) : clamp(inp.steer, -1, 1);
  if (dir !== 0) {
    const x = w.road.clampX(r.x + dir * BOWL.slide * C.DT, r.z);
    r.slide += x - r.x;
    r.x = x;
  }
  const near = w.build ? w.build.bowl * 1e-3 : 1;
  for (const o of w.riders) {
    if (r.bowled >= BOWL.max) return;
    if (o === r || o.state !== 'ride' || o.airT > 0 || o.invT > 0) continue;
    if (Math.abs(o.x - r.x) > BOWL.x * near || Math.abs(o.z - r.z) > BOWL.z * near) continue;
    r.bowled++;
    r.atkSide = o.x >= r.x ? 1 : -1;
    o.hitBy = r.id;
    s.flair.bowls++;
    s.flair.bowlPay += BOWL.pay;
    w.events.push({ type: 'bowl', rider: o.id, pay: BOWL.pay, ...by(w, r) });
    knockOff(w, o, r);
  }
}

/** Down off a ramp: a little faster, and anyone landed on is knocked off. */
export function land(w: World, r: Rider): void {
  r.speed = Math.min(r.speed * RC.RAMP.boost, r.top * 1.15);
  let stomp = -1;
  for (const o of w.riders) {
    if (o === r || o.state !== 'ride' || o.airT > 0 || o.invT > 0) continue;
    if (Math.abs(o.x - r.x) < RC.RAMP.stompX && Math.abs(o.z - r.z) < RC.RAMP.stompZ) {
      stomp = o.id;
      r.atkSide = o.x >= r.x ? 1 : -1;
      o.hitBy = r.id;
      knockOff(w, o, r);
      break;
    }
  }
  w.events.push({ type: 'land', rider: r.id, stomp });
}

/** The player's taunt key: within the window after a takedown it pays a little and costs some pace. */
export function taunt(w: World, s: Seat, p: Rider): void {
  if (s.tauntT > 0) s.tauntT--;
  if (!s.input.taunt) return;
  s.input.taunt = false;
  if (s.tauntT === 0 || p.state !== 'ride') return;
  s.tauntT = 0;
  p.speed *= TAUNT.slow;
  s.flair.taunts++;
  s.flair.tauntPay += TAUNT.pay;
  w.events.push({ type: 'taunt', pay: TAUNT.pay, ...by(w, p) });
}

/** The cup's last race: one rival (never the nemesis) is the boss. */
export function crownBoss(w: World): void {
  const ids = w.riders.filter((r) => !r.isPlayer && !r.thug && !r.ally && r.id !== w.nemesis).map((r) => r.id);
  const b = w.riders[ids[w.funRng.int(ids.length)]];
  crown(b);
  w.boss = b.id;
}

function crown(b: Rider): void {
  b.boss = true;
  b.hp = b.maxHp = b.maxHp + BOSS.hp;
  b.top += BOSS.top;
  b.aggr = Math.min(1, b.aggr + BOSS.aggr);
}

/** A second boss (G18b): what World.boss, bossT and bossCd are for the first, and which of the two have been paid for. */
export interface Twin {
  id: number;
  bossT: number;
  bossCd: number;
  paid: number[];
}

/**
 * The second of two bosses, from dice of its own, so the race is otherwise the one with a single boss. It has another move
 * (fun.ts BOSS_MOVE.twin) and starts half a cooldown behind, so the two don't wind up together.
 */
export function crownTwin(w: World): Twin | undefined {
  const free = w.riders.filter((r) => !r.isPlayer && !r.thug && !r.ally && !r.boss && r.id !== w.nemesis);
  if (w.boss < 0 || !free.length) return undefined;
  const b = free[new Prng(w.seed * 41 + 23).int(free.length)];
  crown(b);
  return { id: b.id, bossT: 0, bossCd: Math.round((BOSS_MOVE.cd * C.TICK_HZ) / 2), paid: [] };
}

/**
 * Called when a human (seat `s`) puts someone down: their taunt window opens, and the boss' first fall pays
 * its bounty, once a race, to whoever put it down first.
 */
export function playerDowned(w: World, s: Seat, v: Rider, p: Rider): void {
  s.tauntT = TAUNT.ticks;
  if (!v.boss || (w.twin ? w.twin.paid.includes(v.id) : bossPaid(w))) return;
  const pay = Math.round(BOSS.pay * w.div.prize);
  w.twin?.paid.push(v.id); // of two bosses each pays, once
  s.flair.bossPay += pay;
  w.events.push({ type: 'boss', rider: v.id, pay, ...by(w, p) });
}

/** The boss' bounty has been paid this race, to any seat. */
function bossPaid(w: World): boolean {
  for (let k = 0; k < w.seatCount; k++) if (w.seat(k).flair.bossPay > 0) return true;
  return false;
}
