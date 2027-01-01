// The race simulation: fixed 30 Hz steps, no DOM, no Three.js, so the headless bot can run it.
// The road is straight here, x across and z along; its bends (World.bend, src/sim/bend.ts) carry the riders
// and cars toward their outside (src/sim/corner.ts), and the view draws the same bends and hills.

import { Prng } from './rng';
import * as C from './config';
import * as RC from './roadConfig';
import * as L from './ladder';
import * as LAW from './law';
import { rivalThink } from './rival';
import { laneClearance } from './lanes';
import { Road } from './road';
import { Bend, courseShape } from './bend';
import {
  clamp,
  type Rider,
  type Car,
  type Pickup,
  type Patrol,
  type SimEvent,
  type Input,
  type WorldOpts,
  type Seen,
  type Hazard,
  type Slick,
} from './types';
import { targetFor, tryAttack, resolveAttack, updatePickups } from './combat';
import { chaseSetup, chaseEnd } from './chase';
import { contacts } from './contacts';
import { crownBoss, type Twin } from './stunts';
import { classParts } from './classSlot';
import type { Hunt } from './hunt';
import { hunting } from './hunting';
import { updateBoss } from './bossMove';
import { placeHazards, updateHazards } from './hazards';
import { CLASS_RULES } from './roads';
import { MUTATOR, type Mutator } from './fun';
import { updateTraffic } from './traffic';
import type { WrongWay } from './wrongWay';
import { updatePatrol } from './patrol';
import { leaderThreats } from './threats';
import { openerScuffle, type Scuffle } from './opener';
import { newFlair, updateFlair } from './flair';
import { resetMemory } from './rider';
import { arm, lineUp, openRoad } from './field';
import type { Build } from './build';
import { gridSteer, controlSeat } from './control';
import { moveRider } from './move';
import { fitKnacks, updateKnacks } from './rideKnacks';
import { gone, humansDone, leadHuman, nearestHuman, seatsIn, type MoreSeat, type Seat } from './seats';

