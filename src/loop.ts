// The frame's clock and the sim's fixed step: real milliseconds in, whole 30 Hz ticks out, and the fraction
// of a tick left over for the view to draw between two. Lifted out of main.ts's frame in S02; no view or DOM.
//
// §3.3.138 (T14): two clocks. The race itself (src/app/race.ts `live`) runs at the real pace, always: in a
// multiplayer race the ticks are everyone's, and nobody's hit can stop them. What the player sees is a second
// world fed the same inputs a moment later (`world`), and the hitstop and the slow-motion beat stretch only
// its clock. Once they are over it runs a little fast until it is back level with the race.

import * as C from './sim/config';

/** The game-feel state the event reactions set (src/view/react.ts) and the loop runs down. */
export interface Feel {
  /** Seconds the picture stands still after a hit. */
  hitstop: number;
  /** Seconds of slow motion (the picture's: the race runs on). */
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
/**
 * The picture catches up with the race at 1 + lag / CATCH_S times the real pace, at least CATCH_MIN more and at
 * most CATCH_MAX times it. §3.3.165: it was up to twice the pace, entered in one frame, and snapped level at the
 * end: after a hitstop the road stood still, lurched forward at 2.3 times its speed and jumped again as it
 * closed, which read as network lag. Now the pace eases (PACE_K) out of the freeze and into and out of the
 * catch-up, at most half again as fast: the longest hitstop (0.13 s) is level about half a second after it
 * ends, a slow-motion beat (0.6 s) a little over a second after.
 */
export const CATCH_S = 0.15;
export const CATCH_MIN = 0.1;
export const CATCH_MAX = 1.5;
/** How fast the picture's pace follows the one it should have, per second (a time constant of 1 / PACE_K). */
export const PACE_K = 12;
/** Further behind than this, the picture stops waiting for the effects and only catches up. */
export const MAX_LAG_S = 1;

export class Loop {
  /** The race's sim seconds owed, under one tick once the ticks have run. */
  acc = 0;
  /** The picture's: its world is that many seconds plus its ticks still to show behind the race. */
  private shownAcc = 0;
  /** The picture's pace against the real one (scale): 0 in a hitstop, SLOW in slow motion, over 1 catching up. */
  private pace = 1;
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

  /**
   * A frame's `dt` as the picture sees it: nothing during a hitstop, slowed in slow motion (not when calm),
   * and faster than real while it is `lag` seconds behind the race and neither is on. Out of a hitstop, into
   * and out of slow motion and the catch-up, the pace eases rather than steps; only the hitstop itself is a cut.
   */
  scale(dt: number, feel: Feel, calm: boolean, lag = 0): number {
    const far = lag > MAX_LAG_S;
    let target = lag > 0 ? 1 + Math.min(CATCH_MAX - 1, Math.max(CATCH_MIN, lag / CATCH_S)) : 1;
    if (feel.hitstop > 0) {
      feel.hitstop -= dt;
      if (!far) {
        this.pace = 0;
        return 0;
      }
    } else if (feel.slow > 0) {
      feel.slow -= dt;
      if (!calm && !far) target = SLOW;
    }
    this.pace += (target - this.pace) * Math.min(1, dt * PACE_K);
    return dt * this.pace;
  }

  /** How far behind the race the picture is, in seconds, with `pending` of the race's ticks not yet shown. */
  lag(pending: number): number {
    return Math.max(0, pending * C.DT + this.acc - this.shownAcc);
  }

  /**
   * The picture owes `shownDt` more: show the race's ticks it comes to, while there are any (`ready`). Level
   * with the race again, it draws where the race is.
   */
  show(shownDt: number, ready: () => boolean, tick: () => void): void {
    this.shownAcc += shownDt;
    let n = 0;
    while (this.shownAcc >= C.DT && n < MAX_TICKS && ready()) {
      n++;
      this.shownAcc -= C.DT;
      tick();
    }
    // level with the race's ticks, it never draws past the race; behind its fraction, it closes on it at its pace
    if (!ready()) this.shownAcc = Math.min(this.shownAcc, this.acc);
  }

  /** How far the picture is between its last tick and its next, 0 to 1. */
  get seen(): number {
    return Math.min(1, Math.max(0, this.shownAcc / C.DT));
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

  /** How far the race is between its last tick and its next, 0 to 1. */
  get alpha(): number {
    return Math.min(1, this.acc / C.DT);
  }

  /** A new race owes nothing. */
  reset(): void {
    this.acc = 0;
    this.shownAcc = 0;
    this.pace = 1;
  }
}
