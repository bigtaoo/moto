// What stands over a screen and takes its frame while it is up: the garage (and its show stand), launch mode,
// the race's best moment played again, the podium. Which one is up is GameFlow's `over` (src/gameFlow.ts);
// this file opens and closes them. Out of director.ts in T02 (§3.3.118), where they were four nullable
// fields that said the same thing between them.

import type { Stage } from '../view/stage';
import type { Hud } from '../view/hud';
import { openGarage } from '../view/garageOpen';
import { MOTION } from '../view/motion';
import type { World } from '../sim/world';
import type { Replay } from '../sim/replay';
import { HATS, BACKS } from '../shop';
import type { RaceRun } from './race';
import type { GameFlow, Over } from '../gameFlow';
import type { Save } from '../meta';
import type { shopActions } from '../shopping';
import * as funnel from '../funnel';
import { cold, load } from '../lazy';
import { tl, withLate } from '../i18n/late';
import { LAB_FROM, labHook } from '../raceOpts';
import type { Showcase } from '../view/showcase';
import { loadNote, noteOff } from '../view/loadNote';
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
const fetchLab = async () => {
  const m = await load('lab', () => import('../lab/core/run'), { loud: false });
  if (!m) return;
  await m.lab.preload();
  // G03: and the race takes the player's numbers from it from now on. §3.3.209: once all of them are in, so
  // the hook being there is the same as the rules being in; a department that failed is asked for next time
  if (m.lab.whole) Object.assign(labHook, { block: m.block, fields: m.fields });
};
/** The one fetch under way, whoever asked for it first. */
let coming: Promise<void> | null = null;
const lab = (): Promise<void> => {
  coming ??= fetchLab().finally(() => {
    coming = null;
  });
  return coming;
};
/** §3.3.209: how long a race start waits for them, ms. Past it a class-D race is a bare one
 *  (src/raceOpts.ts), and one above class D does not start (`short`). */
const RULES_WAIT = 4000;
/** The fetch a start has already waited its fill for: a stalled one is not waited for at every race. */
let stalled: Promise<void> | null = null;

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

  constructor(private readonly c: OverCtx) {
    labHook.go = this.onward;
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
    if (this.c.save().races >= LAB_FROM - 1) void lab();
    noteOff();
  }

  /** G03: the race behind the title is ridden with what the lab has built, so its rules come early for a career
   *  they count in. After the first load's `game_ready` (src/app/boot.ts), which a chunk must not hold up. */
  lab(): void {
    if (this.c.save().races >= LAB_FROM) setTimeout(() => void lab(), 200);
  }

  /** §3.3.209: what a race the lab counts in has to wait for before it is built; null when there is nothing. */
  rules(): Promise<void> | null {
    const save = this.c.save();
    if (labHook.block || save.races < LAB_FROM) return null;
    // §3.3.216: above class D there is no race without them (`short`), so each start asks anew and waits its fill
    const must = classOf(save) > 0;
    if (must) cold.clear();
    const p = lab();
    if (p === stalled && !must) return null;
    const late = new Promise<void>((done) => {
      setTimeout(() => {
        stalled = p;
        done();
      }, RULES_WAIT);
    });
    return Promise.race([p, late]);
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

  /** The garage over the card that asked for it, and the stop before a race (src/view/garageOpen.ts). */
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
      openGarage(g, this.c.save(), { ...acts, licence }, shut, from, screen);
    });
  }

  private leaveGarage(): void {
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

  /** G10: the licence office is done with the player: from wherever it was opened to the title card of the
   *  career as it now is, or on into its next race. */
  private readonly onward = (ride: boolean): void => {
    const { flow, hud, app, titleEl } = this.c;
    for (const p of app.querySelectorAll('.subpage')) p.remove();
    if (flow.over === 'garage') {
      this.leaveGarage();
      hud.garage?.hide();
      funnel.setScreen('title');
    }
    if (flow.screen !== 'title') {
      hud.results.hide();
      this.c.home();
    } else {
      this.c.race().build(this.c.save());
      titleEl.classList.remove('hidden');
      this.c.showTitle();
    }
    if (ride) this.c.start();
  };

  /** The race's best moment played again before the results, if its chunk is in; `after` either way. */
  replay(rec: Replay, after: () => void): void {
    const race = this.c.race();
    const w = race.world;
    void highlight().then((m) => {
      // fetched at the start, so this is a tick later; a race left meanwhile, or no chunk, skips it
      if (this.c.race() !== race || this.c.flow.screen !== 'results') return;
      if (!m) return after();
      const cine = new m.Highlight(rec, race.moments.tick, race.view, this.c.hud, (skipped) => {
        this.drop('replay');
        race.view.cine = 0;
        race.view.rebind(w);
        funnel.event('highlight', { skipped });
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
      const save = this.c.save();
      const p = new m.Podium(
        this.c.stage(),
        this.c.race().view,
        w,
        HATS[save.hat.cur],
        BACKS[save.back.cur],
        this.c.hud,
        () => {
          this.drop('podium');
          show();
        },
      );
      if (!this.put('podium', p)) show();
    });
  }

  /** Launch mode over the title card, once its chunk is in. */
  openLaunch(): void {
    if (this.c.flow.over === 'launch') return;
    this.lazy(
      'launch',
      withLate(() => import('./launchMode')),
      this.onTitle,
      ({ LaunchMode }) => {
        const m = new LaunchMode(this.c.stage(), this.c.race().view.group, this.c.save(), this.c.app, () => {
          this.drop('launch');
          this.c.showTitle();
        });
        this.put('launch', m);
      },
    );
  }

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
    this.loading = true;
    void load(what, withLate(chunk)).then((m) => {
      this.loading = false;
      if (m && still()) open(m);
    });
  }
}
