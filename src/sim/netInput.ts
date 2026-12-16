// One human seat's input for one tick, as it goes over the wire in a multiplayer race (§3.3.138), and the
// one place that turns a seat's input into it and back. The game (src/sim, the client) and the relay server
// (server/) both import this file, so the two cannot drift apart without the typechecker saying so.
//
// It imports nothing: node runs the server's files as they are, stripping the types, and resolves only
// imports that carry their real extension, which the rest of src/sim does not. Keep it that way.
//
// Quantized at the boundary: the input is rounded to what the wire can carry before it is fed to the world,
// on every machine, single player included (src/app/race.ts). The world is then fed the very numbers the
// others will be fed, so a race played over the wire comes out the same on every screen.

/** `{seat, tick, tx, steer, bits}`: all small integers. */
export interface NetInput {
  /** The human seat, 0 .. NET.seats - 1 (src/sim/seats.ts). */
  seat: number;
  /**
   * The tick this input drives: the one the world's step makes of it. Tick 0 is the start, before any
   * step; an input fed while World.tick is t - 1 is stamped t, so the first is tick 1 (server/mpProtocol.ts).
   */
  tick: number;
  /** Drag steering: the spot across the road, in whole centimetres. Only with NET.bit.drag; 0 without. */
  tx: number;
  /** Key steering, -127 (full left) .. 127 (full right). */
  steer: number;
  /** NET.bit flags. */
  bits: number;
}

export const NET = {
  seats: 8,
  /** The furthest `tx` can reach either way: the road is ±7 m, this only turns away junk. */
  txMax: 1500,
  steerMax: 127,
  bit: {
    brake: 1,
    /** A slap: a tap. */
    attack: 2,
    /** The slap held down to wind up a haymaker (thrown on letting go): a hold. */
    charge: 4,
    /** The taunt: a tap. */
    taunt: 8,
    /** The human left the race for good (quit, or never came back): their rider leaves the road. */
    leave: 16,
    /** A finger drags the bike: `tx` is where to. Without it the keys steer (targetX null). */
    drag: 32,
  },
  /**
   * The taps: each counts on the one tick of the input that carries it. A seat holding its last input on
   * later ticks (none came in for them) holds its steering, brake and charge, not its taps.
   */
  taps: 2 | 8,
  /** Every bit there is; any other is refused. */
  bits: 63,
} as const;

/** The fields of the sim's Input this file reads and writes (src/sim/types.ts). */
export interface InputFields {
  targetX: number | null;
  steer: number;
  brake: boolean;
  attack: boolean;
  charge: boolean;
  taunt: boolean;
  leave?: boolean;
}

const clampInt = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, Math.round(v)));

/** Seat `seat`'s input for `tick` on the wire. */
export function toNet(seat: number, tick: number, inp: InputFields): NetInput {
  const B = NET.bit;
  const drag = inp.targetX !== null;
  return {
    seat,
    tick,
    tx: inp.targetX === null ? 0 : clampInt(inp.targetX * 100, -NET.txMax, NET.txMax) + 0,
    steer: clampInt(inp.steer * NET.steerMax, -NET.steerMax, NET.steerMax) + 0,
    bits:
      (inp.brake ? B.brake : 0) |
      (inp.attack ? B.attack : 0) |
      (inp.charge ? B.charge : 0) |
      (inp.taunt ? B.taunt : 0) |
      (inp.leave ? B.leave : 0) |
      (drag ? B.drag : 0),
  };
}

/**
 * Write what came over the wire into a seat's input. `fresh` is false on a tick the seat holds `n` from an
 * earlier one: its taps are not pressed again. `+ 0`: never -0, which hashes apart from 0.
 */
export function fromNet(n: NetInput, inp: InputFields, fresh = true): void {
  const B = NET.bit;
  inp.targetX = (n.bits & B.drag) !== 0 ? n.tx / 100 + 0 : null;
  inp.steer = n.steer / NET.steerMax + 0;
  inp.brake = (n.bits & B.brake) !== 0;
  inp.attack = fresh && (n.bits & B.attack) !== 0;
  inp.charge = (n.bits & B.charge) !== 0;
  inp.taunt = fresh && (n.bits & B.taunt) !== 0;
  if ((n.bits & B.leave) !== 0) inp.leave = true;
}

/**
 * Round a seat's input to what the wire carries, in place: the spot to whole centimetres, the keys to
 * 1/127. Run on every input right before it is captured and fed to the world.
 */
export function quantize(inp: InputFields): void {
  fromNet(toNet(0, 1, inp), inp);
}

/** The array form for the socket: `[seat, tick, tx, steer, bits]`. */
export const packNet = (n: NetInput): [number, number, number, number, number] => [
  n.seat,
  n.tick,
  n.tx,
  n.steer,
  n.bits,
];

const isInt = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;

/** What the server accepts from a socket: the array form, every field an integer in range. Null otherwise. */
export function unpackNet(a: unknown): NetInput | null {
  if (!Array.isArray(a) || a.length !== 5) return null;
  const [seat, tick, tx, steer, bits] = a as unknown[];
  if (!isInt(seat, 0, NET.seats - 1) || !isInt(tick, 1, 0x7fffffff)) return null;
  if (!isInt(tx, -NET.txMax, NET.txMax)) return null;
  if (!isInt(steer, -NET.steerMax, NET.steerMax) || !isInt(bits, 0, NET.bits)) return null;
  return { seat, tick, tx, steer, bits };
}
