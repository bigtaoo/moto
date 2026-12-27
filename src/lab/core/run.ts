// G01: what the lab does as a whole -- settle a race, open a page's rules, collect the numbers -- by asking
// each department in registry order. Chunk `lab`, fetched at every race start (src/app/overScreens.ts
// `prefetch`) so it is there at the flag; the departments' own rules come with it, one chunk for all.
//
// Departments do not stand or fall together: a chunk that does not come, or one that throws, leaves its own
// department out of this race and the others are settled as ever.

import type { Save } from '../../meta';
import { storeSave } from '../../meta';
import { cold, load } from '../../lazy';
import type { World } from '../../sim/world';
import type { Adds, DeptId, Finish, RaceKind, Rules, Shell, Step } from './dept';
import { gameNow } from '../../clock';
import type { LabBlock, RaceIn } from '../../raceOpts';
import { blockOf, total, type Total } from './build';
import { doorsOf } from './doors';
import { keepOwned } from './owned';
import { fieldsOf, FieldsSaid, startOf } from './fields';
import { SHELLS } from './registry';
import { coreOf, hasPart, part } from './state';
import { give } from './wallet';
import { DEPT_AT } from '../../opens';
import { deptOn } from '../../remote';
import { spare } from '../../i18n/late';
import { SPARE } from '../../i18n/late/spare';

Object.assign(spare, SPARE);

/** A race as the lab settled it: what each department had to say, in registry order. */
export interface Settled {
  save: Save;
  finish: Finish;
  notes: { shell: Shell; note: unknown }[];
  /** A row changed the save: store it (the view never does so itself, src/layers.test.ts). */
  changed: () => void;
  /** X02: a department that is open had no rules here: the race paid its base, without that one's part. */
  base?: boolean;
}

/** X02: a race with none of the lab's code in (src/raceEnd.ts `labEnd`). */
export interface Unpaid {
  base: true;
  notes: [];
}
export type LabEnd = Settled | Unpaid;

/** A race as its own settlement hands it over (src/raceEnd.ts `labEnd`). */
export interface Ended {
  /** Null: the launch, or an online race. */
  w: World | null;
  /** Times the player came off. */
  falls: number;
  /** What the race paid. */
  paid: number;
  /** Left out: the world's player's, 0 without a world. */
  place?: number;
  /** Left out: `shareOf` the kind. */
  share?: number;
}

/** What a race counts for in xp and data: a cup race whole, everything else half (design §2, §5), which the boxes
 *  take as six tenths (src/lab/box/table.ts `SIDE_RACE`). A shot
 *  of the launch ramp is over in twenty seconds and is no race: at a half it would pay four times the cup's
 *  xp a minute. */
export const shareOf = (kind: RaceKind): number => (kind === 'cup' ? 1 : kind === 'launch' ? 0.1 : 0.5);

/** An error in one department must be reported and must not stop the others: out of the way it goes to the
 *  window's own handler, which sends `error_report {js_error}` (src/errorReport.ts). */
const report = (e: unknown): void =>
  queueMicrotask(() => {
    throw e;
  });

export class Lab {
  readonly rules = new Map<DeptId, Rules>();
  private readonly built: readonly Shell[];

  constructor(
    shells: readonly Shell[],
    private readonly fail: (e: unknown) => void = report,
  ) {
    // the shared part and the lobby have nothing to settle, add or say on their own
    this.built = shells.some((s) => s.id !== 'core' && s.id !== 'lobby') ? shells : [];
  }

  /** Whether there is any department. */
  get any(): boolean {
    return this.built.length > 0;
  }

  /** A department in the list, or null. */
  shell(id: DeptId): Shell | null {
    return this.built.find((s) => s.id === id) ?? null;
  }

  /** Whether `id` is open to this save: by the races run (`DEPT_AT`), or by its own rule. */
  open(save: Save, id: DeptId, now: number): boolean {
    const s = this.shell(id);
    if (!s) return false;
    const at = DEPT_AT[id];
    if (at !== undefined) return save.races >= at;
    const r = this.rules.get(id);
    if (!r) return !s.rules;
    return r.open ? (this.guard(() => r.open?.(save, now)) ?? false) : true;
  }

  /** The departments with a page of their own that are open, in registry order: the lobby's plates. */
  doors(save: Save, now: number): Shell[] {
    return this.built.filter((s) => s.page && deptOn(s.id) && this.open(save, s.id, now));
  }

  /** Fetch the rules of every department, quietly: one chunk (§3.3.216, vite.config.ts `labRules`), so one failure
   *  and one rest after it (src/lazy.ts), which a tap or a race's pay (`ask`) does not sit out. What failed
   *  is asked for again the next time. Never rejects. */
  async preload(ask = false): Promise<void> {
    if (this.whole) return;
    if (ask) cold.delete('labRules');
    await load('labRules', this.fetch, { loud: false });
  }

  /** Each department's rules count as they come, also when another's do not. */
  private readonly fetch = async (): Promise<void> => {
    const got = await Promise.allSettled(
      this.built.map(async (s) => {
        if (s.rules && !this.rules.has(s.id)) this.rules.set(s.id, (await s.rules()).rules);
      }),
    );
    for (const g of got) if (g.status === 'rejected') throw g.reason;
  };

  /** Whether the rules of every department that is built are in. */
  get whole(): boolean {
    return this.built.every((s) => this.has(s.id));
  }

