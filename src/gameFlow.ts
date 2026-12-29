// The game's screens and the moves between them, which kind of race is on, and the pauses (S02: lifted
// out of main.ts, where they were a dozen loose variables). No view in here: what a screen looks like is
// the app layer's (src/app/), which hears of every move through `onScreen`.

import { facts } from './health';
import { storeSave, type Save } from './meta';
import * as funnel from './funnel';
import type { Free } from './free';
import type { RaceMode } from './raceOpts';
import type { World } from './sim/world';

export type Screen = 'title' | 'race' | 'results';
/** The race being run: the cup's next one, a security shift (src/shift.ts), the free race the player
 *  picked (src/free.ts) or today's daily challenge (src/dailyRace.ts), which is the same for everybody. */
export type Kind = 'cup' | 'shift' | 'free' | 'daily';

/**
 * Which screen may follow which. The title card starts a race (launch mode and the garage open over the
 * card without leaving it); a race ends in its results, restarts, or goes home; the results go on to the
 * next race or home. A move not in here is refused and says so in the console.
 */
export const MOVES: Readonly<Record<Screen, readonly Screen[]>> = {
  title: ['race'],
  race: ['results', 'race', 'title'],
  results: ['race', 'title'],
};

/**
 * What stands over a screen and takes its frame while it is up (T02, §3.3.118: before, four nullable fields
 * on the Director said this). The garage over the title card or the results (and the stop before the next
 * race, which opens from the results); launch mode over the title card; the race's best moment played again
 * and the podium, between a cup race's finish and its results card, which is already the screen by then.
 * One at a time.
 */
export type Over = 'garage' | 'launch' | 'replay' | 'podium';

/** Which screen each can stand over. */
export const OVER_ON: Readonly<Record<Over, readonly Screen[]>> = {
  garage: ['title', 'results'],
  launch: ['title'],
  replay: ['results'],
  podium: ['results'],
};

export class GameFlow {
  screen: Screen = 'title';
  /** What stands over the screen, if anything. */
  over: Over | null = null;
  kind: Kind = 'cup';
  /** The free race's stage and stake, while `kind` is 'free'. */
  free: Free | null = null;
  /** Security shifts and free races this session has run: each gets a seed of its own. */
  shifts = 0;
  frees = 0;
  /** The player's own pause and its menu. */
  paused = false;
  /** The host (or an ad) has the game paused; separate from the player's own. */
  hostPaused = false;
  /** The WebGL context is gone: nothing runs until it is back. */
  glLost = false;
  /** §3.3.261: the game is being played in another tab (src/app/onePage.ts). */
  away = false;
  /** The world whose race was settled: a race pays out once, whatever happens after. */
  private settled: World | null = null;
  /** Every move, after it is made (and the boot's first screen). */
  onScreen: (s: Screen) => void = () => {};

  get chase(): boolean {
    return this.kind === 'shift';
  }
  get daily(): boolean {
    return this.kind === 'daily';
  }
  /** A race the crash lab counts in (src/raceOpts.ts): the cup's, and a shift. */
  get lab(): boolean {
    return !this.free && !this.daily;
  }
  /** A race beside the cup: it moves nothing in the career and tells the platform of no level. */
  get side(): boolean {
    return this.kind !== 'cup';
  }
  /** Nothing steps: one of the four pauses holds. */
  get stopped(): boolean {
    return this.paused || this.hostPaused || this.glLost || this.away;
  }

  /** Move to `to`: false, and nothing changes, when the table has no such move. */
  go(to: Screen): boolean {
    if (!MOVES[this.screen].includes(to)) {
      console.warn(`flow: no move ${this.screen} -> ${to}`);
      return false;
    }
    this.screen = to;
    delete facts.over;
    this.over = null; // a new screen: whatever stood over the old one has gone with it
    this.onScreen(to);
    return true;
  }

  /** Put `o` over the screen: false, and nothing changes, when it can't stand there or another is up. */
  enter(o: Over): boolean {
    if (this.over !== null || !OVER_ON[o].includes(this.screen)) {
      console.warn(`flow: no ${o} over ${this.over ?? this.screen}`);
      return false;
    }
    this.over = o;
    facts.over = o; // §3.3.268: `session_end` says whether they left in the replay, on the podium or on the card
    return true;
  }

  /** `o` has closed (nothing, if it is not the one up). */
  leave(o: Over): void {
    if (this.over !== o) return;
    this.over = null;
    delete facts.over;
  }

  /** Tell `onScreen` the screen it is on (the boot's first, once a race waits behind the card). */
  announce(): void {
    this.onScreen(this.screen);
  }

  /** The next race's mode for src/raceOpts.ts, counting the shift or free race it is. */
  lineUp(length?: number): RaceMode {
    return {
      chase: this.chase,
      free: this.free,
      daily: this.daily,
      n: this.chase ? ++this.shifts : this.free ? ++this.frees : 0,
      length,
    };
  }

  /** From the results (or a restart): `shift` for a security shift; otherwise a shift goes back to the cup
   *  and a free race or the daily rides again. */
  again(shift: boolean): void {
    this.kind = shift ? 'shift' : this.kind === 'shift' ? 'cup' : this.kind;
  }

  /** From the title card: a security shift, or today's daily. */
  pick(kind: 'shift' | 'daily'): void {
    this.kind = kind;
  }

  /** Take the stake and line up the free race the player picked. */
  stake(save: Save, f: Free): void {
    this.kind = 'free';
    this.free = f;
    save.cash -= f.stake;
    storeSave(save);
    if (f.rally) return; // G12: counted by the run, not by the stage (src/lab/rally/rules.ts)
    // T11: an event run is a free race with no stake; it counts as its own start
    if (f.ev) funnel.event('ev_start', { w: f.ev.w, div: f.div, tier: f.tier });
    else funnel.event('free_start', { div: f.road ?? f.div, tier: f.tier, stake: f.stake, cash: save.cash });
  }

  /** A free race's stake is gone once it is begun: begun again it takes another (§3.3.215), if there is the cash. */
  staked(save: Save): { stake: number; ok: boolean } | undefined {
    const f = this.free;
    return f?.stake && !f.rally ? { stake: f.stake, ok: save.cash >= f.stake } : undefined;
  }

  /** Back to the title card: the next race is the cup's. */
  home(): void {
    this.kind = 'cup';
    this.free = null;
  }

  /** The player's pause: only in a race, and true only when it changed. */
  pause(on: boolean): boolean {
    if (this.screen !== 'race' || this.paused === on) return false;
    this.paused = on;
    return true;
  }

  /** True the first time a world's race is settled, false every time after. */
  settle(w: World): boolean {
    if (this.settled === w) return false;
    this.settled = w;
    return true;
  }
}
