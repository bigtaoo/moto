// The screens the game moves through, drawn: the title card, a race, its results, the garage over them,
// and the frame that runs it all. Which moves there are, and what kind of race is on, is src/gameFlow.ts's;
// one race's objects and its tick are src/app/race.ts's. Lifted out of main.ts in S02.

import * as L from '../sim/ladder';
import type { Stage } from '../view/stage';
import { controlKind, keysReach, type Controls } from '../view/input';
import type { Hud } from '../view/hud';
import { drawTitle } from '../view/titleCard';
import { openGarage, garageStop } from '../view/garageOpen';
import { menuSettings } from '../view/wiring';
import { sfx, unlockAudio, hold, music, raceTrack, shiftTrack, TITLE_TRACK } from '../view/audio';
import { MOTION } from '../view/motion';
import { EngineBed } from '../view/engineBed';
import type { Highlight } from '../view/highlight';
import type { LaunchMode } from './launchMode';
import type { Showcase } from '../view/showcase';
import type { Podium } from '../view/podium';
import type { World } from '../sim/world';
import { HATS, BACKS } from '../shop';
import { RaceRun, ghostHook } from './race';
import { GameFlow, type Screen } from '../gameFlow';
import { HIGHLIGHT } from '../highlight';
import { storeSave, type Save } from '../meta';
import { FIRST_CUP, isFinale } from '../cup';
import { pickDiv } from '../garageRules';
import { settleWorld } from '../raceEnd';
import { shopActions } from '../shopping';
import { finishFree, finishShift, finishDaily, type SideCtx } from '../sideRaces';
import { hintNeed, type SlapCoach, type StartCoach } from '../coach';
import type { KeyWait } from '../keyWait';
import type { Unlocked } from '../rewards';
import type { Free } from '../free';
import { today } from '../daily';
import * as platform from '../platform';
import * as funnel from '../funnel';
import * as tele from '../telemetry';
import { loadErrors } from '../loadErrors';

/** The free race's and the division stop's pickers, fetched the first time either is asked for. */
const scenes = () => import('../view/scenes');
/** The garage's show stand (S09), fetched with the garage; a chunk that fails leaves the garage without it. */
const showcase = () => import('../view/showcase').catch(() => null);
/** The podium before a top-three cup finish's results (S09); a chunk that fails goes straight to the results. */
const podium = () => import('../view/podium').catch(() => null);
/** The race's best moment played again (view/highlight.ts), fetched while racing (12-10, to keep the first
 *  screen in budget); a chunk that fails goes straight on without it. */
const highlight = () => import('../view/highlight').catch(() => null);

/** What the screens are drawn with and on. */
export interface Parts {
  app: HTMLElement;
  titleEl: HTMLElement;
  hud: Hud;
  controls: Controls;
  coach: SlapCoach;
  startCoach: StartCoach;
  /** The countdown's wait for a keyboard player's click (src/keyWait.ts). */
  keys: KeyWait;
  bot: boolean;
  len?: number;
}

export class Director {
  readonly flow = new GameFlow();
  readonly race: RaceRun;
  /** Both set in the boot, once the Bridge is up. */
  save!: Save;
  stage!: Stage;
  /** S08: the engines, the wind and the tyres under a race (src/view/engineBed.ts). */
  private readonly engine = new EngineBed();
  /** The race's best moment, playing again before the results. */
  cine: Highlight | null = null;
  launch: LaunchMode | null = null;
  /** The garage's show stand, up while the garage is (S09). */
  stand: Showcase | null = null;
  /** The podium standing before the results (S09). */
  podium: Podium | null = null;
  /** A picker's or launch mode's chunk is on its way (S03: they and the garage load on first use). */
  private loading = false;
  /** Achievements the boot found won (an older save, a long streak): marked new on the title card. */
  bootAch: Unlocked[] = [];
  /** ?stats: the frame-time overlay. */
  showStats: ((dt: number) => void) | null = null;

  constructor(readonly parts: Parts) {
    const p = parts;
    this.race = new RaceRun(
      {
        stage: () => this.stage,
        hud: p.hud,
        controls: p.controls,
        flow: this.flow,
        coach: p.coach,
        startCoach: p.startCoach,
        bot: p.bot,
        len: p.len,
        over: () => this.finishRace(),
      },
      performance.now(),
    );
    this.flow.onScreen = (s) => this.screenChanged(s);
  }

  /** A new screen: the HUD layout and the music follow. */
  private screenChanged(s: Screen): void {
    if (s === 'results') this.parts.coach.stop(); // not on 'title': the boot's build() armed it for the race behind the card
    funnel.setScreen(s);
    this.parts.app.classList.toggle('racing', s === 'race');
    const save = this.save;
    music(
      s !== 'race'
        ? TITLE_TRACK
        : this.flow.chase
          ? shiftTrack(this.flow.shifts)
          : raceTrack(save.div, save.tier, save.cup.race, isFinale(save.cup)),
    );
  }