export class World {
  tick = 0;
  readonly length: number;
  readonly riders: Rider[] = [];
  readonly cars: Car[] = [];
  readonly pickups: Pickup[] = [];
  readonly patrol: Patrol = {
    active: false,
    target: -1,
    runs: false,
    mode: 'leave',
    t: 0,
    side: 1,
    units: 0,
    wait: 0,
    push: 1,
    hold: 0,
    x: 0,
    z: 0,
    px: 0,
    pz: 0,
    speed: 0,
    from: 'behind',
    move: 'block',
    press: 0,
    blockAhead: 0,
    pullOutAt: 0,
    pace: 0,
    react: 10,
    top: 32,
    vx: 0,
    laneX: 0,
    laneT: 0,
    slowT: 0,
    haltT: 0,
    resume: 'block',
  };
  /** Patrol dice: their own stream, so they don't shift traffic or AI. Busy-ness and first arrival are per race. */
  readonly patrolRng: Prng;
  /** Leaving buggies that had to vanish because traffic wedged them in by the player (should be rare). */
  patrolStuck = 0;
  /** Buggies on duty this race (more when the heat is up). */
  readonly patrolCount: number;
  readonly patrolRate: number;
  readonly patrolFrom: number;
  readonly events: SimEvent[] = [];
  readonly grudges: Set<number>;
  readonly input: Input = { targetX: null, steer: 0, brake: false, attack: false, charge: false, taunt: false };
  /** Steering keys last tick: a change means a fresh press, which starts from where the bike is (3.3.73). */
  steerWas = 0;
  /** The nemesis' rider id, or -1. */
  readonly nemesis: number;
  /** Times the player knocked the nemesis off this race. */
  revenge = 0;
  countdown = Math.round(C.COUNTDOWN_S * C.TICK_HZ);
  /**
   * 3.3.82: the countdown stands still while this is set. The start coach (src/coach.ts) holds it on the
   * last beat of a new player's first race until they steer once, because 35% of the people dropped into
   * race 1 never touched a control at all. §3.3.145: nothing sets it any more (the card no longer holds the
   * start); the field stays, unused, so every race hashes as before.
   */
  holdCount = false;
  /** Where the player's slot on the grid is: gridSteer() (src/sim/control.ts) keeps the pre-GO slide within reach of it. */
  readonly gridX: number;
  over = false;
  overT = -1;
  finished = 0;
  kos = 0;
  /**
   * Riders put down with each weapon in the player's hands (G18b): its blows, and its oil or its wet patch ridden
   * into. A tally for afterwards (the trophy room's mastery): nothing in the race reads it and hashState skips it.
   */
  readonly kosBy: Partial<Record<C.WeaponKind, number>> = {};
  /** Riders the player knocked into traffic or the barrier. */
  shoves = 0;
  grudgeKos = 0;
  /** Near misses with traffic and KO chains (src/sim/flair.ts). */
  readonly flair = newFlair();
  /**
   * The first race's opening scuffle between two rivals (src/sim/opener.ts); set only in that race, so every
   * other race hashes as before.
   */
  declare scuffle?: Scuffle;
  crashes = 0;
  /** Fines paid for pulling over, and the heat (see LAW.HEAT). */
  fines = 0;
  heat = 0;
  /** The most heat this race can reach: lower when security was bribed (WorldOpts.heatCap). */
  readonly heatCap: number;
  /** WorldOpts.wanted: no buggy goes for a rival. Only there when it is asked for: every other race's state is as it was. */
  declare readonly wanted?: true;
  /** Dice for blows (weapons knocked loose): their own stream. */
  readonly combatRng: Prng;
  nextId = 1;
  threatCd = Math.round(C.LEADER.firstDelay * C.TICK_HZ);
  nextThreat: 'hunt' | 'ambush' = 'hunt';
  readonly traffic: Prng;
  readonly aiRng: Prng;
  readonly seed: number;
  readonly divIndex: number;
  readonly div: L.Stage;
  readonly vehicle: number;
  /** The ride's knack (src/sim/ladder.ts PERK). */
  readonly perk: L.Perk;
  /** Construction zones, trails and ramps this race. */
  readonly road: Road;
  /**
   * The course's bends and hills (3.3.114): fixed by the zone and the seed, read-only, so hashState skips it.
   * Gentle in the rookie cup (the same races as C.AI.firstCupBand).
   */
  readonly bend: Bend;
  readonly trafficBase: number;
  readonly trafficExtra: number;
  /** Races the player had behind them (C.ROOKIE eases the first few); -1 outside a career. */
  readonly rookie: number;
  /** A security shift (src/sim/chase.ts): the player hunts the field down; runners knocked off are caught. */
  readonly chase: boolean;
  caught = 0;
  /** Roadside hazards and oil slicks (src/sim/hazards.ts), from their own dice. */
  readonly hazards: Hazard[] = [];
  readonly slicks: Slick[] = [];
  readonly funRng: Prng;
  /** Ticks left to taunt after a takedown; the boss' rider id (-1: none); this race's mutator. */
  tauntT = 0;
  boss = -1;
  /** The boss' signature move (src/sim/bossMove.ts): ticks of wind-up left, ticks before it may start another. */
  bossT = 0;
  bossCd = 0;
  readonly mutator: Mutator | null;
  /**
   * The human seats past seat 0 in a multiplayer race (src/sim/seats.ts); seat 0 is the World's own input,
   * score and flair above. Never set in single player: an own field here would move the golden hash.
   */
  declare readonly more?: readonly MoreSeat[];
  /** The player's progression (WorldOpts.build). Never set without one, for the same reason. */
  declare readonly build?: Build;
  /** The licence class's rules (G18a, roads.ts). Set only when they hold, for the same reason. */
  declare readonly rain?: true;
  declare readonly night?: true;
  /** Cars coming the wrong way (G18b, wrongWay.ts), and a cup finale's second boss (stunts.ts). */
  declare readonly wrong?: WrongWay;
  declare readonly twin?: Twin;
  /** A bounty hunt (G21, hunt.ts): ninety seconds behind a boss that never comes off. Set only in one. */
  declare readonly hunt?: Hunt;
  /** Which of the crew the hired teammate is (WorldOpts.mate): how he rides (wingman.ts). */
  declare readonly mate?: number;
  /** What each side's last blow left over (build.ts `land`): the player's, the field's. */
  declare due?: [number, number];

