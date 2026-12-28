// A race in progress (T15, docs/多人帧同步方案.md §1.0 and §4.1): the relay's half of the lockstep.
// Ported in spirit from daydayup's server/src/MatchRoom.ts, with three things changed on purpose:
//
//   - The metronome never pauses. daydayup stopped the clock while someone was offline; here a dropped
//     seat's bike carries on with its steer and buttons let go, and everybody else keeps racing.
//   - Hashes are compared, not voted on. Every HASH_EVERY ticks each client reports its hashState; the
//     first one that differs ends the race as a desync for everybody (there is no "majority" in a room
//     of two, and nobody is kicked).
//   - Nothing is settled: no tickets, no payouts, no kick. A race ends when every connected seat says it
//     finished (on the same tick with the same hash), when the relay's backstop MAX_TICKS is reached, or
//     silently when every seat has left.
import { randomBytes, randomInt } from 'node:crypto';
import { FrameBroadcast } from './frameBroadcast.ts';
import { type Peer, say } from './lobby.ts';
import { type Cancel, type Clock, WindowClock } from './mpClock.ts';
import { type Look, type RaceStart, SEATS, type ServerMsg } from './mpProtocol.ts';

export interface MatchTiming {
  batchMs: number;
  fpb: number;
  hashEvery: number;
  graceMs: number;
  maxTicks: number;
}

interface Seat {
  peer: Peer | null;
  tag: number;
  /** §3.3.144: what this person rides in, sent to every seat at the start. */
  look: Look | null;
  /** The resume secret, given to this seat's client only. */
  key: string;
  gone: boolean;
  /** Pending end of the grace, while offline. */
  grace: Cancel | null;
  /** The last input it sent, held while it is offline. */
  last: { tx: number; steer: number; bits: number } | null;
  done: { tick: number; h: string } | null;
}

/** A pulse more than this many batches late is dropped rather than caught up, so a stall is not a burst. */
const CATCH_UP = 5;

export class MatchRoom {
  readonly code: string;
  readonly v: number;
  readonly seed: number;
  private readonly seats: Seat[];
  private readonly fb: FrameBroadcast;
  private readonly window: WindowClock;
  private readonly clock: Clock;
  private readonly t: MatchTiming;
  private readonly hashes = new Map<number, string>();
  private readonly ended: (room: MatchRoom) => void;
  private nextAt = 0;
  private pulse: Cancel = () => {};
  private over = false;

  /** `ended` is called once, after the last message went out; the manager forgets the room then. */
  constructor(
    code: string,
    v: number,
    members: { peer: Peer; tag: number; look?: Look | null }[],
    clock: Clock,
    timing: MatchTiming,
    ended: (room: MatchRoom) => void,
  ) {
    this.code = code;
    this.v = v;
    this.seed = randomInt(1, 2 ** 31);
    this.clock = clock;
    this.t = timing;
    this.ended = ended;
    this.fb = new FrameBroadcast(timing.fpb);
    this.window = new WindowClock(clock, timing.batchMs, timing.fpb);
    this.seats = members.slice(0, SEATS).map((m) => ({
      peer: m.peer,
      tag: m.tag,
      look: m.look ?? null,
      key: randomBytes(16).toString('hex'),
      gone: false,
      grace: null,
      last: null,
      done: null,
    }));
  }

  /** Send everyone the seed and their seat, and start the metronome. */
  start(): void {
    for (const [seat, s] of this.seats.entries())
      s.peer?.send(say({ type: 'start', key: s.key, ...this.raceStart(seat) }));
    this.window.restart();
    this.nextAt = this.clock.now() + this.t.batchMs;
    this.schedule();
  }

  get frame(): number {
    return this.fb.frame;
  }

  get humans(): number {
    return this.seats.length;
  }

  /** The seats people still hold (connected or in their grace). */
  get alive(): number {
    return this.seats.filter((s) => !s.gone).length;
  }

  peers(): Peer[] {
    return this.seats.flatMap((s) => (s.peer ? [s.peer] : []));
  }

  seatOf(peer: Peer): number {
    return this.seats.findIndex((s) => s.peer === peer);
  }

  input(seat: number, tx: number, steer: number, bits: number): void {
    const s = this.seats[seat];
    if (this.over || !s || s.gone) return;
    s.last = { tx, steer, bits };
    this.fb.submit(seat, s.last, this.window.offset());
  }

  hash(seat: number, tick: number, h: string): void {
    if (this.over || !this.seats[seat] || tick % this.t.hashEvery !== 0 || tick > this.fb.frame) return;
    const seen = this.hashes.get(tick);
    if (seen === undefined) this.hashes.set(tick, h);
    else if (seen !== h) this.end('desync', tick);
  }