  /** From the title card into the race waiting behind it. */
  readonly startRace = (): void => {
    const world = this.race.world;
    if (!world || this.flow.screen !== 'title') return; // still booting, or already gone
    this.race.intro(this.save); // the first race's ran behind the title
    this.parts.controls.grab();
    this.stage.raceStart();
    unlockAudio();
    this.parts.titleEl.classList.add('hidden');
    this.flow.go('race');
    void this.parts.hud.loadGarage().catch(() => {}); // fetched while racing, so the results never wait on it
    void this.parts.hud.results.preload().catch(() => {}); // the results screen's own chunk too (S13)
    void showcase();
    void podium();
    void highlight();
    if (this.flow.side) return;
    platform.lifecycle('level_started', { world: world.div.name, level: String(this.save.cup.race + 1) });
    if (!this.parts.bot) tele.raceStart(world);
  };

  /** From the results (or a restart): the next race, straight into its countdown. */
  readonly nextRace = (placement: string, shift = false): void => {
    // 3.3.59: no ad inside a new player's first cup; it is the stretch where the sandbox loses them.
    // 3.3.83: nor on the beat that ends it. `>=` put the career's first interstitial exactly between the
    // cup ceremony and the first race of the new division -- the one race r53 lost 10 of 16 players in the
    // middle of -- and the garage stop now stands there too. The first ad waits until that race is behind them.
    // S16: and never once the player has bought them off (src/platformPay.ts `no_ads`)
    if (this.save.races > FIRST_CUP && this.save.mon.noAds !== true) platform.interstitial(placement);
    this.flow.again(shift);
    this.race.build(this.save);
    this.stage.raceStart();
    this.flow.go('race');
    if (this.flow.side) return;
    platform.lifecycle('level_started', { world: this.race.world.div.name, level: String(this.save.cup.race + 1) });
    tele.raceStart(this.race.world);
  };

  /** Out of a race or the results and back to the title card (3.3.33: nothing ever went back, so the launch
   * game, the achievements, the board and the streak's ad all sat where a reload was the only way to them). */
  readonly home = (): void => {
    if (this.flow.screen === 'title' || this.launch) return;
    this.setPaused(false);
    this.flow.home();
    this.race.build(this.save); // the next race waits behind the card, as it does on a boot
    this.flow.go('title');
    this.parts.titleEl.classList.remove('hidden');
    this.showTitle();
  };

  /** The pause menu's restart: the same kind of race again, from its countdown. */
  readonly restart = (): void => {
    if (this.flow.screen !== 'race') return;
    const w = this.race.world;
    if (!w.chase && !this.flow.free && !this.flow.daily) {
      tele.raceRestart();
      platform.lifecycle('level_failed', { world: w.div.name, level: String(this.save.cup.race + 1) });
    }
    this.setPaused(false);
    this.nextRace('restart', w.chase);
  };

  /** The player's own pause and its menu. */
  readonly setPaused = (on: boolean): void => {
    if (!this.flow.pause(on)) return;
    // the frame loop would stop the bed, but a hidden page (which pauses here) runs no frames until it is
    // back: let go of the loops now rather than keep them in a suspended context the whole time away
    if (on) this.engine.stop();
    if (on && !document.hidden) tele.paused();
    this.parts.hud.menu.show(on, menuSettings(this.save));
    hold('pause', on);
  };

  /** The garage over the card that asked for it, and the stop before a race (src/view/garageOpen.ts). */
  private garage(acts: ReturnType<typeof shopActions>, back: () => void, from: 'results' | 'title' | 'stop'): void {
    const screen = this.flow.screen;
    // a chunk that failed to load leaves the player where they were rather than on a dead button
    Promise.all([this.parts.hud.loadGarage(), showcase()]).then(([g, sc]) => {
      const el = document.getElementById('garage');
      this.stand?.close();
      this.stand = sc && el ? new sc.Showcase(this.stage, this.race.view.group, this.save, el) : null;
      const shut = () => {
        this.stand?.close();
        this.stand = null;
        back();
      };
      // S13: a rebuilt career leaves the garage for the title card of the new one, wherever it was opened
      const rebuilt = () => {
        this.stand?.close();
        this.stand = null;
        g.hide();
        funnel.setScreen('title');
        if (this.flow.screen !== 'title') return this.home();
        this.race.build(this.save);
        this.parts.titleEl.classList.remove('hidden');
        this.showTitle();
      };
      openGarage(g, this.save, { ...acts, rebuilt }, shut, from, screen);
    }, back);
  }

