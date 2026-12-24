// G01: what a department of the crash lab is to the rest of the game. This is the one interface the
// departments' cards are written against (docs/养成开发计划.md §1.3); it was fixed once, so a card only fills
// in its own directory:
//
//   src/lab/<id>/index.ts     the Shell: small, and it imports nothing at runtime -- all sixteen are in one
//                             chunk, so whatever a shell pulled in would be fetched for every department
//   src/lab/<id>/*.ts         the Rules and what they need: the department's own chunk (`lab.<id>`)
//   src/view/lab/<id>*.ts     its page and its row on the results card, each a chunk of its own
//   src/i18n/lab/<id>/*.ts    its words, one chunk a language (src/i18n/lab.ts)
//
// Types only: importing this costs nothing anywhere.

import type { Save } from '../../meta';
import type { World } from '../../sim/world';
import type { ArmFx } from '../../sim/arms';
import type { WeaponKind } from '../../sim/config';
import type { Perk } from '../../sim/ladder';
import type { RaceIn } from '../../raceOpts';
import type { Purse } from './wallet';

/** The departments and modes, named as their directories are; src/lab/core/registry.ts has the order. */
export type DeptId =
  | 'core'
  | 'lobby'
  | 'archive'
  | 'box'
  | 'mods'
  | 'research'
  | 'sponsor'
  | 'licence'
  | 'gear'
  | 'rally'
  | 'crew'
  | 'trophy'
  | 'market'
  | 'train'
  | 'tower'
  | 'league'
  | 'hunt';

/** Every kind of race that pays out. */
export type RaceKind =
  | 'cup'
  | 'free'
  | 'shift'
  | 'daily'
  | 'event'
  | 'online'
  | 'launch'
  | 'rally'
  | 'tower'
  | 'league'
  | 'hunt';

/**
 * The save as a department sees it: all of it can be read, but cash and the lab's records are not to be
 * assigned to. Money and materials move through src/lab/core/wallet.ts, a department's own record comes from
 * `part` (src/lab/core/state.ts). Anything that takes a `Save` takes this.
 */
export type LabSave = Omit<Save, 'cash' | 'lab'> & { readonly cash: number; readonly lab: Readonly<Save['lab']> };

/** A race that has just been settled: its cash is paid and `save` counts it already. */
export interface Finish {
  readonly kind: RaceKind;
  /** What the race counts for in xp, data and boxes: 1 for a cup race, 0.5 for the others unless the mode
   *  gave `labEnd` its own (src/raceEnd.ts). */
  readonly share: number;
  /** The race as it stood at the flag, to be read only; the player is `w.player`. Null for the dummy launch,
   *  which has no race, and for an online one, where the player is not rider 0. */
  readonly w: World | null;
  /** The player's place, 1 to 8; 0 when there is none (the launch). */
  readonly place: number;
  /** Times the player came off. */
  readonly falls: number;
  /** The cash this race paid before the lab had its say. */
  readonly paid: number;
  /** What the departments' `cash` added to it, already paid. */
  readonly extra: number;
  /** The departments' `data`, summed: permille on top of a race's crash data. */
  readonly data: number;
  /** The game's clock at the flag, ms (src/clock.ts). */
  readonly now: number;
}

/** What weapons add by kind (G17): permille of attack, and the extras of src/sim/arms.ts in its units. */
export type ArmAdds = Partial<Record<WeaponKind, { attack: number; fx: Partial<Record<ArmFx, number>> }>>;

/**
 * What a department adds to the player's numbers. Everything is a permille on top of the neutral 1000 and
 * the departments' are summed, not multiplied (design §3.5): `{ attack: 50 }` is +5%. src/lab/core/build.ts
 * (G03) sums them in registry order, turns the sum into the sim's block and caps it.
 */
export interface Add {
  attack?: number;
  defence?: number;
  wingAttack?: number;
  wingDefence?: number;
  /** Top speed, thousandths of a m/s -- not a permille of the ride's own. */
  top?: number;
  accel?: number;
  steer?: number;
  push?: number;
  chain?: number;
  bowl?: number;
  /** The strength of a ride's or a weapon's perk. */
  knack?: Partial<Record<Perk, number>>;
  /** A second perk; the last department in registry order to name one wins. */
  perk2?: Perk;
  /** Race cash: the lab pays it on every race (src/lab/core/run.ts `settle`). */
  cash?: number;
  /** Crash data: the department that pays data for a race (G07) adds it, from `Finish.data`. */
  data?: number;
  /** Hours the idle income may pile up past its eight -- hours, not permille (G08 reads the sum). */
  idle?: number;
  /** Cards more in a box -- cards, not permille (G05 reads the sum). */
  boxCards?: number;
}