  /** Whether what `id` needs to be used is here; one without rules needs nothing. */
  has(id: DeptId): boolean {
    return !this.shell(id)?.rules || this.rules.has(id);
  }

  /** The departments that are open and whose rules are in, in registry order. */
  private *in(save: Save, now: number): Generator<[DeptId, Rules]> {
    for (const s of this.built) {
      const r = this.rules.get(s.id);
      if (r && this.open(save, s.id, now)) yield [s.id, r];
    }
  }

  private guard<T>(f: () => T): T | undefined {
    try {
      return f();
    } catch (e) {
      this.fail(e);
      return undefined;
    }
  }

  /** Give each department that finds no part of its own its first one, with the pay for the races run before
   *  the lab (`Rules.first`). True: the save has changed. */
  enter(save: Save, now: number): boolean {
    let changed = keepOwned(save); // §3.3.257: what r65 dropped comes back before anything counts it
    for (const [id, r] of this.in(save, now)) {
      if (id === 'core' || !r.first || hasPart(save, id)) continue;
      changed = true;
      part(save, id); // before the pay, so that one that throws half way is not paid again at the next race
      this.guard(() => r.first?.(save, coreOf(save).played));
    }
    return changed;
  }

  /** Settle a race: null when no department is built. The caller stores the save (src/raceEnd.ts `raceOver`). */
  async settle(save: Save, kind: RaceKind, e: Ended, now: number): Promise<Settled | null> {
    if (!this.any) return null;
    await this.preload(true);
    this.enter(save, now);
    // as the player raced: before this race's levels and boxes add to it
    const sum = this.sum(save, now);
    const extra = Math.floor((Math.max(0, e.paid) * Math.max(0, sum.cash)) / 1000);
    if (extra) give(save, { cash: extra }, 'core.bonus');
    const finish: Finish = {
      kind,
      now,
      ...e,
      place: e.place ?? e.w?.player.place ?? 0,
      share: e.share ?? shareOf(kind),
      extra,
      data: Math.max(0, sum.data),
    };
    const notes: Settled['notes'] = [];
    for (const shell of this.built) {
      if (!this.open(save, shell.id, now)) continue;
      const r = this.rules.get(shell.id);
      if (r) notes.push({ shell, note: this.guard(() => r.settle?.(save, finish)) });
      else if (!shell.rules) notes.push({ shell, note: undefined }); // nothing to settle, but it may have a row
    }
    const base = this.built.some((s) => this.open(save, s.id, now) && !this.has(s.id));
    return { save, finish, notes, changed: () => storeSave(save), ...(base && { base }) };
  }

  /** What each department adds to the player's numbers now, in registry order (G03 sums them). */
  adds(save: Save, now: number, race?: RaceIn): { id: DeptId; add: Adds }[] {
    return [...this.in(save, now)].flatMap(([id, r]) => {
      const add = this.guard(() => r.add?.(save, now, race));
      return add ? [{ id, add }] : [];
    });
  }

  /** All of that summed: the idle hours, the cards in a box, the cash and data bonus. */
  sum(save: Save, now: number): Total {
    return total(this.adds(save, now).map((a) => a.add));
  }

  /** What each department has for sale next (G03's three cheapest). */
  steps(save: Save, now: number): { id: DeptId; step: Step }[] {
    return [...this.in(save, now)].flatMap(([id, r]) =>
      (this.guard(() => r.next?.(save, now)) ?? []).map((step) => ({ id, step })),
    );
  }

  /** The red dot of department `id`: how many things wait there. */
  dot(save: Save, id: DeptId, now: number): number {
    if (!this.open(save, id, now)) return 0;
    return this.guard(() => this.rules.get(id)?.dot?.(save, now)) ?? 0;
  }

  /** The save has changed in a department's hands: store it, and draw what stands behind it again. */
  stored(save: Save, redraw: () => void): void {
    storeSave(save);
    redraw();
  }

  /** The marks of the way into the lobby (src/view/titleCard.ts), which are those of the plates in it (`marks`,
   *  src/view/lab/lobbyNext.ts): a ring for a door not been through yet, a dot for something behind a known one.
   *  Fetches the rules first. */
  async waiting(save: Save, now: number): Promise<('fresh' | 'has')[]> {
    await this.preload();
    // looking must not make a part of the save: `enter` takes one that is there for a department already paid its first,
    // and a career from before the lab lost its back pay to this dot
    const seen = hasPart(save, 'lobby') ? doorsOf(save).seen : [];
    const open = this.doors(save, now).map((s) => s.id);
    const all: ('fresh' | 'has')[] = [];
    if (open.some((id) => !seen.includes(id))) all.push('fresh');
    if (open.some((id) => seen.includes(id) && this.dot(save, id, now) > 0)) all.push('has');
    return all;
  }
}

/** The game's lab. */
export const lab = new Lab(SHELLS);

/** What the game's next career race is given (src/raceOpts.ts `labHook`). */
export const block = (save: Save, tier: number, race?: RaceIn): LabBlock | null =>
  blockOf(lab, save, tier, gameNow(), race);

/** What it says of the player on every telemetry event (`labHook.fields`). */
const said = new FieldsSaid();
export const fields = (save: Save, start = false) =>
  start ? startOf(lab, save) : said.of(() => fieldsOf(lab, save, gameNow()), save);
