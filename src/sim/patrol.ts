// The test-site security buggy: when one is sent, how it chases, blocks, squeezes or waves its rider (the
// player, or a rival riding with them: patrolMark.ts) on, and how it keeps out of traffic and pushes riders aside.

import * as C from './config';
import * as LAW from './law';
import { clamp, type Side, type Patrol, type Rider } from './types';
import type { World } from './world';
import { nearestLane } from './lanes';
import { addHeat } from './combat';
import { by, seatOf } from './seats';
import { marked, pickMark } from './patrolMark';
import { patrolContacts, patrolTraffic } from './patrolBody';

/**
 * What a fine comes to here (3.3.52). The purse multiplies ~11x up the ladder; the fines used to be flat
 * money, so the same ticket was most of a first prize in Rookie Meadow and petty cash in Legend Neon Coast.
 * They are quoted in the first division's money and charged in the stage's.
 */
function bill(w: World, base: number, star: number): number {
  return Math.round((base + Math.floor(w.heat) * star) * w.div.prize);
}

export function updatePatrol(w: World): void {
  const pt = w.patrol;
  // the buggy is for the leading human, and the next one once they are home (src/sim/seats.ts), or for a rival
  // riding with them (§3.3.283); the heat is the whole race's, and so it stays one number on the World
  const p = pt.active ? marked(w) : w.lead;
  const P = LAW.PATROL;
  const riding = p.state === 'ride';
  w.heat = Math.max(0, w.heat - LAW.HEAT.decay * C.DT);
  const units = w.patrolCount + Math.floor(w.heat) * LAW.HEAT.units;
  if (!pt.active) {
    if (pt.wait > 0) pt.wait--;
    else if (riding && !p.finished && pt.units < units && p.z > w.patrolFrom && p.z < w.length - P.stopBefore)
      sendPatrol(w);
    return;
  }
  pt.t++;
  const gap = p.z - pt.z;
  // the driver goes by what it saw a moment ago, not by where the player is this very tick
  const s = w.seen(p, pt.react);
  const sGap = s.z - pt.z;
  // a lane's width to one side of the player, on a side with room
  const roadHi = w.road.worksHi(pt.z) - (P.halfW - P.riderHalfW);
  const beside = (side: Side): number => {
    const off = P.halfW + P.riderHalfW + 1.2;
    const x = s.x + side * off;
    return x <= roadHi && x >= -C.EDGE ? x : clamp(s.x - side * off, -C.EDGE, roadHi);
  };
  const warn = () => {
    // the siren is the player's; a rival's is there to be seen on the road
    if (pt.target < 0) w.events.push({ type: 'patrolWarn', ...by(w, p) });
  };
  const leave = () => {
    const mine = pt.target < 0;
    // done with a rival: from here on it is the player it keeps out of the way of, and out of the sight of
    pt.target = -1;
    if (mine && (pt.mode === 'squeeze' || pt.mode === 'block') && pt.hold > C.TICK_HZ / 2 && riding && !p.finished) {
      // it had them and they never pulled over: the ticket comes anyway, and it is dearer than stopping was
      const fine = bill(w, P.ticket, P.ticketStar);
      seatOf(w, p).fines += fine;
      w.events.push({ type: 'patrolTicket', fine, ...by(w, p) });
      addHeat(w, LAW.HEAT.flee);
    }
    pt.mode = 'leave';
    pt.t = 0;
  };
  const toBlock = () => {
    pt.mode = 'block';
    pt.laneX = C.LANE_X[nearestLane(s.x, false)];
    pt.laneT = P.laneHold;
  };
  if (p.finished && pt.mode !== 'leave') leave();
  // off down a trail: it can't follow
  if (pt.mode !== 'leave' && w.road.trailAt(p.x, p.z) !== 0) leave();
  // pulling over works: once the player (as far as it can tell) has slowed right down, it lets them off
  if ((pt.mode === 'squeeze' || pt.mode === 'block') && riding) {
    pt.slowT = s.speed < P.haltSpeed ? pt.slowT + 1 : 0;
    if (pt.slowT > P.haltSec * C.TICK_HZ) {
      pt.resume = pt.mode;
      pt.mode = 'halt';
    }
  }
  let want = pt.x;
  let speed = pt.speed;
  let steer = P.steer;
  switch (pt.mode) {
    case 'chase':
      // while the player is down it hangs back and waits for them to get going again
      speed = riding ? s.speed + P.chaseGain + Math.max(0, sGap - 30) * 0.25 : s.speed + clamp(sGap - 30, -8, 8);
      // come up a lane over, never into the player's back: on their left to shove them right onto the
      // shoulder, unless they're out in the oncoming lane
      pt.side = s.x < -3.5 ? 1 : -1;
      want = beside(pt.side);
      if (gap > P.outrun && pt.target < 0) return patrolGone(w); // too quick for it: it never catches up
      if (gap > P.outrun || pt.t > P.giveUp * C.TICK_HZ || p.finished) leave();
      else if (riding && gap < P.warnAt) {
        pt.mode = 'squeeze';
        pt.t = pt.hold = 0;
        warn();
      }
      break;
    case 'lurk': {
      // cruise in its lane until the player comes up behind, then pull across in front of them, or wait
      // until they're level and lean in
      // a set pace, not the player's: if it matched them it could drag along someone stuck behind it
      speed = p.top * pt.pace;
      const inLane = Math.abs(p.x - pt.x) < P.halfW + P.riderHalfW + 0.5;
      // a squeezer speeds up as the player closes so they draw level slowly instead of running into its back
      if (pt.move === 'squeeze' && -sGap < 25 && riding) speed = Math.max(4, s.speed - clamp(-sGap * 0.3, 1.5, 6));
      if (riding && (pt.move === 'block' ? -gap < pt.pullOutAt : gap > -1 || (inLane && -gap < 8))) {
        if (pt.move === 'block') toBlock();
        else pt.mode = 'squeeze';
        pt.t = pt.hold = 0;
        warn();
      } else if (gap > P.halfL + 2)
        leave(); // got past it while down
      else if (pt.t > P.giveUp * C.TICK_HZ) {
        if (-gap > 60 && pt.target < 0) return patrolGone(w); // never came: it turns off far up the road
        leave();
      }
      break;
    }
    case 'block': {
      // sit in front of the player and slow down. It follows their lane, not their every twitch: only
      // a lane change it is sure of (they are well over the line), and not straight back again, so a
      // feint pulls it the wrong way and a real one leaves it a beat behind
      const lead = pt.z - s.z;
      if (lead < 12) pt.hold++; // the clock runs once it's actually in their way
      const k = clamp(pt.hold / pt.press, 0, 1);
      const pace = P.blockPace[0] + (P.blockPace[1] - P.blockPace[0]) * k;
      speed = clamp(s.speed + (pt.blockAhead - lead) * 1.5, s.speed * 0.5, p.top * pace);
      pt.laneT++;
      // it switches lane on what it saw them actually do, not on a guess where they're heading
      const at = w.seen(p, pt.react, 0).x;
      if (Math.abs(at - pt.laneX) > 1.75 + P.laneCommit && pt.laneT >= P.laneHold) {
        pt.laneX = C.LANE_X[nearestLane(at, false)];
        pt.laneT = 0;
      }
      want = pt.laneX + clamp(s.x - pt.laneX, -P.laneShade, P.laneShade);
      steer = P.blockSteer;
      if (!riding || pt.hold > pt.press || pt.t > pt.press + P.pressMax * C.TICK_HZ || gap > 2) leave();
      break;
    }
    case 'squeeze': {
      // pull the player over: draw level on one side, then lean in and shove them toward the other
      const wide = P.halfW + P.riderHalfW;
      // right up against them it feels them through the bodywork and keeps level as they slow
      const touching = Math.abs(gap) < P.halfL + 1 && Math.abs(pt.x - p.x) < wide + 0.4;
      const f = touching ? w.seen(p, P.feel) : s;
      const fGap = f.z - pt.z;
      speed = f.speed + clamp(fGap * 2, -6, 8);
      if (fGap < -(P.halfL + 3)) {
        // they braked harder than it could tell and it shot past: cut in front if it has time left
        if (pt.hold < pt.press) toBlock();
        else leave();
        break;
      }
      if (Math.abs(fGap) >= P.halfL || Math.abs(pt.x - f.x) > wide + 1.5) {
        // still getting there: a lane over (leaning in from behind would just run into their back), on
        // their left to shove them right onto the shoulder unless they're out in the oncoming lane
        pt.side = s.x < -3.5 ? 1 : -1;
        want = beside(pt.side);
      } else {
        pt.hold++;
        pt.side = pt.x >= p.x ? 1 : -1;
        pt.push = -pt.side as Side;
        // never into a car: with one on the shoulder side coming up, it eases off and leaves them a gap
        // (unless the heat is up: then it's their own lookout)
        want =
          w.heat < LAW.HEAT.rough && carOnShoulder(w, pt.push, p)
            ? f.x + pt.side * (wide + 1)
            : f.x + pt.side * (wide - P.squeezeIn);
        steer = P.pushSteer;
      }
      if (!riding || pt.hold > pt.press || pt.t > pt.press + P.pressMax * C.TICK_HZ) leave();
      else if (gap > 25 && pt.speed > pt.top - 0.5) leave(); // they're getting away and it's flat out
      break;
    }
    case 'halt':
      // they've pulled over: it draws up a lane over, just ahead of them, warns them and waves them on
      pt.haltT++;
      want = beside(pt.side);
      speed = clamp(s.speed + (s.z + P.halfL + 3 - pt.z) * 1.2, 0, pt.top);
      if (!riding) leave();
      else if (pt.haltT > P.letHold * C.TICK_HZ) {
        if (pt.target < 0) {
          const fine = bill(w, P.fine, P.fineStar);
          seatOf(w, p).fines += fine;
          addHeat(w, -LAW.HEAT.comply);
          w.events.push({ type: 'patrolLetGo', fine, ...by(w, p) });
        }
        leave();
      } else if (s.speed > P.haltSpeed + 5) {
        // took off again before the warning: back at it
        pt.mode = pt.resume;
        pt.slowT = 0;
        if (pt.mode === 'block') toBlock();
      }
      break;
    case 'leave':
      // pull off the player's line first, then drop out of the race for good: well ahead, it speeds off;
      // otherwise it brakes and falls behind. It keeps out of the oncoming lane doing that: with its
      // weight it can't dart back out of a car's way there
      want = beside(pt.side);
      if (want < C.LANE_X[1] && s.x > -3.5) want = beside(-pt.side as Side);
      speed =
        gap < -3
          ? p.top + 10
          : gap < 0.5 && Math.abs(pt.x - p.x) < P.halfW + P.riderHalfW + 0.3
            ? p.speed + 3
            : riding
              ? Math.max(4, p.speed - 15)
              : 16; // player down: just drive off
      if (gap > P.goneAt || -gap > P.goneAhead) return patrolGone(w);
      // wedged in traffic right by the player for a while: it pulls off the road rather than hold them up
      if (
        pt.t > P.stuckSec * C.TICK_HZ &&
        Math.abs(gap) < 8 &&
        riding &&
        pt.speed > p.speed - 3 &&
        Math.abs(pt.x - p.x) < P.halfW + P.riderHalfW + 0.3
      ) {
        w.patrolStuck++;
        return patrolGone(w);
      }
      break;
  }
  speed = Math.max(0, pt.mode === 'leave' ? speed : Math.min(speed, pt.top));
  pt.speed = speed > pt.speed ? Math.min(speed, pt.speed + P.accel * C.DT) : Math.max(speed, pt.speed - P.brake * C.DT);
  patrolTraffic(w, want, steer);
  pt.z += pt.speed * C.DT;
  patrolContacts(w);
}

