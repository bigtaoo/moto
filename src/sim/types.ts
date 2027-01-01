// The sim's data shapes and events, shared by World and the modules that work on it.

import type * as C from './config';
import type { Build, RivalBuild } from './build';
import type { Mutator } from './fun';
import type { HuntOpts } from './hunt';
import type { OwnKnack } from './rideKnacks';

export type Side = -1 | 1;
export type CrashCause =
  | 'ko'
  | 'car'
  | 'wall'
  | 'cones'
  | 'oil'
  | 'cow'
  | 'lift'
  | 'puddle'
  | 'bag'
  | 'tug'
  | 'sled'
  | 'wrong';
/** What a shove can put a rider into. */
export type ShoveInto = Exclude<CrashCause, 'ko'>;
/** A rival's habit (src/sim/traits.ts); 'none' for the player and the thugs. */
export type Trait = 'none' | 'cutter' | 'weaver' | 'grudge' | 'drafter' | 'flincher' | 'launcher' | 'scavenger';

export interface Rider {
  id: number;
  name: string;
  isPlayer: boolean;
  x: number;
  z: number;
  px: number;
  pz: number;
  vx: number;
  speed: number;
  top: number;
  accel: number;
  steer: number;
  hp: number;
  maxHp: number;
  /** Extra damage every blow of theirs does, on top of the weapon's: the season's `dmg` (3.3.56). */
  hit: number;
  /** What their blows, and the blows they take, are multiplied by (src/sim/build.ts); absent in a race without. */
  dealt?: number;
  taken?: number;
  /** What a new ride's knack keeps count of (G17, rideKnacks.ts); absent on every other rider. */
  own?: OwnKnack;
  wantX: number;
  braking: boolean;
  /** 'away': a thug not on the road right now. */
  state: 'ride' | 'down' | 'away';
  /** Ticks left riding with no rubber-band catch-up, set when they come off (C.AI.band). */
  bandT: number;
  /** Down: ticks left lying on the road; then runT counts ticks since getting up (DOWN.stand on their feet, then running back to the scooter). */
  downT: number;
  runT: number;
  /** Down: where the scooter is (it slides on without the rider), last tick's spot, and its speed. */
  bikeX: number;
  bikeZ: number;
  bikePX: number;
  bikePZ: number;
  bikeV: number;
  bikeVx: number;
  invT: number;
  atkT: number;
  atkSide: Side;
  atkCd: number;
  /** Ticks the player has held the slap (C.CHARGE), and the power of the swing under way (0: a plain one). */
  charge: number;
  power: number;
  hitT: number;
  weapon: C.WeaponKind | null;
  /** The weapon in hand was brought from the shop: it is strapped on and rides out a fall. */
  strap: boolean;
  finished: boolean;
  place: number;
  aggr: number;
  aware: number;
  body: number;
  ride: number;
  /** Times this rival knocked the player off, and the player them. */
  koPlayer: number;
  koByPlayer: number;
  /** Ticks left of shoulder-to-shoulder pressing, and which side the other rider is on. */
  rubT: number;
  rubSide: Side;
  /** Not in the race: one of the shoulder thugs. */
  thug: boolean;
  /** Not in the race either: the teammate the player hired at the pit (src/sim/wingman.ts). */
  ally: boolean;
  /** Ticks left of hunting the leader (rivals). */
  huntT: number;
  /** Thug plan and ticks spent in it; its part when two come together. */
  gang: 'lurk' | 'attack' | 'back' | 'leave';
  gangT: number;
  role: 'strike' | 'block' | 'pincer';
  /** Target speed the AI sets while riding with someone (thugs always, rivals while harassing). */
  pace: number;
  // --- how an AI rider sees and moves (unused for the player) ---
  /** Ticks late it sees the others: everyone reacts to where you were, not where you are. */
  react: number;
  /** Sideways speed and how fast it can change: an AI rider has to start and stop a lane change. */
  latV: number;
  latAcc: number;
  /** What it is up to, for how many more ticks before it thinks again, and the lane (C.LANE_X index) it rides in. */
  intent: 'race' | 'harass' | 'back';
  intentT: number;
  lane: number;
  /** Line picked to get round traffic, held this many more ticks so it doesn't flip-flop. */
  escX: number;
  escT: number;
  /** Harassing: whom, from which side, how far out, and a slow drift so it never sits dead still. */
  foe: number;
  foeSide: Side;
  foeOff: number;
  wob: number;
  wobTo: number;
  /** Who landed the last blow on this rider (-1: nobody yet). */
  hitBy: number;
  /** Ticks left of being carried by a blow (no steering), and of a crash still counting for whoever struck. */
  stagT: number;
  shoveT: number;
  /** Ticks running of sliding sideways in a puddle (rain only, puddles.ts). */
  wet?: number;
  /** Ticks left wide open after swinging at the player and missing. */
  openT: number;
  /** The swing under way: whom it is aimed at (-1: nobody) and where they were and how they were moving then. */
  aim: number;
  aimX: number;
  aimZ: number;
  aimVx: number;
  aimV: number;
  /** Where it was over the last C.AI.memory ticks (ring buffer, indexed by tick), for the others' late view of it. */
  hx: number[];
  hz: number[];
  hv: number[];
  /** Where it can ride this tick (the barrier, the cones, a trail's sides): set by World.move. */
  lo: number;
  hi: number;
  /** Ticks left in the air off a ramp, out of how many. */
  airT: number;
  airMax: number;
  /** The trail (World.road.cuts index) it has made up its mind about, and whether it takes it. */
  cutId: number;
  cutTake: boolean;
  /** The cup's last-race boss (src/sim/fun.ts BOSS). */
  boss: boolean;
  /**
   * §3.3.110: ticks left riding blind (sprayed by an extinguisher, C.GEAR), sprays left in its extinguisher,
   * and the second weapon the shopping cart carries (src/sim/ladder.ts PERK).
   */
  blindT: number;
  ammo: number;
  spare: C.WeaponKind | null;
  /** Down and tumbling: how far the player has leaned the body sideways (the view moves the ragdoll with it), and riders bowled over this fall. */
  slide: number;
  bowled: number;
  /**
   * Its habit (src/sim/traits.ts, §3.3.108): ticks left of the habit's move under way, ticks until its next
   * big moment may come, and a counter the habit keeps (ticks tucked in, the side it slings out to, ...).
   */
  trait: Trait;
  traitT: number;
  traitCd: number;
  traitN: number;
}