  /** The world says the race is over: settle it once, then the highlight and the results. */
  private finishRace(): void {
    const w = this.race.world;
    if (!this.flow.settle(w)) return;
    const { free, daily } = this.flow;
    if ((free || daily) && !this.parts.bot) ghostHook.keep?.(this.race, !!daily);
    if (free) return finishFree(this.side(), w, free, this.race.falls);
    if (daily) return finishDaily(this.side(), w, this.race.falls);
    if (w.chase) return finishShift(this.side(), w, this.race.falls);
    const { hud } = this.parts;
    const save = this.save;
    const res = settleWorld(save, w, this.race.falls);
    const place = res.place;
    this.flow.go('results');
    platform.lifecycle(place <= L.PROMOTE ? 'level_completed' : 'level_failed', {
      world: w.div.name,
      level: String(res.league.race),
    });
    const show = () =>
      hud.results.show(res, save, {
        garage: () => {
          hud.results.hide();
          this.garage(shop, show, 'results');
        },
        double,
        again: () => {
          if (!garageStop(save)) return this.nextRace('race_end');
          hud.results.hide();
          this.garage(shop, () => this.nextRace('race_end'), 'stop');
        },
        shift: () => this.nextRace('race_end', true),
        home: this.home,
      });
    const double = () => {
      void platform.showRewarded('double_cash').then((ok) => {
        const paid = ok && !res.doubled;
        if (paid) {
          save.cash += res.earned;
          res.earned *= 2;
          res.doubled = true;
          storeSave(save);
        }
        // the redrawn card counts the total up to the doubled one and sounds the coin as it lands
        if (this.flow.screen === 'results') show();
        else if (paid) sfx.coin();
      });
    };
    const shop = shopActions(
      save,
      () => hud.garage?.redraw(),
      (u) => res.ach.push(...u),
    );
    const after = () => this.celebrate(w, place, show);
    if (this.parts.bot || this.race.moments.score < HIGHLIGHT.min) return after();
    const race = this.race;
    const rec = race.recorder.finish(w);
    void highlight().then((m) => {
      // fetched at the start, so this is a tick later; a race left meanwhile, or no chunk, skips it
      if (this.race !== race || this.flow.screen !== 'results') return;
      if (!m) return after();
      this.cine = new m.Highlight(rec, race.moments.tick, race.view, hud, (skipped) => {
        this.cine = null;
        race.view.cine = 0;
        race.view.rebind(w);
        funnel.event('highlight', { skipped });
        after();
      });
    });
  }

  /** A top-three cup finish stands on the podium first (S09), not for a calm player. The bot gets it too, so
   *  the smoke test walks through it when its race ends on the podium. */
  private celebrate(w: World, place: number, show: () => void): void {
    if (MOTION.calm || place > 3) return show();
    void podium().then((m) => {
      if (this.flow.screen !== 'results') return;
      if (!m) return show();
      this.podium = new m.Podium(
        this.stage,
        this.race.view,
        w,
        HATS[this.save.hat.cur],
        BACKS[this.save.back.cur],
        this.parts.hud,
        () => {
          this.podium = null;
          show();
        },
      );
    });
  }

  /** What the side races are settled with (src/sideRaces.ts). */
  private side = (): SideCtx => ({
    save: this.save,
    results: this.parts.hud.results,
    shown: () => {
      this.flow.go('results');
    },
    next: this.nextRace,
    home: this.home,
    stake: (f) => this.flow.stake(this.save, f),
    pickFree: (go) =>
      this.lazy(
        scenes,
        () => this.flow.screen === 'results',
        (s) => s.openFree(this.parts.app, this.save, go),
      ),
    shifts: this.flow.shifts,
  });

  /** The title card and its buttons. */
  readonly showTitle = (): void => {
    const { app, hud, titleEl } = this.parts;
    const save = this.save;
    drawTitle(save, {
      ach: this.bootAch,
      app,
      onTitle: () => this.flow.screen === 'title',
      garage: () => {
        const acts = shopActions(
          save,
          () => hud.garage?.redraw(),
          (u) => (this.bootAch = [...this.bootAch, ...u]),
        );
        titleEl.classList.add('hidden');
        this.garage(
          acts,
          () => {
            titleEl.classList.remove('hidden');
            this.showTitle();
          },
          'title',
        );
      },
      shift: () => {
        this.flow.pick('shift');
        this.race.build(save);
        this.startRace();
      },
      dailyRace: () => {
        this.flow.pick('daily');
        this.race.build(save);
        this.startRace();
        funnel.event('drace_start', { day: today() });
      },
      // S14: the week page hands a free race on the theme straight in, with no picker
      free: (pick) => {
        const go = (f: Free): void => {
          this.flow.stake(save, f);
          this.race.build(save);
          this.startRace();
        };
        if (pick) go(pick);
        else this.lazy(scenes, this.onTitle, (s) => s.openFree(app, save, go));
      },
      stop: () =>
        this.lazy(scenes, this.onTitle, (s) =>
          s.openStop(app, save, (d) => {
            if (pickDiv(save, d)) {
              storeSave(save);
              this.race.build(save);
            }
            this.showTitle();
          }),
        ),
      launch: () => this.openLaunch(),
      opts: () => hud.menu.show(true, menuSettings(save), 'settings'),
    });
  };