/**
 * Is there a car the rider it is after would be shoved into: on their `push` side (alongside or within
 * LAW.PATROL.carWarn seconds ahead, oncoming ones included)?
 */
export function carOnShoulder(w: World, push: Side, p: Rider = w.lead): boolean {
  for (const c of w.cars) {
    const off = (c.x - p.x) * push;
    if (off < 0.3 || off > 3.5 + C.CAR.halfW) continue;
    const dist = c.z - p.z;
    if (Math.abs(dist) < C.CAR.halfL + 1.5) return true;
    const closing = p.speed - c.speed;
    if (dist > 0 && closing > 0.1 && (dist - C.CAR.halfL - 1.5) / closing < LAW.PATROL.carWarn) return true;
  }
  return false;
}

/** This buggy is out of the race; roll when the next one comes. */
export function patrolGone(w: World): void {
  const P = LAW.PATROL;
  w.patrol.active = false;
  const prog = clamp(w.lead.z / w.length, 0, 1);
  const sec =
    w.patrolRng.float() < P.pairChance
      ? roll(w, P.pairGap)
      : (P.gapEarly + (P.gapLate - P.gapEarly) * prog) * w.patrolRate * roll(w, P.gapJitter);
  w.patrol.wait = Math.round((sec / (1 + LAW.HEAT.gap * w.heat)) * C.TICK_HZ);
}