/**
 * A division's roadside hazard (src/sim/hazards.ts). cow and weed move: x is where they are now (px last
 * tick), `side` the way they're heading. leaves and ice are patches `w` metres wide from z on. A hydrant
 * stands by the barrier on `side`. G18a (roads.ts): a lift crosses as a cow does and a cart as a weed; a puddle
 * is a patch `len` long (puddles.ts).
 */
export interface Hazard {
  id: number;
  kind: 'cow' | 'weed' | 'leaves' | 'ice' | 'hydrant' | 'lift' | 'cart' | 'puddle' | 'tug' | 'cup' | 'sled';
  x: number;
  px: number;
  z: number;
  /** Where a cow wanders about, and a patch's width (in a baggage train: which of it this is, 0 the tug). */
  cx: number;
  w: number;
  side: Side;
  /** Ticks out of step with the others, and (weed) ticks until a burst one rolls again. */
  phase: number;
  t: number;
  /** A puddle's length. */
  len?: number;
}

/** An oil slick on the road, or a boss' cone (§3.3.110): who put it there and ticks left. */
export interface Slick {
  id: number;
  x: number;
  z: number;
  by: number;
  t: number;
  cone?: boolean;
  /** A suitcase off the luggage trolley (G17): it trips whoever rides into it, but not its owner. */
  bag?: boolean;
  /** Where a mop has been (G17): it catches everyone but whoever mopped. */
  wet?: boolean;
  /** Wider by this many thousandths (the oil can's and the mop's stars). */
  big?: number;
}

/** A cup boss' signature move (src/sim/fun.ts BOSS_MOVE). */
export type BossMove = 'cones' | 'oil' | 'buggy' | 'ice' | 'foam';

/** What an AI makes of another rider: where they were a reaction time ago, carried forward. */
export interface Seen {
  x: number;
  z: number;
  speed: number;
  vx: number;
}

export interface Car {
  id: number;
  x: number;
  z: number;
  pz: number;
  speed: number;
  /** The speed it drives at when nothing holds it up. */
  cruise: number;
  lane: number;
  color: number;
  /** The player already passed it close (a near miss counts once a car). */
  brushed: boolean;
  /** Coming the wrong way up the riders' own lanes (wrongWay.ts); absent on every other car. */
  wrong?: true;
  /** The side its indicator is on for (-1, 1 along x; none: off), and the ticks it has been on; -1: moving over. */
  turn?: number;
  turnT?: number;
  /** Its brake lights are on. */
  brake?: boolean;
}

export interface Pickup {
  id: number;
  x: number;
  z: number;
  kind: C.WeaponKind;
}

/**
 * The security buggy on the road right now, if any. Each one makes a single go at one rider and then
 * leaves the race; the next one is a different buggy, from behind or waiting ahead. "The player" below is
 * whoever it is after (§3.3.283).
 */
