// What stands over a screen and takes its frame while it is up: the garage (and its show stand), launch mode,
// the race's best moment played again, the podium. Which one is up is GameFlow's `over` (src/gameFlow.ts);
// this file opens and closes them. Out of director.ts in T02 (§3.3.118), where they were four nullable
// fields that said the same thing between them.

import type { Stage } from '../view/stage';
import type { Hud } from '../view/hud';
import { MOTION } from '../view/motion';
import type { World } from '../sim/world';
import type { Replay } from '../sim/replay';
import type { RaceRun } from './race';
import type { GameFlow, Over } from '../gameFlow';
import type { Save } from '../meta';
import type { shopActions } from '../shopping';
import { cold, load, renew } from '../lazy';
import { tl, withLate } from '../i18n/late';
import { LAB_FROM, labHook } from '../raceOpts';
import type { Showcase } from '../view/showcase';
import { loadNote, noteOff } from '../view/loadNote';
import type { LabEnd } from '../lab/core/run';
import { classOf } from '../lab/core/price';

/** The extras: a chunk that fails leaves the player without them, quietly (the garage without its stand,
 *  the results without the podium or the replay), so their failures are reported but never shown. */
const showcase = () => load('showcase', () => import('../view/showcase'), { loud: false });
const podium = () =>
  load(
    'podium',
    withLate(() => import('../view/podium')),
    { loud: false },
  );
/** Fetched while racing (12-10, to keep the first screen in budget). */
const highlight = () =>
  load(
    'highlight',
    withLate(() => import('../view/highlight')),
    { loud: false },
  );

/** G01: the crash lab's rules, there by the flag (src/raceEnd.ts `labEnd`). */
const lab = async (ask = false): Promise<void> => {
  if (ask) cold.clear();
  const m = await load('lab', () => import('../lab/core/run'), { loud: false });
  if (!m) return;
  await m.lab.preload(ask);
  // G03: and the race takes the player's numbers from it from now on. §3.3.209: once all of them are in, so
  // the hook being there is the same as the rules being in; a department that failed is asked for next time
  if (m.lab.whole) Object.assign(labHook, { block: m.block, fields: m.fields });
};
/** §3.3.209: how long a race start waits for them, ms. Past it a class-D race is a bare one
 *  (src/raceOpts.ts), and one above class D does not start (`short`). */
const RULES_WAIT = 4000;
/** X02: a start has waited its fill in vain, and nothing has come since: the next asks on a new request (`renew`), and
 *  only one that cannot do without waits for it again, twice as long, so that a slow line gets there. */
let stalled = false;

/** What the over-screens need from the Director. */
export interface OverCtx {
  flow: GameFlow;
  hud: Hud;
  app: HTMLElement;
  titleEl: HTMLElement;
  stage: () => Stage;
  save: () => Save;
  race: () => RaceRun;
  showTitle: () => void;
  home: () => void;
  start: () => void;
}

export class OverScreens {
  /** The one that is up, as its frame; read only while the flow says something is over the screen. */
  private up: { frame(dt: number): void } | null = null;
  /** The garage's show stand, up while the garage is (S09). */
  private stand: Showcase | null = null;
  /** A picker's or launch mode's chunk is on its way (S03: they and the garage load on first use). */
  private loading = false;

  constructor(readonly c: OverCtx) {
    labHook.over = this;
  }

  /** Run the frame of whatever is over the screen. False: nothing is (or it has nothing to draw). */
  frame(dt: number): boolean {
    const up = this.c.flow.over ? this.up : null;
    if (!up) return false;
    up.frame(dt);
    return true;
  }

  /** Fetch what the end of a race may want, at every race start: a failure here is reported, never shown,
   *  and the next race start tries again. Item 6 of T02: the pit's settlement (src/career.ts `hooks.pit`)
   *  is registered by the garage chunk, so a race whose garage never came would be settled without it. */
  prefetch(): void {
    const { hud } = this.c;
    void hud.loadGarage(false);
    void hud.results.preload();
    void hud.menu.preload();
    void showcase();
    void podium();
    void highlight();
    // §3.3.216: from the race whose end opens the lab (its box, the doors on the card), not from a new player's first
    // X02: or in the background of the race that opens it, race 2 (src/raceEnd.ts `labCounts`)
    if (!labHook.block && this.c.save().races >= 1) void lab();
    noteOff();
  }

  /** G03: the race behind the title is ridden with what the lab has built, so its rules come early for a career
   *  they count in. After the first load's `game_ready` (src/app/boot.ts), which a chunk must not hold up. */
  lab(): void {
    if (this.c.save().races >= LAB_FROM) setTimeout(() => void lab(), 200);
  }

  /** §3.3.209: what a race has to wait for before it is built; null when there is nothing. X02: every kind of race
   *  the lab settles comes through here, also one its numbers do not count in (`side`): without the rules it would pay
   *  its base only. Races 2 and 3, which only the crate bay settles, do not wait: they have the race to fetch in. */
  rules(side = false): Promise<void> | null {
    const save = this.c.save();
    if (labHook.block || save.races < LAB_FROM) return null;
    // §3.3.216: above class D there is no race without them (`short`), so each start asks anew and waits its fill
    const must = !side && classOf(save) > 0;
    const again = stalled;
    if (again) renew();
    const p = lab(must || again);
    if (again && !must) return null;
    return new Promise((done) => {
      const timer = setTimeout(
        () => {
          stalled = true;
          done();
        },
        again ? 2 * RULES_WAIT : RULES_WAIT,
      );
      void p.then(() => {
        clearTimeout(timer);
        done();
      });
    });
  }

