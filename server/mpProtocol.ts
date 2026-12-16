// The real-time multiplayer wire (T15, docs/多人帧同步方案.md §1.0 and §4.1): what a client and the
// relay at /ws say to each other. Like wire.ts it is the one definition both ends import -- the
// collector here, the game's netcode (T16) later -- so the two cannot drift apart without the
// typechecker saying so; daydayup's lesson was that two hand-kept copies always do.
//
// The server never runs the race. It buckets each seat's input onto a tick, broadcasts the ticks in
// batches on a metronome that waits for nobody, compares the state hashes the clients report and says
// when the race is over. Everything a client tells it is untrusted, so every message is read through
// `parseClient`, which returns null for anything that is not exactly one of the shapes below.
//
// WAITING ON T14 (the sim's multi-seat card owns these; this file follows docs/多人帧同步方案.md §3 until
// that lands, and the merge aligns to whatever T14 settled):
//   - `NetInput`'s fields and ranges: `tx` target x in whole centimetres, `steer` -127..127, `bits`
//     brake and attack. T14 defines the format in a file the sim and this server can both reference.
//   - which bits are taps (`TAP_BITS`): a tap is kept when two inputs from one seat fold onto one tick.
//   - tick numbering: tick 0 is the start state, an input stamped tick t applies to the sim step that
//     produces tick t, the first batch confirms ticks 1..3.
//   - what the sim does with a seat that left (`left` markers) and with one that is offline in its
//     60 s grace (the relay clears its steer and bits and holds its tx).
//   - when a race is over (`done`): the sim's own end (every human finished or down, or TIME_CAP_S),
//     reported by each client with the tick and hash it ended on. `MAX_TICKS` is the relay's backstop.

/** Seats in a race: the humans first, in the order they came in, then the AI fills the rest. */
export const SEATS = 8;
/** Sim ticks a broadcast batch confirms, and how often one goes out: 30 Hz sim, 10 Hz net. */
export const FRAMES_PER_BATCH = 3;
export const BATCH_MS = 100;
/** Every this many ticks each client reports its `hashState`; one that differs ends the race. */
export const HASH_EVERY = 150;
/** A room opens this long after it was made, or at once when the eighth human sits down. */
export const LOBBY_MS = 30_000;
/** A dropped seat may come back within this; after it the seat has left the race. */
export const GRACE_MS = 60_000;
/**
 * The relay's backstop, in ticks: no race outlasts this. The sim ends a race at TIME_CAP_S (240 s,
 * src/sim/config.ts), so this is that plus a minute; server/frameBroadcast.test.ts keeps it above the cap.
 */
export const MAX_TICKS = (240 + 60) * 30;
/** The longest message a client may send, in bytes. The longest real one (`resume`) is under 100. */
export const CLIENT_MAX = 256;

/** Input bits (WAITING ON T14). */
export const BIT_BRAKE = 1;
export const BIT_ATTACK = 2;
/** Bits that are a press, not a hold: folding two inputs onto one tick keeps them if either had them. */
export const TAP_BITS = BIT_ATTACK;
/** Bits a client may set at all. Room for T14 to add a few without a relay deploy. */
export const BITS_MAX = 255;
/** `tx` bounds in centimetres; the road is ±7 m (ROAD_HALF), the sim clamps, this only refuses junk. */
export const TX_MAX = 1500;
export const STEER_MAX = 127;

/** One seat's input as confirmed on one tick -- the line format of the whole frame log. */
export interface NetInput {
  seat: number;
  tick: number;
  tx: number;
  steer: number;
  bits: number;
}

/** A seat whose grace ran out (or that left on purpose), and the tick that took effect on. */
export interface NetLeft {
  seat: number;
  tick: number;
}

/**
 * One metronome pulse. Every tick up to `to` is final. `ins` holds only the inputs that changed, in
 * (tick, seat) order; a tick with none of a seat's means that seat holds its last one. An empty batch
 * is still a pulse: it moves every client's clock on.
 */
export interface FrameBatch {
  to: number;
  ins: NetInput[];
  left?: NetLeft[];
}

/** What every seat is told when the race starts, and again on a resume. */
export interface RaceStart {
  seed: number;
  /** The seat this client drives. */
  seat: number;
  /** The seats people hold, ascending; every other seat of SEATS is the AI's. */
  humans: number[];
  /** Each seat's anonymous handle ("Rider 4821"), null for an AI seat. Not a name: none are sent. */
  tags: (number | null)[];
  fpb: number;
  batchMs: number;
  hashEvery: number;
}

