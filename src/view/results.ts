// The results screen: the race's pay, the nemesis, the cup table and the day's challenges -- what the race
// did, and nothing else. What cash buys moved to the garage (view/garage.ts) in 3.3.40; one button goes
// there. Taps count only once the screen has been up long enough to be seen, so a tap meant for the race
// doesn't skip it. S09: the bill shows its biggest lines and the rest is in the details (resultBill.ts),
// the total counts up, and new achievements and unlocks come in beats of their own (resultBeat.ts).

// S13: the screen is a chunk of its own (resultsScreen.ts). This file keeps the types and a stand-in that
// fetches it: director.ts preloads it at race start, so by the finish it is there; a call made before it
// arrives waits for it, the latest one wins.

import type { Save } from '../meta';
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
  private screen: ResultsScreen | null = null;
  private load: Promise<ResultsScreen> | null = null;
  private pending: ((s: ResultsScreen) => void) | null = null;

  constructor(private readonly el: HTMLElement) {}

  /** Fetches the screen's chunk (once; again after a failure). */
  preload(): Promise<ResultsScreen> {
    // the cards' words are in the late table (src/i18n/late.ts), fetched with the chunk; it never fails
    this.load ??= Promise.all([import('./resultsScreen'), import('../i18n/late').then((l) => l.loadLate())]).then(
      ([m]) => (this.screen ??= new m.ResultsScreen(this.el)),
      (e: unknown) => {
        this.load = null;
        throw e;
      },
    );
    return this.load;
  }

  private run(f: (s: ResultsScreen) => void): void {
    if (this.screen) return f(this.screen);
    this.pending = f;
    void this.preload().then(
      (s) => {
        const p = this.pending;
        this.pending = null;
        p?.(s);
      },
      () => {},
    );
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

  show(res: RaceResult, save: Save, on: ResultActions): void {
    this.run((s) => s.show(res, save, on));
  }
}
