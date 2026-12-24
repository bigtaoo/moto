// The bounty hunt (G21): ninety seconds behind one boss with two of its crew. Nothing takes the boss off its
// bike -- a blow, a car, a wall, a cow or a slick only staggers it -- and the score is the health knocked off
// it. A bar that runs out is followed by the next one, and what the last blow had left over comes off that.
//
// The boss rides by the player: level with them for some seconds, then a sprint away, then level again; with
// the player on the ground it all but stops. So the ninety seconds are a fight and not a race, whatever the
// two of them ride.

import * as C from './config';
import { BOSS } from './fun';
import { blow } from './build';
import { hunting } from './hunting';
import { avoid, laneClearance } from './lanes';
import { maybeSwing, roll } from './pursuit';
import { clamp, type CrashCause, type Rider } from './types';
import type { World } from './world';

/** WorldOpts.hunt: a race with this is a hunt. */
export interface HuntOpts {
  /** The boss, by roster number (1-7). */
  who: number;
  /** Points of health in one bar. */
  hp: number;
}

export interface Hunt {
  /** Points in a bar, what is left of the one showing, and how many have run out. */
  readonly hp: number;
  left: number;
  bars: number;
  /** All the health knocked off so far. */
  score: number;
  /** The player's blows that landed on it; what it rode or was knocked into. */
  blows: number;
  bumps: number;
  /** Ticks left of the stretch it is on, and which: level with the player, or sprinting away. */
  t: number;
  run: boolean;
  /** Ticks until it picks another line; whether it is leaning on the player meanwhile. */
  lineT: number;
  lean: boolean;
  /** Ticks for which nothing it rides into counts: it is still sliding off the last thing. */
  safeT: number;
}

export const HUNT = {
  secs: 90,
  /** Points a plain blow is worth when the player is level with the boss. */
  point: 100,
  /** What being knocked into something is worth, in plain blows. */
  bump: 3,
  safe: 40,
  stag: 12,
  /** Of its crew, how many come along: the next ones on the roster. */
  crew: 2,
  /** The crew's top speed is at least this much of the player's, the boss's this much. */
  crewTop: 0.97,
  top: 1.25,
  accel: 4,
  /** How keen the boss is to swing, against a rival in a race, and how aggressive its crew are. */
  keen: 0.08,
  crewKeen: 0.2,
  /** How far in front of the player it starts, how far it sits when level, and how far it sprints. */
  start: 12,
  level: 0,
  away: 10,
  /** Seconds level (counted only while the player is within `close`), and seconds of a sprint. */
  near: [13, 18],
  sprint: [1.5, 2.2],
  close: 6,
  /** Seconds between lines, and how often the new one is the player's own. */
  line: [1.8, 3.4],
  leans: 0.9,
  /**
   * How it holds its distance: m/s over the player's pace for every metre it is short of its place, or over it by
   * more than `loose` (then gently: the player is on their way), and at most so much slower and faster than them.
   */
  pull: 3,
  drift: 2,
  loose: 1,
  held: [-12, 9],
  /** Over its place by `slack` and over its pace by `ease`, it brakes. */
  slack: 0.4,
  ease: 0.2,
  /** m/s it never drops under, near the player and once they are `far` behind. */
  crawl: 9,
  wait: 2,
  far: 6,
} as const;

/** At the end of World's constructor, instead of a cup finale's crownBoss. */
export function huntSetup(w: World, o: HuntOpts): Hunt {
  const n = C.ROSTER.length;
  const who = clamp(Math.floor(o.who), 1, n);
  const p = w.player;
  const b = w.riders[who];
  for (const r of w.riders) {
    if (r.isPlayer || r.thug || r.ally || r === b) continue;
    r.top = Math.max(r.top, p.top * HUNT.crewTop);
    r.aggr *= HUNT.crewKeen;
    if ((r.id - who + n) % n <= HUNT.crew) continue;
    r.state = 'away';
    r.z = r.pz = -1000;
  }
  b.boss = true;
  b.aggr = Math.min(1, b.aggr + BOSS.aggr);
  b.aware = 1;
  b.hp = b.maxHp = 10;
  b.top = p.top * HUNT.top;
  b.accel = Math.max(b.accel, p.accel * HUNT.accel);
  b.z = b.pz = b.bikeZ = b.bikePZ = p.z + HUNT.start;
  w.boss = b.id;
  const hp = Math.max(1, Math.floor(o.hp));
  return {
    hp,
    left: hp,
    bars: 0,
    score: 0,
    blows: 0,
    bumps: 0,
    t: Math.round(HUNT.near[1] * C.TICK_HZ),
    run: false,
    lineT: 0,
    lean: false,
    safeT: 0,
  };
}