export interface RoomInfo {
  code: string;
  humans: number;
  /** Milliseconds until it opens on its own. */
  startsIn: number;
}

export type ErrorCode =
  | 'bad' // not a message we know
  | 'version' // the room plays another SIM_VERSION
  | 'nope' // no such room
  | 'full' // eight people are in it already
  | 'started' // it opened already: only a resume gets in
  | 'gone' // the race (or your seat in it) is over
  | 'busy' // this connection is already in a room
  | 'host' // only the host can start a room early
  | 'rooms' // the server holds as many rooms as it will
  | 'rate'; // too many messages

export type ServerMsg =
  | { type: 'rooms'; rooms: RoomInfo[] }
  | { type: 'lobby'; code: string; you: number; host: boolean; tags: number[]; startsIn: number }
  | ({ type: 'start'; key: string } & RaceStart)
  | ({ type: 'frames' } & FrameBatch)
  | ({ type: 'resync' } & RaceStart & FrameBatch)
  | { type: 'seat'; seat: number; state: 'off' | 'back' | 'gone' }
  | { type: 'over'; reason: 'finish' | 'desync' | 'cap'; tick: number }
  | { type: 'error'; code: ErrorCode };

export type ClientMsg =
  | { type: 'list' }
  | { type: 'quick' }
  | { type: 'create' }
  | { type: 'join'; code: string }
  | { type: 'go' }
  | { type: 'leave' }
  | { type: 'in'; tx: number; steer: number; bits: number }
  | { type: 'hash'; tick: number; h: string }
  | { type: 'done'; tick: number; h: string }
  | { type: 'resume'; code: string; key: string; last: number };

/** Six digits: what a player reads out or types, and what `?room=` carries. */
export const CODE = /^\d{6}$/;
/** `hashState`'s output (src/sim/hash.ts): eight hex digits. */
const HASH = /^[0-9a-f]{8}$/;
const KEY = /^[0-9a-f]{32}$/;

const int = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;

/** A client's message, or null. Unknown fields are ignored; a wrong type in a known one is junk. */
export function parseClient(text: string): ClientMsg | null {
  if (text.length > CLIENT_MAX) return null;
  let m: unknown;
  try {
    m = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof m !== 'object' || m === null || Array.isArray(m)) return null;
  const o = m as Record<string, unknown>;
  switch (o.type) {
    case 'list':
    case 'quick':
    case 'create':
    case 'go':
    case 'leave':
      return { type: o.type };
    case 'join':
      return typeof o.code === 'string' && CODE.test(o.code) ? { type: 'join', code: o.code } : null;
    case 'in':
      return int(o.tx, -TX_MAX, TX_MAX) && int(o.steer, -STEER_MAX, STEER_MAX) && int(o.bits, 0, BITS_MAX)
        ? { type: 'in', tx: o.tx, steer: o.steer, bits: o.bits }
        : null;
    case 'hash':
    case 'done':
      return int(o.tick, 1, MAX_TICKS) && typeof o.h === 'string' && HASH.test(o.h)
        ? { type: o.type, tick: o.tick, h: o.h }
        : null;
    case 'resume':
      return typeof o.code === 'string' &&
        CODE.test(o.code) &&
        typeof o.key === 'string' &&
        KEY.test(o.key) &&
        int(o.last, 0, MAX_TICKS)
        ? { type: 'resume', code: o.code, key: o.key, last: o.last }
        : null;
    default:
      return null;
  }
}

/** The `v` a socket opened with (`/ws?v=53`): the SIM_VERSION its game runs, or null. */
export function parseVersion(raw: string | null): number | null {
  if (raw === null || !/^\d{1,4}$/.test(raw)) return null;
  const v = Number(raw);
  return v >= 1 ? v : null;
}

/**
 * Two inputs from one seat landed on one tick: the later one wins, but a tap in the earlier one is
 * kept, so a press followed at once by its release is not lost (daydayup's `foldCommands`).
 */
export function foldInput(prev: NetInput, next: NetInput): NetInput {
  return { ...next, bits: next.bits | (prev.bits & TAP_BITS) };
}