  /** §3.3.216: the rules did not come, and the player's class is above D: a race without them is class D's road for
   *  class D's pay. True: it must not start, and a line says why, with a button that asks `again`. */
  short(again: () => void): boolean {
    const save = this.c.save();
    if (labHook.block || save.races < LAB_FROM || !classOf(save)) return false;
    loadNote(again, tl('labShort'));
    return true;
  }

  private put(o: Over, up: { frame(dt: number): void } | null): boolean {
    if (!this.c.flow.enter(o)) return false;
    this.up = up;
    return true;
  }

  private drop(o: Over): void {
    if (this.c.flow.over === o) this.up = null;
    this.c.flow.leave(o);
  }

  /** The garage over the card that asked for it, and the stop before a race (src/view/garageShow.ts). */
  garage(acts: ReturnType<typeof shopActions>, back: () => void, from: 'results' | 'title' | 'stop'): void {
    const { flow, hud } = this.c;
    const screen = flow.screen;
    // a chunk that failed to load leaves the player where they were rather than on a dead button
    void Promise.all([hud.loadGarage(), showcase()]).then(([g, sc]) => {
      const el = document.getElementById('garage');
      this.stand?.close();
      this.stand = sc && el ? new sc.Showcase(this.c.stage(), this.c.race().view.group, this.c.save(), el) : null;
      this.drop('garage'); // opened again over itself: the new one stands
      if (!g || !this.put('garage', this.stand)) return back();
      const shut = () => {
        this.leaveGarage();
        back();
      };
      const licence = () =>
        this.licence(
          () => flow.over === 'garage',
          () => g.redraw(),
        );
      g.enter(this.c.save(), { ...acts, licence }, shut, from, screen);
    });
  }

  leaveGarage(): void {
    this.stand?.close();
    this.stand = null;
    this.drop('garage');
  }

  /** G10: the licence office, over the title card or the garage; `redraw` what it stands on. */
  licence(still: () => boolean, redraw: () => void): void {
    this.lazy(
      'lab',
      () => import('../lab/core/open'),
      still,
      (m) => void m.openDept('licence', this.c.save(), this.c.app, redraw),
    );
  }

  /** The race's best moment played again before the results, if its chunk is in; `after` either way. */
  replay(rec: Replay, after: () => void): void {
    const race = this.c.race();
    void highlight().then((m) => {
      // fetched at the start, so this is a tick later; a race left meanwhile, or no chunk, skips it
      if (this.c.race() !== race || this.c.flow.screen !== 'results') return;
      if (!m) return after();
      const cine = new m.Highlight(rec, race, this.c.hud, () => {
        this.drop('replay');
        after();
      });
      if (!this.put('replay', cine)) after();
    });
  }

  /** A top-three cup finish stands on the podium first (S09), and a miss gets its short beat in front of it
   *  (T10); neither for a calm player. The bot gets them too, so the smoke test walks through them. */
  celebrate(w: World, place: number, show: () => void): void {
    if (MOTION.calm || place < 1) return show();
    void podium().then((m) => {
      if (this.c.flow.screen !== 'results') return;
      if (!m) return show();
      const p = new m.Podium(this.c.stage(), this.c.race().view, w, this.c.save(), this.c.hud, () => {
        this.drop('podium');
        show();
      });
      if (!this.put('podium', p)) show();
    });
  }

  /** Launch mode over the title card, once its chunk is in. */
  openLaunch(): void {
    this.lazy(
      'launch',
      withLate(() => import('./launchMode')),
      this.onTitle,
      ({ LaunchMode }) => {
        const home = () => {
          this.drop('launch');
          this.c.showTitle();
        };
        const m = new LaunchMode(
          this.c.stage(),
          this.c.race().view.group,
          this.c.save(),
          this.c.app,
          home,
          this.unpaid,
        );
        this.put('launch', m);
      },
    );
  }

  /** X02: a launch or a race online whose card has no place for it: told at the foot that it paid its base only. */
  readonly unpaid = (e: LabEnd | null): void => {
    if (e?.base) loadNote(undefined, tl('labBase'));
  };

  /** The title card is up with nothing over it: what a picker that was waiting on its chunk asks before it opens. */
  readonly onTitle = (): boolean =>
    this.c.flow.screen === 'title' && this.c.flow.over === null && !this.c.titleEl.classList.contains('hidden');

  /**
   * A screen that loads on first use (S03). One at a time: a second tap while a chunk is on its way does
   * nothing, so two pickers can't stack. `still` is asked once it lands, so a race started in the meantime
   * (Enter, the shift tile) doesn't get a picker on top of it. A chunk that fails twice is told on screen
   * (src/lazy.ts) and leaves the player where they were; the next tap tries again.
   */
  lazy<M>(what: string, chunk: () => Promise<M>, still: () => boolean, open: (m: M) => void): void {
    if (this.loading) return;
    void this.rules(true); // X02: what a launch or a race online pays is the lab's to settle too (`unpaid`)
    this.loading = true;
    void load(what, withLate(chunk)).then((m) => {
      this.loading = false;
      if (m && still()) open(m);
    });
  }
}