export interface Patrol {
  active: boolean;
  /** The rival it is after, by id; -1: the leading human. */
  target: number;
  /** After a rival: this one makes a run for it instead of pulling over. */
  runs: boolean;
  /**
   * chase: ride up from behind. lurk: cruise slowly in a side lane ahead, waiting. block: sit in front of
   * the player, slowing and shadowing their line. squeeze: draw level and shove them toward the shoulder.
   * halt: the player did pull over; it draws up beside them, warns them and lets them go.
   * leave: pull off the player's line and drop out.
   */
  mode: 'chase' | 'lurk' | 'block' | 'squeeze' | 'halt' | 'leave';
  t: number;
  /** Which side of the player it works from. */
  side: Side;
  /** Buggies sent so far this race. */
  units: number;
  /** This buggy's plan, rolled when it is sent: where it comes from and which move it makes. */
  from: 'behind' | 'ahead';
  move: 'block' | 'squeeze';
  /** Its rolled numbers: ticks it presses for, metres ahead it blocks at, where it pulls out, lurking pace. */
  press: number;
  blockAhead: number;
  pullOutAt: number;
  pace: number;
  /** Ticks until the next buggy, once this one has gone. */
  wait: number;
  /** Squeezing: which way it shoves the player (away from its own side). */
  push: Side;
  /** Ticks it has actually been at it (level with them, or in front of them); its press time counts these. */
  hold: number;
  /** The driver: ticks late it sees the player, top speed, sideways speed. */
  react: number;
  top: number;
  vx: number;
  /** Blocking: the lane it holds and ticks since it last switched. */
  laneX: number;
  laneT: number;
  /** Ticks the player has looked stopped; ticks spent pulled up beside them; what it goes back to if they take off. */
  slowT: number;
  haltT: number;
  resume: 'block' | 'squeeze';
  x: number;
  z: number;
  px: number;
  pz: number;
  speed: number;
}

/**
 * What the sim tells the view and the HUD. `by`, on a human's own events, is the human's rider: it is set in
 * a multiplayer race only (src/sim/seats.ts `by`), where each screen shows its own seat's.
 */
export type SimEvent =
  | {
      type: 'swing';
      rider: number;
      side: Side;
      aim: number;
      windup: number;
      power: number;
    }
  | {
      type: 'hit';
      from: number;
      to: number;
      side: Side;
      dmg: number;
      ko: boolean;
      counter: boolean;
      power: number;
    }
  | { type: 'whiff'; rider: number; dodged: boolean }
  /** A hunt's boss (G21) staggers where another would have come off, for `pts` of its health; its bar has run out. */
  | { type: 'shrug'; rider: number; cause: CrashCause; pts: number }
  | { type: 'huntBar'; rider: number; bars: number }
  | { type: 'shove'; from: number; to: number; into: ShoveInto }
  | {
      type: 'steal';
      from: number;
      to: number;
      kind: C.WeaponKind;
      took: boolean;
    }
  | {
      type: 'crash';
      rider: number;
      cause: CrashCause;
      vx: number;
      speed: number;
      /** Knocked off with this in the striker's hand. */
      arm?: C.WeaponKind;
    }
  | { type: 'scrape'; rider: number; vx: number; speed: number }
  | { type: 'recover'; rider: number }
  | { type: 'pickup'; rider: number; kind: C.WeaponKind }
  | { type: 'drop'; pickup: number }
  /** The weapon in the rider's hand has had its last blow (G17). */
  | { type: 'broke'; rider: number; kind: C.WeaponKind }
  | { type: 'patrolWarn'; by?: number }
  | { type: 'patrolLetGo'; fine: number; by?: number }
  | { type: 'patrolTicket'; fine: number; by?: number }
  | { type: 'finish'; rider: number; place: number }
  | { type: 'grudge'; rider: number }
  /** `a`, `b`: the riders' ids (T17), `b` -1 against a patrol car; `side` is the side `a` is rubbed on. */
  | { type: 'rub'; x: number; z: number; side: Side; player: boolean; a: number; b: number }
  | { type: 'hunt'; rider: number }
  | { type: 'ambush'; riders: number[] }
  | { type: 'jump'; rider: number }
  /** The new rides' knacks (G17, rideKnacks.ts). */
  | { type: 'bag'; rider: number; x: number; z: number; left: number }
  | { type: 'drip'; rider: number }
  | { type: 'bump'; from: number; to: number; side: Side }
  | { type: 'boing'; rider: number }
  | { type: 'land'; rider: number; stomp: number }
  | { type: 'nearMiss'; pay: number; by?: number }
  | { type: 'combo'; n: number; pay: number; by?: number }
  | { type: 'go' }
  | { type: 'caught'; rider: number }
  | { type: 'bowl'; rider: number; pay: number; by?: number }
  | { type: 'oil'; rider: number; x: number; z: number }
  | { type: 'weed'; hazard: number; rider: number }
  | { type: 'taunt'; pay: number; by?: number }
  | { type: 'boss'; rider: number; pay: number; by?: number }
  | { type: 'bossWind'; rider: number; move: BossMove }
  | { type: 'bossMove'; rider: number; move: BossMove; x: number; z: number }
  | { type: 'cone'; rider: number; x: number; z: number }
  | { type: 'throw'; rider: number; to: number }
  | { type: 'sweep'; secs: number }
  | { type: 'trait'; rider: number; trait: Trait }
  | { type: 'over' };

