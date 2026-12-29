// S19 (§3.3.146): a cup race's results card goes on to the next race by itself. Once the total has counted up
// the main button fills over AUTO_MS with the seconds left under its label. The beats are told meanwhile, and
// the last second waits for them (§3.3.268: it used to start only after them, five seconds and more into a new
// player's first card, and half of those who left it untouched were gone by then). At the end it is pressed for
// the player (so the garage stop, §3.3.64/§3.3.72, still comes first where it applies). Any tap, key or wheel
// while the card is up stops it for that result for good (a tap on the main button itself too: the event's
// "stop" counts both). It runs on frames, so a hidden tab (no frames) holds it, and a long gap between two
// frames counts as one short one.

import { tl } from '../i18n/late';
import * as funnel from '../funnel';
import { facts } from '../health';

/** The countdown, once it starts. */
export const AUTO_MS = 6000;
/** What is left of it while a beat is still up: nothing the card has to tell is cut off by the next race. */
export const HOLD_MS = 1000;
/** The most one frame may take off it: a tab that comes back from the background resumes, not ends. */
const MAX_STEP = 100;
const INPUTS = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const;

export type AutoHow = 'auto' | 'stop' | 'early';

export class AutoNext {
  /** The result being counted for, and whether its countdown is over (run out, stopped or never started). */
  private key: object | null = null;
  private over = true;
  private left = AUTO_MS;
  private began = 0;
  private last = 0;
  private frame = 0;
  private btn: HTMLButtonElement | null = null;
  // a held key's repeats are the race's steering still coming in, not the player stopping the card
  private readonly onInput = (e: Event) => {
    if (!(e as KeyboardEvent).repeat) this.end('stop');
  };

  /**
   * `wait`: while true the countdown stands (the total counting up, a page over the card).
   * `hold`: while true it runs, but not into its last second (a beat on the card).
   * `go`: the main button's action. `races`: the save's race count, for the event.
   */
  constructor(
    private readonly wait: () => boolean,
    private readonly hold: () => boolean,
    private readonly go: () => void,
    private readonly races: () => number,
  ) {}

  /** The card for `key` was drawn with `btn` as its main button: count down on it, unless this result's
   *  countdown already ran or was stopped (a redraw after the ad, the garage). */
  arm(key: object, btn: HTMLButtonElement): void {
    if (key === this.key) {
      this.btn = btn;
      if (!this.over) this.paint();
      return;
    }
    this.drop();
    this.key = key;
    this.over = false;
    facts.auto = 'wait'; // §3.3.268: on `session_end`: the total still counts up, or the countdown runs
    this.left = AUTO_MS;
    this.began = 0;
    this.btn = btn;
    this.last = performance.now();
    for (const e of INPUTS) document.addEventListener(e, this.onInput, { capture: true, passive: true });
    this.frame = requestAnimationFrame(this.tick);
  }

  /** The card closed: nothing more happens for this result. */
  drop(): void {
    this.end('stop');
  }

  private readonly tick = (now: number): void => {
    if (this.over) return;
    const dt = Math.min(MAX_STEP, Math.max(0, now - this.last));
    this.last = now;
    if (this.wait()) {
      this.frame = requestAnimationFrame(this.tick);
      return;
    }
    if (!this.began) {
      this.began = now;
      facts.auto = 'run';
    } else this.left = Math.max(this.left - dt, this.hold() ? Math.min(this.left, HOLD_MS) : 0);
    if (this.left <= 0) {
      this.end('auto');
      this.go();
      return;
    }
    this.paint();
    this.frame = requestAnimationFrame(this.tick);
  };

  private paint(): void {
    const b = this.btn;
    if (!b?.isConnected || !this.began) return;
    b.classList.add('auto');
    b.style.setProperty('--auto', `${Math.round((1 - this.left / AUTO_MS) * 1000) / 10}%`);
    let s = b.querySelector<HTMLElement>('.autonext');
    if (!s) {
      s = document.createElement('small');
      s.className = 'autonext';
      b.append(s);
    }
    s.textContent = tl('autoNext', { n: Math.ceil(this.left / 1000) });
  }

  private end(how: AutoHow): void {
    if (this.over) return;
    this.over = true;
    delete facts.auto;
    cancelAnimationFrame(this.frame);
    for (const e of INPUTS) document.removeEventListener(e, this.onInput, { capture: true });
    const b = this.btn;
    if (b) {
      b.classList.remove('auto');
      b.querySelector('.autonext')?.remove();
    }
    // a tap (or the card closing) before the countdown began is "early"; the event goes once per result
    funnel.event('auto_next', {
      how: how === 'stop' && !this.began ? 'early' : how,
      ms: Math.min(Math.round(AUTO_MS - this.left), AUTO_MS),
      n: Math.min(this.races(), 999),
    });
  }
}