export function roll(w: World, r: readonly [number, number]): number {
  return r[0] + (r[1] - r[0]) * w.patrolRng.float();
}

/**
 * A fresh buggy with its own dice: from behind or waiting ahead, blocking or squeezing, never the same plan
 * twice running. `mine`: a boss called it, and it is for the player.
 */
export function sendPatrol(w: World, mine = false): void {
  const pt = w.patrol;
  const P = LAW.PATROL;
  const target = mine ? -1 : pickMark(w);
  const p = target < 0 ? w.lead : w.riders[target];
  const plans = (['behind squeeze', 'ahead block', 'ahead squeeze'] as const).filter(
    (k) => pt.units === 0 || k !== `${pt.from} ${pt.move}`,
  );
  const [from, move] = w.patrolRng.pick(plans).split(' ') as [Patrol['from'], Patrol['move']];
  let side: Side = w.patrolRng.float() < 0.5 ? -1 : 1;
  // never turns up in the oncoming lane: it comes from behind in the player's direction of travel
  let x = Math.max(p.x, C.LANE_X[1]);
  let z = Math.min(p.z, w.lead.z) - roll(w, P.spawnBack);
  // no car near the spot it turns up on
  const clear = (cx: number, cz: number) =>
    w.cars.every((c) => Math.abs(c.x - cx) > C.CAR.halfW + P.halfW || Math.abs(c.z - cz) > C.CAR.halfL + P.halfL + 6);
  if (from === 'behind') {
    const cx = [x, C.LANE_X[1], C.LANE_X[2], C.LANE_X[3]].find((cx) => clear(cx, z));
    if (cx === undefined) {
      pt.wait = C.TICK_HZ;
      return;
    }
    x = cx;
  } else {
    // a same-direction side lane (lane 0 is oncoming)
    const z0 = Math.max(p.z, w.lead.z) + roll(w, P.spawnAhead);
    let spot: { x: number; z: number; side: Side } | null = null;
    for (let dz = 0; dz <= 60 && !spot; dz += 15) {
      for (const s of move === 'squeeze' ? ([-1, 1] as Side[]) : [side, -side as Side]) {
        const cx = s > 0 ? C.LANE_X[3] : C.LANE_X[1];
        if (clear(cx, z0 + dz)) {
          spot = { x: cx, z: z0 + dz, side: s };
          break;
        }
      }
    }
    if (!spot) {
      pt.wait = C.TICK_HZ;
      return;
    } // road's busy up there; try again in a second
    ({ x, z, side } = spot);
  }
  pt.units++;
  const pace = roll(w, P.lurkPace);
  Object.assign(pt, {
    active: true,
    target,
    runs: target >= 0 && w.patrolRng.float() < P.runs,
    mode: from === 'ahead' ? 'lurk' : 'chase',
    t: 0,
    side,
    push: -side as Side,
    hold: 0,
    x,
    z,
    speed: from === 'ahead' ? p.top * pace : p.speed,
    from,
    move,
    pace,
    press: Math.round(roll(w, P.pressSec) * (1 + LAW.HEAT.press * w.heat) * C.TICK_HZ),
    blockAhead: roll(w, P.blockAhead),
    pullOutAt: roll(w, P.pullOutAt),
    react: Math.max(3, Math.round(roll(w, P.react) - Math.floor(w.heat) * LAW.HEAT.react)),
    top: roll(w, P.top) + w.div.top,
    vx: 0,
    laneX: x,
    laneT: 0,
    slowT: 0,
    haltT: 0,
    resume: move,
  });
  pt.px = pt.x;
  pt.pz = pt.z;
  patrolContacts(w); // don't appear inside someone
}