/** The player takes `dmg` plain blows' worth off the boss: points, before the bar is touched. */
function take(w: World, h: Hunt, b: Rider, dmg: number): number {
  const p = w.player;
  const arm = p.weapon ? w.build?.arms?.[p.weapon] : undefined;
  const n = Math.max(1, Math.floor(dmg * HUNT.point * blow(p, b, arm?.dealt ?? p.dealt)));
  h.score += n;
  h.left -= n;
  while (h.left <= 0) {
    h.left += h.hp;
    h.bars++;
    w.events.push({ type: 'huntBar', rider: b.id, bars: h.bars });
  }
  b.hp = Math.max(1, Math.ceil((b.maxHp * h.left) / h.hp));
  return n;
}

/** A blow of `dmg` on the boss. Its hit points are only what is over its head: the bar is what counts. */
export function huntBlow(w: World, r: Rider, b: Rider, dmg: number): number {
  const h = w.hunt;
  if (!h || !r.isPlayer) return 0;
  h.blows++;
  return take(w, h, b, dmg);
}

/** Whatever would have thrown the boss off: it staggers. Knocked into it by the player, that is worth points. */
export function shrug(w: World, b: Rider, cause: CrashCause, vx: number): void {
  const h = w.hunt;
  if (!h || h.safeT > 0) return;
  h.safeT = HUNT.safe;
  b.stagT = Math.max(b.stagT, HUNT.stag);
  b.speed *= 0.8;
  b.vx += vx * 0.4;
  b.latV = 0;
  const mine = b.hitBy === 0 && (cause === 'ko' || b.shoveT > 0);
  b.shoveT = 0;
  if (mine) h.bumps++;
  const pts = mine ? take(w, h, b, HUNT.bump) : 0;
  w.events.push({ type: 'shrug', rider: b.id, cause, pts });
}

/** The boss's turn to think, in rivalThink's place. */
export function huntThink(w: World, b: Rider, h: Hunt): void {
  const p = w.player;
  const s = w.seen(p, b.react);
  const gap = b.z - p.z;
  const riding = p.state === 'ride';
  if (h.safeT > 0) h.safeT--;
  // a stretch level with the player only runs while they are there to make something of it
  if (h.run || (riding && Math.abs(gap) < HUNT.close)) h.t--;
  if (h.t <= 0) {
    h.run = !h.run;
    h.t = Math.round(roll(w, h.run ? HUNT.sprint : HUNT.near) * C.TICK_HZ);
    h.lineT = 0;
  }
  const lead = h.run && riding ? HUNT.away : HUNT.level;
  const floor = gap > HUNT.far ? HUNT.wait : HUNT.crawl;
  const off = (lead - gap) * (gap > lead + HUNT.loose ? HUNT.drift : HUNT.pull);
  b.pace = clamp(p.speed + clamp(off, HUNT.held[0], HUNT.held[1]), floor, b.top);
  b.braking = gap > lead + HUNT.slack && b.speed > b.pace + HUNT.ease;
  if (--h.lineT <= 0) {
    h.lineT = Math.round(roll(w, HUNT.line) * C.TICK_HZ);
    h.lean = !h.run && w.aiRng.float() < HUNT.leans;
    const l = 1 + w.aiRng.int(3);
    if (laneClearance(w, b, C.LANE_X[l]) > 2) b.lane = l;
    b.foeSide = b.x >= s.x ? 1 : -1;
    if (Math.abs(s.x + b.foeSide * 1.7) > C.EDGE) b.foeSide = -b.foeSide as 1 | -1;
  }
  const close = h.lean && riding && Math.abs(gap) < HUNT.away;
  const want = close ? clamp(s.x + b.foeSide * 1.7, -C.EDGE, C.EDGE) : C.LANE_X[b.lane];
  b.wantX = w.road.clampWant(avoid(w, b, want), b.z, b.speed * 0.5);
  b.foe = p.id;
  if (w.time >= C.AI.calmStart) maybeSwing(w, b, HUNT.keen);
}

/** The whistle: ninety seconds after GO, wherever anyone is. */
export function huntEnd(w: World): void {
  if (w.time >= HUNT.secs) w.overT = w.tick;
}

hunting.rules = { huntSetup, huntBlow, huntThink, huntEnd, shrug };