  /** A client's race ended on `tick` with state `h`. Every client must end on the same tick and hash. */
  done(seat: number, tick: number, h: string): void {
    const s = this.seats[seat];
    if (this.over || !s || s.gone || tick > this.fb.frame) return;
    const other = this.seats.find((o) => o.done);
    if (other?.done && (other.done.tick !== tick || other.done.h !== h)) {
      this.end('desync', Math.min(tick, other.done.tick));
      return;
    }
    s.done = { tick, h };
    this.checkFinish();
  }

  /** The socket closed: the bike carries on with its buttons let go until the grace runs out. */
  drop(seat: number): void {
    const s = this.seats[seat];
    if (this.over || !s || s.gone || !s.peer) return;
    s.peer = null;
    if (s.last && (s.last.steer !== 0 || s.last.bits !== 0)) {
      s.last = { tx: s.last.tx, steer: 0, bits: 0 };
      this.fb.submit(seat, s.last, this.window.offset());
    }
    s.grace = this.clock.after(this.t.graceMs, () => this.leave(seat));
    this.notice(seat, 'off');
    this.checkFinish();
  }

  /** Out of the race for good, from the tick this lands on: on purpose, or the grace ran out. */
  leave(seat: number): void {
    const s = this.seats[seat];
    if (this.over || !s || s.gone) return;
    s.gone = true;
    s.peer = null;
    s.grace?.();
    s.grace = null;
    this.fb.leave(seat, this.window.offset());
    this.notice(seat, 'gone');
    if (this.alive === 0) this.end(null, this.fb.frame);
    else this.checkFinish();
  }

  /**
   * A client that dropped comes back with its key and the last tick it saw. Returns the seat, or an
   * error; the caller closes the socket the seat had, if it still had one.
   */
  resume(peer: Peer, key: string): { seat: number; old: Peer | null } | 'gone' | 'nope' {
    if (this.over) return 'gone';
    const seat = this.seats.findIndex((s) => s.key === key);
    if (seat < 0) return 'nope';
    const s = this.seats[seat];
    if (s.gone) return 'gone';
    const old = s.peer;
    s.peer = peer;
    s.grace?.();
    s.grace = null;
    return { seat, old };
  }

  /** What the seat's new line has missed, and word to the others that it is back when it was gone. Apart from
   *  `resume`, after the room manager has written the line down: one that dies on this very message is then
   *  dropped like any other (§3.3.269). */
  resync(seat: number, last: number, wasOff: boolean): void {
    const missed = this.fb.since(Math.min(last, this.fb.frame));
    this.seats[seat].peer?.send(say({ type: 'resync', ...this.raceStart(seat), ...missed }));
    if (wasOff && this.seats[seat].peer) this.notice(seat, 'back');
  }

  /** The server is shutting down: stop without a verdict. */
  stop(): void {
    this.end(null, this.fb.frame);
  }

  private raceStart(seat: number): RaceStart {
    return {
      seed: this.seed,
      seat,
      humans: this.seats.map((_, i) => i),
      tags: Array.from({ length: SEATS }, (_, i) => this.seats[i]?.tag ?? null),
      looks: Array.from({ length: SEATS }, (_, i) => this.seats[i]?.look ?? null),
      fpb: this.t.fpb,
      batchMs: this.t.batchMs,
      hashEvery: this.t.hashEvery,
    };
  }

  private schedule(): void {
    this.pulse = this.clock.after(this.nextAt - this.clock.now(), () => this.beat());
  }

  /** One pulse of the metronome: confirm the open window and send it to everyone, input or none. */
  private beat(): void {
    if (this.over) return;
    const batch = this.fb.tick();
    this.window.restart();
    this.broadcast({ type: 'frames', ...batch });
    if (this.fb.frame >= this.t.maxTicks) {
      this.end('cap', this.fb.frame);
      return;
    }
    // Keep to the wall clock: a late pulse is followed sooner, but a long stall is not paid back in a burst.
    this.nextAt += this.t.batchMs;
    const now = this.clock.now();
    if (now - this.nextAt > CATCH_UP * this.t.batchMs) this.nextAt = now;
    this.schedule();
  }

  /** Every seat still connected has said its race is over: the race is over. */
  private checkFinish(): void {
    const on = this.seats.filter((s) => !s.gone && s.peer);
    const first = this.seats.find((s) => s.done)?.done;
    if (first && on.length > 0 && on.every((s) => s.done)) this.end('finish', first.tick);
  }

  private notice(seat: number, state: 'off' | 'back' | 'gone'): void {
    const text = say({ type: 'seat', seat, state });
    for (const [i, s] of this.seats.entries()) if (i !== seat) s.peer?.send(text);
  }

  private broadcast(msg: ServerMsg): void {
    const text = say(msg);
    for (const s of this.seats) s.peer?.send(text);
  }

  private end(reason: 'finish' | 'desync' | 'cap' | null, tick: number): void {
    if (this.over) return;
    if (reason) this.broadcast({ type: 'over', reason, tick });
    this.over = true;
    this.pulse();
    for (const s of this.seats) {
      s.grace?.();
      s.grace = null;
    }
    this.ended(this);
  }
}