  constructor(opts: WorldOpts) {
    const multi = seatsIn(opts) > 1;
    const lab = !multi && !opts.even; // the three progression options are single player's (G02)
    this.seed = opts.seed;
    this.chase = opts.chase === true && !multi;
    this.mutator = opts.mutator ?? null;
    const mut = this.mutator;
    const bats = mut === 'bats';
    this.divIndex = clamp(Math.floor(opts.div ?? 0), 0, L.DIVISIONS.length - 1);
    this.div = L.stage(
      this.divIndex,
      Math.floor(opts.tier ?? 0),
      opts.endless ?? 0,
      lab ? opts.cls : 0,
      multi ? undefined : opts.road,
    );
    const rules = lab && opts.cls && opts.road === undefined ? CLASS_RULES[opts.cls] : {};
    if (rules.rain) (this as { rain?: true }).rain = true;
    if (rules.night) (this as { night?: true }).night = true;
    if (rules.wrong) (this as { wrong?: WrongWay }).wrong = classParts().openWrongWay(this);
    if (opts.wingman && opts.mate && !multi) (this as { mate?: number }).mate = opts.mate;
    if (lab && opts.build) (this as { build?: Build }).build = opts.build;
    this.rookie = multi ? -1 : Math.floor(opts.rookie ?? -1);
    const rk = this.chase ? -1 : this.rookie;
    this.length = opts.length ?? Math.round(C.RACE_LEN * this.div.len * C.rookieEase(rk, 'len'));
    this.vehicle = clamp(Math.floor(opts.vehicle ?? 0), 0, L.VEHICLES.length - 1);
    this.perk = L.VEHICLES[this.vehicle].perk;
    this.road = new Road(this.length, this.div, new Prng(opts.seed * 23 + 7));
    const cup = rk >= 0 && rk < C.AI.firstCupBand.races;
    this.bend = new Bend(courseShape(this.div.env, cup), opts.seed, this.length);
    const busier = this.div.traffic * C.rookieEase(rk, 'traffic') * (mut === 'traffic' ? MUTATOR.traffic : 1);
    this.trafficBase = Math.round(C.TRAFFIC.base * busier);
    this.trafficExtra = Math.round(C.TRAFFIC.extra * busier);
    this.traffic = new Prng(opts.seed * 7 + 1);
    this.aiRng = new Prng(opts.seed * 13 + 5);
    this.patrolRng = new Prng(opts.seed * 17 + 11);
    this.combatRng = new Prng(opts.seed * 19 + 3);
    this.funRng = new Prng(opts.seed * 29 + 13);
    const [lo, hi] = LAW.PATROL.count;
    const count = lo + this.patrolRng.int(hi - lo + 1);
    this.patrolRate =
      LAW.PATROL.busyGap[0] + ((LAW.PATROL.busyGap[1] - LAW.PATROL.busyGap[0]) * (count - lo)) / (hi - lo);
    const busy = (count - lo) / (hi - lo);
    this.patrolCount = count + this.div.patrol + (mut === 'police' ? MUTATOR.patrol : 0);
    const [s0, s1] = LAW.PATROL.startAt;
    this.patrolFrom = this.length * clamp(s1 - (s1 - s0) * busy + (this.patrolRng.float() - 0.5) * 0.1, s0, s1);
    // a multiplayer race carries nobody's grudges and nobody's nemesis in (§1.3 of the multiplayer plan)
    this.grudges = new Set(multi ? [] : (opts.grudges ?? []));
    this.nemesis =
      !multi && opts.nemesis !== undefined && opts.nemesis >= 1 && opts.nemesis <= C.ROSTER.length ? opts.nemesis : -1;
    this.heatCap = opts.heatCap ?? LAW.HEAT.max;
    if (opts.wanted) this.wanted = true;
    const more = lineUp(this, opts, rk, bats);
    this.gridX = this.player.x;
    if (lab) arm(this, opts);
    if (more) (this as { more?: readonly MoreSeat[] }).more = more;
    fitKnacks(this);
    if (this.chase) chaseSetup(this);
    if (opts.hunt && lab && !this.chase) {
      if (!hunting.rules) throw new Error('no hunt'); // its rules are a chunk's: not a race paid as a hunt (§3.3.209)
      (this as { hunt?: Hunt }).hunt = hunting.rules.huntSetup(this, opts.hunt);
    } else if (opts.boss && !this.chase) crownBoss(this);
    const twin = opts.boss && opts.twin && !multi && !this.hunt ? classParts().crownTwin(this) : undefined;
    if (twin) (this as { twin?: Twin }).twin = twin;
    openRoad(this, rk, bats, (lab && opts.arms) || 0);
    placeHazards(this);
    if (this.rain) classParts().placePuddles(this);
  }

