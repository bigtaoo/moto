// The results screen: the race's pay, the nemesis, the cup table and the day's challenges -- what the race
// did, and nothing else. What cash buys moved to the garage (view/garage.ts) in 3.3.40; one button goes
// there. Taps count only once the screen has been up long enough to be seen, so a tap meant for the race
// doesn't skip it. S09: the bill shows its biggest lines and the rest is in the details (resultBill.ts),
// the total counts up, and new achievements and unlocks come in beats of their own (resultBeat.ts).

// S13: the screen is a chunk of its own (resultsScreen.ts). This file keeps the types and a stand-in that
// fetches it: director.ts preloads it at race start, so by the finish it is there; a call made before it
// arrives waits for it, the latest one wins.

import type { Save } from '../meta';
import { LazySlot } from '../lazySlot';
import type { CupEnd } from '../cup';
import type { FeudOutcome, Nemesis } from '../feud';
import type { DailyOutcome } from '../daily';
import type { Flair } from '../sim/flair';
import type { Mutator } from '../sim/fun';
import type { Unlocked } from '../rewards';
import type { News } from '../unlocks';
import type { FreeResult } from '../free';
import type { DailyRaceResult } from '../dailyRace';
import type { ShiftResult } from '../shift';
import type { PitOut } from '../pit';
import type { ShiftActions, FreeActions, DailyRaceActions } from './sideResults';
import type { ResultsScreen } from './resultsScreen';
import type { EventResult, EventActions } from './eventResults';
import type { DayOut } from '../tomorrow';
import type { LabEnd } from '../lab/core/run';

export interface League {
  /** The division this race was in. */
  div: string;
  /** Races of the cup run, this one included, and how many it has. */
  race: number;
  races: number;
  table: { name: string; pts: number; rank: number; me: boolean }[];
  /** Set when this race closed the cup. */
  end: CupEnd | null;
  /** The cup still running: the line the player is chasing (career.ts cupGoal). */
  goal?: string;
  /** The division the next race is in, and the season (C.TIERS name). */
  next: string;
  season: string;
  /** The show purse's gold nameplate is rented this week (S13): the player's row in the table wears it. */
  plate?: boolean;
  /** T07: the rebuilds' nameplate frame (src/rebirthGifts.ts), from the fifth on; the player's row wears it. */
  frame?: string | null;
}

export interface RaceResult {
  place: number;
  total: number;
  prize: number;
  kos: number;
  koBonus: number;
  grudgeKos: number;
  grudgeBonus: number;
  shoves: number;
  shoveBonus: number;
  /** Near misses and KO chains, and what each paid. */
  flair: Flair;
  fines: number;
  earned: number;
  /** What the showing off paid into the show purse, which only the wardrobe spends (3.3.79). */
  show: number;
  time: number;
  grudges: string[];
  league: League;
  /** The feuds after this race: what the nemesis paid, and who the nemesis is now. */
  feud: { out: FeudOutcome; nemesis: Nemesis | null; name: (id: number) => string };
  /** The day's challenges after this race, and what they paid. */
  daily: DailyOutcome;
  /** Achievements this race (or a purchase after it) won, each paid once. */
  ach: Unlocked[];
  /** What this race opened: garage tabs, the shift, new rides (S09: told in beats, not in the bill). */
  news: News[];
  /** The weekly mutator this race ran under (its prize was raised). */
  mutator: Mutator | null;
  /** What the pit did this race (S13: insurance, the sponsor's deal, the finish fireworks); null: nothing booked. */
  pit: PitOut | null;
  /** Cash a rewarded ad would add (doubling this race's earnings); 0: not on offer. */
  double: number;
  /** The ad was watched and the cash added. */
  doubled: boolean;
  /** S19: the day's races and tomorrow's gift after this race (src/tomorrow.ts). */
  day?: DayOut;
  /** G01: what the crash lab made of the race, once it has settled it (src/lab/core/run.ts). */
  lab?: Promise<LabEnd | null>;
}

export interface ResultActions {
  /** The garage: upgrades, rides and looks, on their own screen. */
  garage: () => void;
  double: () => void;
  again: () => void;
  /** A security shift instead of the next race (offered once they are open). */
  shift: () => void;
  /** Back to the title card, where the launch game, the board and the achievements live. */
  home: () => void;
}

export class Results {
  private readonly slot: LazySlot<ResultsScreen>;
  private pending: ((s: ResultsScreen) => void) | null = null;

  constructor(el: HTMLElement) {
    // the cards' words are in the late table (src/i18n/late.ts), fetched with the chunk; it never fails
    this.slot = new LazySlot('results', () =>
      Promise.all([import('./resultsScreen'), import('../i18n/late').then((l) => l.loadLate())]).then(
        ([m]) => new m.ResultsScreen(el),
      ),
    );
  }

  private get screen(): ResultsScreen | null {
    return this.slot.value;
  }

  /** Fetches the screen's chunk (once; again after a failure), quietly: a race start's prefetch. */
  preload(): Promise<ResultsScreen | null> {
    return this.slot.get(false);
  }

  /** T02: a chunk that would not come at the finish says so, and its "try again" asks again, so the card the
   *  player is waiting on still comes (before, they were left on a finished race with nothing to tap). */
  private run(f: (s: ResultsScreen) => void): void {
    if (this.screen) return f(this.screen);
    this.pending = f;
    void this.slot
      .get(true, () => this.pending && this.run(this.pending))
      .then((s) => {
        const p = this.pending;
        if (!s) return; // still pending: the note's button tries again
        this.pending = null;
        p?.(s);
      });
  }

  get open(): boolean {
    return this.screen?.open ?? false;
  }

  hide(): void {
    this.pending = null;
    this.screen?.hide();
  }

  /** Enter or Space: the main button, once the screen can be read. True if it went on. */
  continue(): boolean {
    return this.screen?.continue() ?? false;
  }

  showShift(r: ShiftResult, save: Save, on: ShiftActions): void {
    this.run((s) => s.showShift(r, save, on));
  }

  showFree(r: FreeResult, save: Save, on: FreeActions): void {
    this.run((s) => s.showFree(r, save, on));
  }

  showDailyRace(r: DailyRaceResult, save: Save, on: DailyRaceActions): void {
    this.run((s) => s.showDailyRace(r, save, on));
  }

  showEvent(r: EventResult, save: Save, on: EventActions): void {
    this.run((s) => s.showEvent(r, save, on));
  }

  show(res: RaceResult, save: Save, on: ResultActions): void {
    this.run((s) => s.show(res, save, on));
  }
}