  /** Launch mode over the title card, once its chunk is in. */
  private openLaunch(): void {
    if (this.launch) return;
    this.lazy(
      () => import('./launchMode'),
      this.onTitle,
      ({ LaunchMode }) => {
        this.launch = new LaunchMode(this.stage, this.race.view.group, this.save, this.parts.app, () => {
          this.launch = null;
          this.showTitle();
        });
      },
    );
  }

  /** The title card is up with nothing over it: what a picker that was waiting on its chunk asks before it opens. */
  private readonly onTitle = (): boolean =>
    this.flow.screen === 'title' && !this.launch && !this.parts.titleEl.classList.contains('hidden');

  /**
   * A screen that loads on first use (S03). One at a time: a second tap while a chunk is on its way does
   * nothing, so two pickers can't stack. `still` is asked once it lands, so a race started in the meantime
   * (Enter, the shift tile) doesn't get a picker on top of it. A chunk that fails is counted with the other
   * failed loads (telemetry's asset_load_error_count) and leaves the player where they were; the next tap
   * tries again.
   */
  private lazy<M>(chunk: () => Promise<M>, still: () => boolean, open: (m: M) => void): void {
    if (this.loading) return;
    this.loading = true;
    chunk().then(
      (m) => {
        this.loading = false;
        if (still()) open(m);
      },
      () => {
        this.loading = false;
        loadErrors.n++;
      },
    );
  }

  /** One animation frame: the pauses and the waits first, then the race's time, ticks and drawing. */
  readonly step = (now: number): void => {
    const { hud, controls, coach, startCoach, keys, bot } = this.parts;
    const { flow, race, save } = this;
    const { ms, dt } = race.loop.clock(now);
    const racing = flow.screen === 'race';
    // the HUD asks a keyboard player in a portal's iframe for the click that gets them the keys, paused or
    // not, and the countdown waits for it so the race doesn't start without them (src/keyWait.ts)
    const reach = keysReach();
    const askKeys = racing && !bot && !flow.paused && controlKind() === 'key' && !reach;
    // 3.3.82: the countdown stops on its last beat and asks a new player for one steer, and the grid is
    // steerable so the answer shows. Read from `controls` rather than from the tick, since this is settled
    // before the world steps. It lets go on that steer or after START_LIMIT_S, whichever comes first.
    const steerNow = controls.steer !== 0 || controls.targetX !== null;
    race.world.holdCount = startCoach.frame(
      dt,
      racing && !bot && !flow.paused && !askKeys,
      race.world.countdown,
      steerNow,
    );
    hud.coach(startCoach.on && racing, 'steer');
    // the line yields to either big card, which asks for the same control in bigger letters (src/coach.ts)
    hud.showHint(
      askKeys ? null : hintNeed(racing && !bot && !flow.paused && save.races < 2 && !coach.on && !startCoach.on),
    );
    const waiting = keys.frame(dt, reach, askKeys && race.world.countdown > 0);
    const stopped = flow.stopped;
    tele.frame(ms, racing && !bot, !stopped && !waiting);
    this.stage.frame(ms, racing && !stopped && !waiting && !document.hidden);
    const live = racing && !stopped && !waiting && !document.hidden && !this.cine && !this.launch;
    this.engine.race(dt, live, race.world, race.view.riders);
    if (stopped) return;
    if (this.cine) return this.cine.frame(dt);
    if (this.podium) return this.podium.frame(dt);
    if (this.launch) return this.launch.frame(dt);
    if (this.stand) return this.stand.frame(dt);
    let simDt = race.loop.scale(dt, race.feel, MOTION.calm);
    // the slap card holds the race nearly still until the key (src/coach.ts); it slows rather than freezes, so
    // the rival it points at is still seen moving alongside
    const w = race.world;
    if (flow.screen === 'race' && !waiting && w.countdown <= 0 && !w.player.finished) {
      simDt *= coach.frame(dt, w.player.state === 'ride' && w.targetFor(w.player, 0.3) !== null);
    }
    if (!startCoach.on) hud.coach(coach.on && flow.screen === 'race');
    if (flow.screen !== 'title' && !waiting) race.loop.run(simDt, () => race.tick());
    race.ghost?.frame(simDt, race.loop.alpha);
    race.view.update(simDt, race.loop.alpha);
    hud.update(race.world, race.view, save.cash, dt);
    if (flow.screen === 'race' && !bot) funnel.playing(dt);
    this.showStats?.(dt);
  };
}