/** With what only the mod bay adds (G17): numbers that go with a weapon, not with the rider. */
export interface Adds extends Add {
  /** The packed weapon's own attack. Power counts it; the race does not, it has `arms`. */
  packed?: number;
  /** Weapons with stars, by kind: attack on top of the player's while it is in hand, and its extras. */
  arms?: ArmAdds;
  /** Which of the crew rides as the hired teammate (G18b, sim/wingman.ts HABITS): a roster number, not a sum. */
  mate?: number;
}

/** An upgrade the player could buy next, for the results card's "three cheapest" row (G03). */
export interface Step {
  /** Unique within the department; `gap_shown` reports it. */
  key: string;
  /** Its name, already in the player's language. The results card has the `core` words and those of the
   *  departments whose rules are in (src/view/lab/rows.ts fetches both), so either will do. */
  name: () => string;
  cost: Purse;
  /** What the player's numbers gain over now. */
  add: Adds;
  /** Whether it can be bought at all today but for its cost (class, level, a queue). */
  open: boolean;
}

/** A department's rules, from its own chunk. All of it reads and writes its own part of the save
 *  (src/lab/core/state.ts `part`), and moves money and materials through src/lab/core/wallet.ts only. */
export interface Rules {
  /** Whether it is open to this save, for a department that opens by something other than races run (a level, a
   *  class) and so has no place in `DEPT_AT` (src/opens.ts). Pure. A department that is not open is not
   *  settled, adds nothing, and is shown nowhere. */
  open?(save: LabSave, now: number): boolean;
  /**
   * The save has no part for this department yet: fill `part(save, id)` (an empty object by now) and pay for
   * the `races` run before the lab existed, at half the rule a race pays under today. 0 for a career that
   * began after it. Called once ever, before anything else here. The caller stores the save.
   */
  first?(save: LabSave, races: number): void;
  /** Settle a race, in registry order. What it returns is handed to the department's row. */
  settle?(save: LabSave, f: Finish): unknown;
  /** What it adds to the player's numbers now. A pure function of the save and the time. */
  add?(save: LabSave, now: number, race?: RaceIn): Adds;
  /** What can be bought next, cheapest first; three are plenty. Pure. */
  next?(save: LabSave, now: number): Step[];
  /** The red dot: how many things are there to take for nothing, or upgrades with all they cost in hand (0: none).
   *  §3.3.213: this and nothing else. That a way to race is open, or its week new, is no dot; nor is one more of the
   *  gear store's 400 small levels, which nearly always is to be had. Pure, never stored. */
  dot?(save: LabSave, now: number): number;
  /** The dummy's level, for telemetry (§3.3.219): the archive's to say. */
  level?(save: LabSave): number;
}

/** What a page is opened with. */
export interface Host {
  /** The element pages are laid over (src/view/subpage.ts `openPage` takes it). */
  app: HTMLElement;
  save: LabSave;
  /** The save has changed: it is stored, and what stands behind the page is drawn again. */
  changed(): void;
  /** Open another department's page. */
  go(id: DeptId): void;
}

export interface PageModule {
  open(host: Host): void;
}

/** What a results-card row is drawn with. */
export interface RowCtx {
  save: LabSave;
  finish: Finish;
  /** What the department's `settle` returned for this race. */
  note: unknown;
  /** The save has changed (a box opened, an ad watched): store it. */
  changed(): void;
}

export interface RowModule {
  /**
   * The row, or null when this race has nothing to say. The card is drawn again after a doubled prize or a
   * garage purchase, and `row` with it: it must give the same answer twice and pay nothing by itself.
   */
  row(c: RowCtx): HTMLElement | null;
}

/** A line of its own at the top of the lobby (what has piled up, what is on the shelf). */
export interface StripModule {
  /** Null: nothing to show now. Drawn again whenever the lobby is; pays nothing by itself. */
  strip(host: Host): HTMLElement | null;
}

/** The sign in front of a department the first time its door is opened. The lobby's (src/view/lab/signPage.ts). */
export interface SignModule {
  sign(app: HTMLElement, id: DeptId, enter: () => void): void;
}

/** A department as the registry holds it. */
export interface Shell {
  readonly id: DeptId;
  readonly rules?: () => Promise<{ readonly rules: Rules }>;
  readonly page?: () => Promise<PageModule>;
  readonly row?: () => Promise<RowModule>;
  readonly strip?: () => Promise<StripModule>;
  readonly sign?: () => Promise<SignModule>;
}
