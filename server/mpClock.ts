// Time for the multiplayer relay (T15). Rooms read the clock and set timers only through `Clock`, so
// the tests can run a whole race -- the 30 s lobby, three thousand pulses, a 60 s grace -- on a fake
// clock in milliseconds of real time, and the server runs the same code on the real one.

/** Undoes an `after`. Calling it twice, or after the timer fired, does nothing. */
export type Cancel = () => void;

export interface Clock {
  /** Milliseconds, monotonic. */
  now(): number;
  /** Run `fn` once, `ms` from now. */
  after(ms: number, fn: () => void): Cancel;
}

export const realClock: Clock = {
  now: () => performance.now(),
  after(ms, fn) {
    const t = setTimeout(fn, Math.max(0, ms));
    return () => clearTimeout(t);
  },
};

/**
 * Where in the open window something arrived, in sim ticks (daydayup's windowClock.ts). The room
 * restarts it on each pulse and reads it on each input; without it every input would land on the
 * window's last tick, and a stop would slide by up to a window on every screen (§3.3.143: a window is one
 * tick now, so this has nothing left to place, but it stays for any FRAMES_PER_BATCH above 1).
 */
export class WindowClock {
  private startedAt = 0;
  private readonly clock: Clock;
  private readonly perTick: number;

  constructor(clock: Clock, batchMs: number, framesPerBatch: number) {
    this.clock = clock;
    this.perTick = batchMs / framesPerBatch;
  }

  restart(): void {
    this.startedAt = this.clock.now();
  }

  /** Ticks of the open window that have passed, fractional and unclamped (`submit` clamps). */
  offset(): number {
    return (this.clock.now() - this.startedAt) / this.perTick;
  }
}
