// A gamepad (S11), through the Gamepad API, in its own chunk: loaded when the browser says one is plugged in
// (view/wiring.ts). In a race the stick or the d-pad steers, A slaps (held: the haymaker), B taunts, X or a
// trigger brakes, Start pauses. Off the road, and paused, it walks the menus (view/menuNav.ts): the stick or
// the d-pad moves, A presses, B goes back, Start resumes a paused race.
//
// Standard mapping: 0 A, 1 B, 2 X, 3 Y, 6/7 the triggers, 9 Start, 12-15 the d-pad up, down, left, right.

import { sawKind, type Controls } from './input';
import * as nav from './menuNav';

/** How far the stick goes before it counts (a resting stick drifts a little). */
const DEAD = 0.35;
/** A held direction in a menu moves once, then again after FIRST_MS, then every NEXT_MS. */
const FIRST_MS = 380;
const NEXT_MS = 140;

export interface PadHost {
  controls: Controls;
  /** In a race and not paused: the pad drives the rider, not the menus. */
  racing: () => boolean;
  paused: () => boolean;
  setPaused: (on: boolean) => void;
}

export class Pad {
  private was: boolean[] = [];
  private raf = 0;
  /** The menu direction held, and when it moves next. */
  private held = '';
  private nextAt = 0;

  constructor(private readonly host: PadHost) {}

  start(): void {
    if (!this.raf) this.raf = requestAnimationFrame(this.poll);
  }

  private readonly poll = (now: number): void => {
    this.raf = requestAnimationFrame(this.poll);
    const p = [...(navigator.getGamepads?.() ?? [])].find((g) => g && g.connected);
    const c = this.host.controls;
    if (!p) {
      this.let(c);
      this.was = [];
      return;
    }
    const on = (i: number) => !!p.buttons[i]?.pressed;
    const edge = (i: number) => on(i) && !this.was[i];
    const x = p.axes[0] ?? 0;
    const y = p.axes[1] ?? 0;
    const lr = on(14) ? -1 : on(15) ? 1 : Math.abs(x) > DEAD ? Math.sign(x) : 0;
    const ud = on(12) ? -1 : on(13) ? 1 : Math.abs(y) > DEAD ? Math.sign(y) : 0;
    const dir = lr || ud ? `${lr},${ud}` : '';
    if (this.host.racing()) {
      // a direction still held when the race ends is a steer, not a move in the menu that comes up
      this.held = dir;
      this.nextAt = Infinity;
      c.padSteer = lr;
      if (lr) c.targetX = null;
      c.padBrake = on(2) || on(6) || on(7) || on(13) || y > 0.6;
      c.padCharge = on(0);
      if (edge(0)) c.attack = true;
      if (edge(1)) c.taunt = true;
      if (edge(9)) c.onPause?.();
      if (lr || on(0) || on(1) || on(2)) {
        sawKind('pad');
        c.onAny?.();
      }
    } else {
      this.let(c);
      if (dir !== this.held) {
        this.held = dir;
        this.nextAt = now + FIRST_MS;
        // a diagonal on the stick goes the stronger way
        if (dir) Math.abs(x) > Math.abs(y) || on(14) || on(15) ? nav.move(lr, 0) : nav.move(0, ud);
      } else if (dir && now >= this.nextAt) {
        this.nextAt = now + NEXT_MS;
        if (lr && !ud) nav.move(lr, 0);
        else nav.move(0, ud);
      }
      if (edge(0)) nav.press();
      if (edge(1)) nav.back();
      if (edge(9)) {
        if (this.host.paused()) this.host.setPaused(false);
        else nav.press();
      }
    }
    this.was = p.buttons.map((b) => b.pressed);
  };

  /** Nothing held by the pad (off the road, or the pad gone). */
  private let(c: Controls): void {
    c.padSteer = 0;
    c.padBrake = c.padCharge = false;
  }
}
