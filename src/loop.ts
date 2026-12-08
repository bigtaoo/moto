// The frame's clock and the sim's fixed step: real milliseconds in, whole 30 Hz ticks out, with the
// hitstop and the slow-motion beat stretching time in between, and the fraction of a tick left over for
// the view to draw between two. Lifted out of main.ts's frame in S02; no view or DOM in here.

import * as C from './sim/config';

/** The game-feel state the event reactions set (src/view/react.ts) and the loop runs down. */
export interface Feel {
  /** Seconds the sim stands still after a hit. */
  hitstop: number;
  /** Seconds of slow motion. */
  slow: number;
  /** Grudge KOs already called out this race. */
  lastGrudgeKos: number;
  /**
   * The player has never knocked anyone off: the first one is called out on the road with what it pays
   * (3.7.2 -- a new player needs something to show for the race well before the finish line).
   */
  firstKo: boolean;
}

export const newFeel = (firstKo = false): Feel => ({ hitstop: 0, slow: 0, lastGrudgeKos: 0, firstKo });

/** The longest frame the game believes in: a stall (a tab switch, a GC) is not ten seconds of race. */
export const MAX_DT = 0.1;
/** Ticks at most per frame: a slow frame catches up, a long one doesn't spiral. */
export const MAX_TICKS = 8;
/** How fast the slow-motion beat runs, unless the player asked for calm. */
export const SLOW = 0.35;

export class Loop {
  /** Sim seconds owed, under one tick once the ticks have run. */
  acc = 0;
  private last: number;

  constructor(now: number) {
    this.last = now;
  }

  /** The real time since the last frame: `ms` as measured, `dt` in seconds and capped. */
  clock(now: number): { ms: number; dt: number } {
    const ms = now - this.last;
    this.last = now;
    return { ms, dt: Math.min(MAX_DT, ms / 1000) };
  }

  /** A frame's `dt` as the sim sees it: nothing during a hitstop, slowed in slow motion (not when calm). */
  scale(dt: number, feel: Feel, calm: boolean): number {
    if (feel.hitstop > 0) {
      feel.hitstop -= dt;
      return 0;
    }
    if (feel.slow > 0) {
      feel.slow -= dt;
      if (!calm) return dt * SLOW;
    }
    return dt;
  }

  /** Owe `simDt` more and run the whole ticks it comes to. */
  run(simDt: number, tick: () => void): void {
    this.acc += simDt;
    let n = 0;
    while (this.acc >= C.DT && n++ < MAX_TICKS) {
      this.acc -= C.DT;
      tick();
    }
  }

  /** How far the view is between the last tick and the next, 0 to 1. */
  get alpha(): number {
    return Math.min(1, this.acc / C.DT);
  }

  /** A new race owes nothing. */
  reset(): void {
    this.acc = 0;
  }
}
