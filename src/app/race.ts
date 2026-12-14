// One race's objects -- the world, its view, the recorder and the best moment for the highlight -- and the
// tick that feeds the world the player's input and hands its events out. Lifted out of main.ts in S02.
//
// src/app/ is the layer that wires the flow (src/*.ts) to the view (src/view/): the only code, with
// main.ts, that reaches into both. src/layers.test.ts keeps the flow layer out of the view.

import { World } from '../sim/world';
import * as C from '../sim/config';
import { botInput } from '../sim/bot';
import { Recorder } from '../sim/replay';
import { BOSS } from '../sim/fun';
import { RaceView } from '../view/scene';
import { rivals } from '../view/rivalsLoad';
import type { Talk } from '../view/talk';
import type { Stage } from '../view/stage';
import type { Controls } from '../view/input';
import type { Hud } from '../view/hud';
import { react } from '../view/react';
import { sfx } from '../view/audio';
import { Moments } from '../moments';
import { Loop, newFeel, type Feel } from '../loop';
import { raceOpts } from '../raceOpts';
import { PAINTS, HATS, BACKS } from '../shop';
import { cupRaces, riderName } from '../cup';
import { REVENGE_PAY } from '../feud';
import { usedControl, type SlapCoach, type StartCoach } from '../coach';
import { t, money } from '../i18n';
import { stageLabel } from '../names';
import * as funnel from '../funnel';
import type { GameFlow } from '../gameFlow';
import type { Save } from '../meta';
import type { WorldOpts } from '../sim/types';
import { load } from '../lazy';
import { isOpen } from '../opens';

/** S15: a ghost riding beside the race (src/app/ghostRun.ts, a chunk of its own, which fills `ghostHook` in). */
export interface GhostRide {
  tick(w: World): void;
  frame(dt: number, alpha: number): void;
  dispose(): void;
}
export const ghostHook: {
  /** A free race on the road its ghost (or a friend's dare) was set on: the seed, before the world is made. */
  road?: (opts: WorldOpts) => void;
  make?: (run: RaceRun, opts: WorldOpts, daily: boolean) => GhostRide | null;
  keep?: (run: RaceRun, daily: boolean) => void;
} = {};

/** What a race is run with. */
export interface RaceParts {
  stage: () => Stage;
  hud: Hud;
  controls: Controls;
  flow: GameFlow;
  /** The first slap and the first steer, taught by force (src/coach.ts). */
  coach: SlapCoach;
  startCoach: StartCoach;
  bot: boolean;
  /** ?len=: a shorter (or longer) race, for testing. */
  len?: number;
  /** The world says the race is over. */
  over: () => void;
}

export class RaceRun {
  world!: World;
  view!: RaceView;
  recorder!: Recorder;
  moments = new Moments();
  /** Hitstop, slow motion and the grudge call-outs, which the events set (src/view/react.ts). */
  feel: Feel = newFeel();
  readonly loop: Loop;
  /** Times the player came off this race (for the daily "without falling off"). */
  falls = 0;
  ghost: GhostRide | null = null;
  private atkBuffer = 0;
  private lastCount = -1;
  /** What the rivals say this race (§3.3.108), once their chunk is here. */
  private talk: Talk | null = null;

  constructor(
    private readonly p: RaceParts,
    now: number,
  ) {
    this.loop = new Loop(now);
  }

  /** A new race, from the save and the kind of race the flow has lined up. */
  build(save: Save): void {
    const { hud, controls, flow, bot } = this.p;
    this.ghost?.dispose();
    this.view?.dispose();
    const opts = raceOpts(save, flow.lineUp(this.p.len));
    const side = !bot && (flow.free !== null || !!flow.daily);
    if (side && flow.free) ghostHook.road?.(opts);
    this.world = new World(opts);
    this.recorder = new Recorder(opts);
    this.moments = new Moments();
    const paint = PAINTS[save.paint.cur];
    // a cup race's place in the cup picks its time of day (T09); a free, daily or chase race goes by its seed
    const slot = flow.free || flow.daily || flow.chase ? -1 : save.cup.race;
    this.view = new RaceView(
      this.p.stage(),
      this.world,
      opts.seed,
      paint,
      HATS[save.hat.cur],
      BACKS[save.back.cur],
      slot,
    );
    // S13: the entrance rental is for a cup race; save.pit is read bare so the pit's rules stay off this screen
    this.view.entrance = !flow.chase && !flow.free && !flow.daily && save.pit.intro === true;
    this.view.rookie = save.races === 0; // T10: the short opener
    this.ghost = side ? (ghostHook.make?.(this, opts, !!flow.daily) ?? null) : null;
    if (isOpen(save, 'free')) void load('ghostRun', () => import('./ghostRun'), { loud: false }); // there for the first free or daily race
    hud.setup(this.world, paint.body);
    const lazy = rivals();
    this.talk = lazy ? new lazy.talk.Talk(hud.tags, this.world) : null;
    hud.results.hide();
    this.intro(save);
    controls.reset();
    this.p.startCoach.arm(!bot && save.races === 0);
    this.loop.reset();
    this.feel = newFeel(save.life.kos === 0);
    this.atkBuffer = 0;
    this.p.coach.arm(!bot && !flow.chase && save.races === 0); // 3.3.65: on every device, not only `pointer: fine` ones
    this.lastCount = -1;
    this.falls = 0;
  }