  /** The player put someone down with `k`. */
  countArm(k: C.WeaponKind): void {
    this.kosBy[k] = (this.kosBy[k] ?? 0) + 1;
  }

  /** Seat 0's rider: the player, in single player. */
  get player(): Rider {
    return this.riders[0];
  }

  /** Human seats in this race: 1 in single player. */
  get seatCount(): number {
    return 1 + (this.more?.length ?? 0);
  }

  /** Human seat `k`: its input, its score, its flair. Seat 0 is the World itself. */
  seat(k: number): Seat {
    if (k === 0) return this;
    const s = this.more?.[k - 1];
    if (!s) throw new Error(`no seat ${k}`);
    return s;
  }

  /** The leading human (src/sim/seats.ts): the one the threats and the security buggy are for. */
  get lead(): Rider {
    return leadHuman(this);
  }

  /** The human nearest `r` along the road (src/sim/seats.ts): the one an AI rider's pace bands around. */
  nearHuman(r: Rider): Rider {
    return nearestHuman(this, r);
  }

  /** A rival out to get the player: one holding a grudge, or the nemesis. */
  hates(id: number): boolean {
    return id === this.nemesis || this.grudges.has(id);
  }

  /** Forget where a rider was: it has always been where it is now (a thug pulling onto the road). */
  resetMemory(r: Rider): void {
    resetMemory(r);
  }

  /** Note where everyone ended this tick, for the others' late view of them. */
  private remember(): void {
    const i = this.tick % C.AI.memory;
    for (const r of this.riders) {
      r.hx[i] = r.x;
      r.hz[i] = r.z;
      r.hv[i] = r.speed;
    }
  }

  /**
   * Rider `o` as someone who reacts `lag` ticks late sees them: where they were then, carried forward
   * by their speed and part of their sideways speed (C.AI.predict). A sudden swerve or a hard brake only
   * shows up a reaction time later, and a feint draws them the wrong way.
   */
  seen(o: Rider, lag: number, predict: number = C.AI.predict): Seen {
    const M = C.AI.memory;
    const l = clamp(lag, 1, M - 4);
    const at = (k: number) => (((this.tick - k) % M) + M) % M;
    const i = at(l);
    const x = o.hx[i];
    const z = o.hz[i];
    const speed = o.hv[i];
    const vx = (x - o.hx[at(l + 3)]) * (C.TICK_HZ / 3);
    const t = l * C.DT;
    return { x: clamp(x + vx * t * predict, -RC.CUT.outer, RC.CUT.outer), z: z + speed * t, speed, vx };
  }

  /** Progress in seconds since the start signal. */
  get time(): number {
    return Math.max(0, this.tick - Math.round(C.COUNTDOWN_S * C.TICK_HZ)) / C.TICK_HZ;
  }

  /** Riders in the race (the thugs and the player's teammate aren't). */
  get racers(): number {
    let n = 0;
    for (const r of this.riders) if (!r.thug && !r.ally && !(this.hunt && r.state === 'away')) n++;
    return n;
  }

