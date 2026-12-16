// T16 (§3.3.141): the relay's confirmed frame log, fed to the worlds a tick at a time. Nothing here guesses:
// a world steps only onto a tick the relay has confirmed (`to`), with every seat's input as the relay
// folded it. Each world that reads the log keeps its own cursor (what each seat last held, who has left),
// so the authoritative `live` world and the picture's `world` (src/app/race.ts) read the same log at their
// own pace and end up in the same state. The rules are the relay's (server/mpProtocol.ts, server/mpBot.ts):
// a seat with no input on a tick holds its last one, but a tap (attack, taunt) counts only on the tick it
// came in; a seat with none yet rides with no input; a seat that left rides off the road for good.

import type { FrameBatch, NetInput } from '../../server/mpProtocol';
import { fromNet } from '../sim/netInput';
import type { World } from '../sim/world';

/** One world's place in the log. */
export interface Cursor {
  held: (NetInput | null)[];
  gone: boolean[];
  /** Told of each seat's input on the tick it comes in (the picture's: how long ours took to come back). */
  seen?: (n: NetInput) => void;
}

export class NetInputSource {
  /** Every tick up to this one is confirmed. */
  to = 0;
  private readonly ins = new Map<number, NetInput[]>();
  private readonly left = new Map<number, number[]>();

  /** `seats`: how many people the race has (the relay's humans are seats 0..seats-1). */
  constructor(readonly seats: number) {}

  /**
   * A pulse (or a resync's log): its ticks past what is already here are taken, the rest were seen
   * before. The relay sends ticks in order, so a batch never fills a hole below `to`.
   */
  add(b: FrameBatch): void {
    for (const n of b.ins) {
      if (n.tick <= this.to || n.seat >= this.seats) continue;
      const at = this.ins.get(n.tick);
      if (at) at.push(n);
      else this.ins.set(n.tick, [n]);
    }
    for (const l of b.left ?? []) {
      if (l.tick <= this.to || l.seat >= this.seats) continue;
      const at = this.left.get(l.tick);
      if (at) at.push(l.seat);
      else this.left.set(l.tick, [l.seat]);
    }
    if (b.to > this.to) this.to = b.to;
  }

  cursor(): Cursor {
    return {
      held: Array.from({ length: this.seats }, () => null),
      gone: Array.from({ length: this.seats }, () => false),
    };
  }

  /** Whether `w` may step: its next tick is confirmed. */
  ready(w: World): boolean {
    return w.tick < this.to;
  }

  /**
   * Set every seat's input in `w` for its next tick, from the log. False, and nothing touched, when that
   * tick is not confirmed yet.
   */
  feed(w: World, c: Cursor): boolean {
    const t = w.tick + 1;
    if (t > this.to) return false;
    for (const k of this.left.get(t) ?? []) c.gone[k] = true;
    const fresh = this.ins.get(t);
    for (let k = 0; k < this.seats && k < w.seatCount; k++) {
      const inp = w.seat(k).input;
      if (c.gone[k]) {
        inp.leave = true;
        continue;
      }
      const n = fresh?.find((x) => x.seat === k);
      if (n) {
        c.held[k] = n;
        c.seen?.(n);
      }
      const h = c.held[k];
      if (h) fromNet(h, inp, n !== undefined);
      else {
        inp.targetX = null;
        inp.steer = 0;
        inp.brake = inp.attack = inp.charge = inp.taunt = false;
      }
    }
    return true;
  }

  /** Forget the ticks no world still has to read (both have stepped past `tick`). */
  prune(tick: number): void {
    for (const t of this.ins.keys()) if (t <= tick) this.ins.delete(t);
    for (const t of this.left.keys()) if (t <= tick) this.left.delete(t);
  }
}