export interface Upgrades {
  top: number;
  steer: number;
  hp: number;
}

export interface Input {
  /** Lateral target in metres (drag steering); null while keys steer. */
  targetX: number | null;
  steer: number;
  brake: boolean;
  attack: boolean;
  /** The slap held down: winds up a haymaker, thrown on letting go (C.CHARGE). */
  charge: boolean;
  /** Right after a takedown: show off for a little cash (C.TAUNT). */
  taunt: boolean;
  /**
   * Multiplayer (§3.3.138): the human left the race for good, and their rider leaves the road. Only ever set,
   * never cleared, and absent in single player (an own field of World.input would move the golden hash).
   */
  leave?: boolean;
}

/** One human seat past the first in a multiplayer race (WorldOpts.seats). */
export interface SeatOpts {
  /** The seat's ride (L.VEHICLES index). */
  vehicle?: number;
  /** A weapon the seat brings to the start. */
  weapon?: C.WeaponKind;
  /** The seat's upgrades (WorldOpts.even overrides them). */
  upgrades?: { top: number; steer: number; hp: number };
}

export interface WorldOpts {
  seed: number;
  upgrades?: Upgrades;
  /** Rival ids that hold a grudge from earlier races. */
  grudges?: number[];
  /** The player's nemesis (a rival id), if they have one. */
  nemesis?: number;
  length?: number;
  /** Division (L.DIVISIONS index): where the race is and how hard. */
  div?: number;
  /** Season (L.TIERS index): harder again on top of the division. */
  tier?: number;
  /** Levels past the career (the last season only, see L.ENDLESS). */
  endless?: number;
  /** The player's ride (L.VEHICLES index). */
  vehicle?: number;
  /** A weapon the player brings to the start (bought in the shop). */
  weapon?: C.WeaponKind;
  /** Races the player has behind them: the first few are eased (C.ROOKIE). -1 or absent: not a career race. */
  rookie?: number;
  /** A security shift instead of a race (src/sim/chase.ts). */
  chase?: boolean;
  /** The cup's last race: one rival is the boss. */
  boss?: boolean;
  /** ...and a second one beside it: a cup's last race from licence class A up (roads.ts CLASS_RULES `two`). */
  twin?: boolean;
  /** This week's twist (src/sim/fun.ts), or the one a class rides under in every race. */
  mutator?: Mutator;
  /** Security was bribed (src/pit.ts): the heat never climbs past this (LAW.HEAT.max when absent). */
  heatCap?: number;
  /** Every security buggy is after the player: a race that asks for one to be shaken off (patrolMark.ts). */
  wanted?: boolean;
  /** A teammate hired at the pit rides with the player and blocks for them (src/sim/wingman.ts). */
  wingman?: boolean;
  /** Which of the crew that is, by roster number: he rides his own way (wingman.ts HABITS). Absent: plain Mate. */
  mate?: number;
  /**
   * Multiplayer (§3.3.138): the human seats past seat 0 (whose ride is `vehicle`, `weapon` and `upgrades`),
   * 1-7 of them; the AI rivals fill the rest of the grid. Absent or empty: single player. A multiplayer race
   * has no security shift, no teammate, no grudges, no nemesis and no rookie easing, whatever else says so.
   */
  seats?: SeatOpts[];
  /** Every human rides with the upgrades at EVEN_LEVEL (src/sim/seats.ts) instead of their own. */
  even?: boolean;
  /**
   * What the player's progression is worth (G02, src/sim/build.ts). This and the two below are single
   * player's alone: `even` or a second seat ignores all three.
   */
  build?: Build;
  /** Licence class (src/sim/classes.ts): how hard the rivals hit and how fast they ride. The season is `tier`. */
  cls?: number;
  /** The licence class whose weapons lie on the road (G17, src/sim/arms.ts), with those of the classes below it. */
  arms?: number;
  /** The road to ride instead of the division's own, by id (src/sim/roads.ts): a free race on one of the classes' roads. Without the class's rules. */
  road?: number;
  /** A bounty hunt instead of a race (G21, src/sim/hunt.ts). Single player's, like `build`. */
  hunt?: HuntOpts;
  /** League rivals with numbers of their own instead of the class's, in roster order. */
  rivalBuild?: RivalBuild[];
}

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}