  /** The division pill and the nemesis card, over the countdown. */
  intro(save: Save): void {
    const w = this.world;
    const { free, daily } = this.p.flow;
    const nem = w.chase || free || daily ? null : save.feud.nemesis;
    // the daily's twist is the day's, and it pays no purse: "this week · prize ×1.25" would be two lies
    // T11: an event run is a free race with no stake, and its twist pays nothing extra: the event's name and its twist
    const ev = free?.ev;
    const extra = ev
      ? w.mutator
        ? t(`mut_${w.mutator}`)
        : ''
      : daily
        ? w.mutator
          ? t('dRaceMut', { name: t(`mut_${w.mutator}`) })
          : ''
        : w.mutator
          ? t('mutPill', { name: t(`mut_${w.mutator}`) })
          : w.boss >= 0
            ? `${t('bossPill', { n: Math.round(BOSS.pay * w.div.prize) })} · ${t('x2pts')}`
            : '';
    // a free race is nobody's cup: the stage's name and the stake, not "race 1 of 4" (3.3.69)
    const league = w.chase
      ? t('shiftPill')
      : ev
        ? `${stageLabel(w.div, w.divIndex)}${ev.name ? ` · ${ev.name}` : ''}`
        : daily
          ? `${stageLabel(w.div, w.divIndex)} · ${t('dRace')}`
          : free
            ? `${stageLabel(w.div, w.divIndex)} · ${t('freeStake')} ${money(free.stake)}`
            : t('pill', { div: stageLabel(w.div, w.divIndex), n: save.cup.race + 1, m: cupRaces(save.cup) });
    this.p.hud.setLeague(league, extra);
    this.p.hud.setNemesis(nem, nem ? riderName(nem.id) : '', Math.round(REVENGE_PAY * w.div.prize));
  }

  /** One 30 Hz tick: the input in, the world stepped, its events out. */
  tick(): void {
    const { hud, controls, flow, bot } = this.p;
    const inp = this.world.input;
    if (flow.screen === 'race' && bot) {
      botInput(this.world, 0.8);
    } else if (flow.screen === 'race') {
      inp.targetX = controls.targetX;
      inp.steer = controls.steer;
      if (controls.steer !== 0 || controls.targetX !== null) {
        usedControl('steer');
        funnel.tutorialStep('steer');
      }
      inp.brake = controls.brake;
      if (controls.attack) {
        this.atkBuffer = 8;
        controls.attack = false;
      }
      inp.attack = this.atkBuffer > 0;
      inp.charge = controls.charge;
      inp.taunt = controls.taunt;
      controls.taunt = false;
    } else {
      inp.targetX = null; // a finger left on the screen when the race ended must not steer the results away
      inp.steer = 0;
      inp.brake = false;
      inp.attack = false;
      inp.charge = false;
    }
    // whole centimetres (S15): a ghost's rows pack to the very number the world was fed (src/ghostCode.ts)
    if (inp.targetX !== null) inp.targetX = Math.round(inp.targetX * 100) / 100 + 0; // + 0: never -0
    this.recorder.capture(this.world);
    this.world.step();
    this.ghost?.tick(this.world);
    let swung = false;
    let over = false;
    // taken off the world before any is handled: one that throws must not leave the rest, the race's end
    // above all, to be handled again on every tick after
    for (const e of this.world.events.splice(0)) {
      if (e.type === 'swing' && e.rider === 0) {
        swung = true;
        usedControl('slap');
        funnel.tutorialStep('slap');
        this.p.coach.swung();
      }
      if (e.type === 'hit' && e.from === 0) funnel.tutorialStep('hit');
      if (e.type === 'crash' && e.rider === 0) this.falls++;
      if (flow.screen === 'race') this.moments.note(e, this.world);
      this.talk?.note(e);
      this.view.gear?.note(e);
      if (e.type === 'over') over = true;
      else
        try {
          react(e, this.world, this.view, hud, this.feel);
        } catch (err) {
          setTimeout(() => {
            throw err;
          });
        } // reported as any other error, the race goes on
    }
    this.talk?.tick();
    if (over) this.p.over();
    if (swung) this.atkBuffer = 0;
    else if (this.atkBuffer > 0) this.atkBuffer--;
    // countdown beeps
    if (this.world.countdown > 0) {
      const n = Math.ceil(this.world.countdown / C.TICK_HZ);
      if (n !== this.lastCount) {
        this.lastCount = n;
        hud.flash(String(n), 'count');
        sfx.beep(false);
      }
    }
  }
}
