// The relay's core, ported from daydayup's engine/net/FrameBroadcast.ts (T15): pure, no sockets and no
// timers. The room owns the metronome and calls `tick()` each pulse for the batch to send; keeping the
// relay logic here is what lets its ordering, its watermark and its reconnect log be tested on their own.
//
//   - It never waits for a client. Every pulse moves the watermark on by `framesPerBatch`, input or no.
//   - An input lands on the tick of the window its arrival time fell in (`offset`, from WindowClock),
//     never before an input that arrived earlier, and on the window's last tick when there is no clock.
//   - Two inputs from one seat on one tick fold into one (`foldInput`): the later wins, a tap is kept.
//   - Ticks are sent in order, within a tick seats ascending: the one order every client applies.
//
// Unlike daydayup it also carries `left`: a seat that is out of the race from a given tick on. That is
// part of the confirmed stream, so every client learns it on the same tick (WAITING ON T14 for what the
// sim makes of it).
import { foldInput, type FrameBatch, type NetInput, type NetLeft } from './mpProtocol.ts';

export class FrameBroadcast {
  private cur = 0;
  private readonly fpb: number;
  /** What arrived since the last pulse, in landing order. */
  private pending: NetInput[] = [];
  private pendingLeft: NetLeft[] = [];
  /** Every confirmed input and departure: the reconnect payload and the race's replay. */
  private readonly ins: NetInput[] = [];
  private readonly lefts: NetLeft[] = [];

  constructor(framesPerBatch: number) {
    this.fpb = framesPerBatch;
  }

  /** The tick a thing arriving now lands on: inside the open window, never before an earlier arrival. */
  private landing(offset: number | undefined): number {
    const into = Math.min(this.fpb - 1, Math.max(0, Math.floor(offset ?? this.fpb - 1)));
    const after = this.pending.length > 0 ? this.pending[this.pending.length - 1].tick : 0;
    return Math.max(after, this.cur + 1 + into);
  }

  /** Buffer one seat's input. `seat` comes from the connection, never from what the client sent. */
  submit(seat: number, input: { tx: number; steer: number; bits: number }, offset?: number): void {
    this.pending.push({ seat, tick: this.landing(offset), tx: input.tx, steer: input.steer, bits: input.bits });
  }

  /** A seat is out of the race from the tick this lands on. */
  leave(seat: number, offset?: number): void {
    this.pendingLeft.push({ seat, tick: Math.max(this.landing(offset), this.cur + 1) });
  }

  /** One pulse: move the watermark on, flush what arrived onto its ticks and return the batch. */
  tick(): FrameBatch {
    this.cur += this.fpb;
    const batch: FrameBatch = { to: this.cur, ins: [] };
    if (this.pending.length > 0) {
      const byTick = new Map<number, Map<number, NetInput>>();
      for (const input of this.pending) {
        let seats = byTick.get(input.tick);
        if (!seats) byTick.set(input.tick, (seats = new Map()));
        const prev = seats.get(input.seat);
        seats.set(input.seat, prev ? foldInput(prev, input) : input);
      }
      this.pending = [];
      // `pending` is in landing order already, so the map's ticks come out ascending.
      for (const seats of byTick.values()) batch.ins.push(...[...seats.values()].sort((a, b) => a.seat - b.seat));
      this.ins.push(...batch.ins);
    }
    if (this.pendingLeft.length > 0) {
      batch.left = this.pendingLeft.sort((a, b) => a.tick - b.tick || a.seat - b.seat);
      this.pendingLeft = [];
      this.lefts.push(...batch.left);
    }
    return batch;
  }

  /** Everything confirmed after tick `last`: what a client that saw up to `last` is missing. */
  since(last: number): FrameBatch {
    const batch: FrameBatch = { to: this.cur, ins: this.ins.filter((i) => i.tick > last) };
    const left = this.lefts.filter((l) => l.tick > last);
    if (left.length > 0) batch.left = left;
    return batch;
  }

  /** The confirmed watermark. */
  get frame(): number {
    return this.cur;
  }
}