  /** Current standing of the player (seat 0), 1-based. */
  get standing(): number {
    return this.placeOf(this.player);
  }

  /** Where rider `r` stands in the race right now, 1-based (a racer: not a thug, not the teammate). */
  placeOf(r: Rider): number {
    if (r.finished || this.over) return r.place; // at the time cap the ones still riding are placed, not finished
    let ahead = this.finished;
    for (const o of this.riders) if (o !== r && !o.thug && !o.ally && !o.finished && !gone(o) && o.z > r.z) ahead++;
    return ahead + 1;
  }

  step(): void {
    this.tick++;
    for (const r of this.riders) {
      r.px = r.x;
      r.pz = r.z;
      r.bikePX = r.bikeX;
      r.bikePZ = r.bikeZ;
    }
    for (const c of this.cars) c.pz = c.z;
    this.patrol.px = this.patrol.x;
    this.patrol.pz = this.patrol.z;
    if (this.countdown > 0) {
      if (!this.holdCount && --this.countdown === 0) this.events.push({ type: 'go' });
      for (let k = 0; k < this.seatCount; k++) gridSteer(this, k);
      this.remember();
      return;
    }
    for (let k = 0; k < this.seatCount; k++) controlSeat(this, k);
    for (const r of this.riders) if (!r.isPlayer) rivalThink(this, r);
    openerScuffle(this);
    for (const r of this.riders) moveRider(this, r);
    contacts(this);
    updateKnacks(this);
    updateTraffic(this);
    updateFlair(this);
    for (const r of this.riders) resolveAttack(this, r);
    updatePickups(this);
    updateHazards(this);
    updateBoss(this);
    // on a security shift the player is the security: no buggies, hunters or thugs. Nor in a hunt: that is the boss's
    if (!this.chase && !this.hunt) {
      updatePatrol(this);
      leaderThreats(this);
    }
    this.checkFinish();
    this.remember();
  }

  /** The rider `r` could hit right now on either side, nearest first. */
  targetFor(r: Rider, tol = 0): Rider | null {
    return targetFor(this, r, tol);
  }

  tryAttack(r: Rider): boolean {
    return tryAttack(this, r);
  }

  /** Free distance ahead of `r` along lateral position x. */
  clearance(r: Rider, x: number): number {
    return laneClearance(this, r, x);
  }

  // --- finish ---

  private checkFinish(): void {
    for (const r of this.riders) {
      if (r.finished || r.thug || r.ally || r.z < this.length) continue;
      r.finished = true;
      r.place = ++this.finished;
      this.events.push({ type: 'finish', rider: r.id, place: r.place });
      // the last human home (single player: the player) ends the race a moment later
      if (r.isPlayer && humansDone(this)) this.overT = this.tick + Math.round(1.6 * C.TICK_HZ);
    }
    // ...and so does the last one leaving a multiplayer race (src/sim/control.ts)
    if (this.more && this.overT < 0 && humansDone(this)) this.overT = this.tick + Math.round(1.6 * C.TICK_HZ);
    if (this.chase) chaseEnd(this);
    if (this.hunt) hunting.rules?.huntEnd(this);
    // Every rival is home and a human is still out there: give them a short run at the flag
    // instead of a lap of an empty road until the time cap.
    if (this.overT < 0 && this.finished > 0 && this.riders.every((r) => r.thug || r.ally || r.isPlayer || r.finished)) {
      this.overT = this.tick + Math.round(C.SWEEP_S * C.TICK_HZ);
      this.events.push({ type: 'sweep', secs: C.SWEEP_S });
    }
    const timeUp = this.time >= C.TIME_CAP_S;
    if (!this.over && ((this.overT > 0 && this.tick >= this.overT) || timeUp)) {
      // Riders still on the road get places by distance.
      const rest = this.riders
        .filter((r) => !r.finished && !r.thug && !r.ally)
        .sort((a, b) => b.z - a.z || a.id - b.id);
      for (const r of rest) r.place = ++this.finished;
      this.over = true;
      this.events.push({ type: 'over' });
    }
  }
}
