// The screens the game moves through, drawn: the title card, a race, its results, and the frame that runs
// it all. Which moves there are, and what kind of race is on, is src/gameFlow.ts's; one race's objects and
// its tick are src/app/race.ts's; what stands over a screen (the garage, launch mode, the replay, the
// podium) is src/app/overScreens.ts's. Lifted out of main.ts in S02.

import * as L from '../sim/ladder';
import type { Stage } from '../view/stage';
import { controlKind, keysReach, type Controls } from '../view/input';
import type { Hud } from '../view/hud';
import { drawTitle } from '../view/titleCard';
import { garageStop } from '../view/garageOpen';
import { menuSettings } from '../view/wiring';
import { sfx, unlockAudio, hold, music, raceTrack, shiftTrack, titleTrack } from '../view/audio';
import { MOTION } from '../view/motion';
import { LazySlot } from '../lazySlot';
import { RaceRun, ghostHook } from './race';
import { GameFlow, type Screen } from '../gameFlow';
import { HIGHLIGHT } from '../moments';
import { storeSave, type Save } from '../meta';
import { countAd } from '../adCap';
import { FIRST_CUP, isFinale } from '../cup';
import { pickDiv } from '../garageRules';
import { raceOver, settleWorld } from '../raceEnd';
import { shopActions } from '../shopping';
import { finishFree, finishShift, finishDaily, type SideCtx } from '../sideRaces';
import { hintNeed, type SlapCoach, type StartCoach } from '../coach';
import type { KeyWait } from '../keyWait';
import type { Unlocked } from '../rewards';
import { type Free, freeHook } from '../free';
import { today } from '../daily';
import * as platform from '../platform';
import * as funnel from '../funnel';
import * as tele from '../telemetry';
import { Cover } from './cover';
import { OverScreens } from './overScreens';
import { load } from '../lazy';
import { withLate } from '../i18n/late';
import type { MpPageHost } from '../net/mpPage';

/** The free race's and the division stop's pickers, fetched the first time either is asked for. */
const scenes = withLate(() => import('../view/scenes'));
const mpPage = withLate(() => import('../net/mpPage'));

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
  // G17: a chunk of its own, asked for as the game boots, and again at a race's start if that failed; until it is in, the engines are silent
  private readonly engine = new LazySlot('engine', async () => new (await import('../view/engineBed')).EngineBed());
  /** The garage, launch mode, the replay and the podium: what stands over a screen (T02). */
  readonly over: OverScreens;
  private readonly cover: Cover;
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
    void this.engine.get(false);
    this.flow.onScreen = (s) => this.screenChanged(s);
    freeHook.go = this.ride;
    this.cover = new Cover(p.app);
    this.over = new OverScreens({
      flow: this.flow,
      hud: p.hud,
      app: p.app,
      titleEl: p.titleEl,
      stage: () => this.stage,
      save: () => this.save,
      race: () => this.race,
      showTitle: this.showTitle,
      home: this.goHome,
      start: () => this.startRace(),
    });
  }

  /** A new screen: the HUD layout and the music follow. */
  private screenChanged(s: Screen): void {
    if (s === 'results') this.parts.coach.stop(); // not on 'title': the boot's build() armed it for the race behind the card
    funnel.setScreen(s);
    this.parts.app.classList.toggle('racing', s === 'race');
    const save = this.save;
    music(
      s !== 'race'
        ? titleTrack(save.races)
        : this.flow.chase
          ? shiftTrack(this.flow.shifts)
          : raceTrack(save.div, save.tier, save.cup.race, isFinale(save.cup)),
    );
  }

  /** From the title card into the race waiting behind it, built again first if the lab's numbers have moved. */
  readonly startRace = (): void => {
    if (!this.race.world || this.flow.screen !== 'title') return; // still booting, or already gone
    const wait = this.over.rules(!this.flow.lab); // X02: a race of any kind
    if (!wait && (this.flow.side || !this.race.stale(this.save))) return this.enterRace();
    unlockAudio(); // inside the tap: the start itself comes after the cover is up
    this.cover.cut(() => {
      if (this.flow.screen !== 'title' || this.short(this.flow.chase)) return;
      if (this.flow.lab) this.race.build(this.save); // no other has the lab's numbers in it
      this.enterRace();
    }, wait);
  };

  private readonly goShift = (): void => {
    if (this.flow.screen !== 'title') return;
    this.flow.pick('shift');
    this.race.build(this.save);
    this.startRace();
  };

  /** §3.3.216: no race above class D without the lab's rules. True: the player is told, and back at the title. */
  private short(shift: boolean): boolean {
    if (!(shift || this.flow.lab) || !this.over.short(shift ? this.goShift : this.startRace)) return false;
    if (this.flow.screen !== 'title') this.goHome();
    else if (shift) {
      this.flow.home(); // or the next tap on Race would be the shift's
      this.race.build(this.save);
    }
    return true;
  }

  private readonly enterRace = (): void => {
    const world = this.race.world;
    this.race.intro(this.save); // the first race's ran behind the title
    this.parts.controls.grab();
    this.stage.raceStart();
    unlockAudio();
    this.parts.titleEl.classList.add('hidden');
    this.flow.go('race');
    void this.engine.get(false);
    this.over.prefetch(); // fetched while racing, so the results, the garage and the pit never wait on them
    if (this.flow.side) return;
    platform.lifecycle('level_started', {
      world: world.div.name,
      level: String(this.save.cup.race + 1),
    });
    if (!this.parts.bot) tele.raceStart(world, this.race.bare);
  };

  /** From the results (or a restart): the next race, straight into its countdown. */
  readonly nextRace = (placement: string, shift = false): void => {
    // 3.3.59: no ad inside a new player's first cup; it is the stretch where the sandbox loses them.
    // 3.3.83: nor on the beat that ends it. `>=` put the career's first interstitial exactly between the
    // cup ceremony and the first race of the new division -- the one race r53 lost 10 of 16 players in the
    // middle of -- and the garage stop now stands there too. The first ad waits until that race is behind them.
    // S16: and never once the player has bought them off (src/platformPay.ts `no_ads`)
    const from = this.flow.screen;
    const wait = this.over.rules(!shift && !this.flow.lab);
    this.cover.cut(() => {
      if (this.flow.screen !== from) return; // the race ended, or the page was left, while it waited; X04: nor a stake there is no cash for
      if (this.short(shift) || (placement === 'restart' && this.flow.staked(this.save)?.ok === false)) return;
      if (this.save.races > FIRST_CUP && this.save.mon.noAds !== true) platform.interstitial(placement);
      this.setPaused(false); // the pause menu's restart: the race behind the cover stays still until it goes
      this.flow.again(shift);
      if (placement === 'restart' && this.flow.staked(this.save)) this.flow.stake(this.save, this.flow.free as Free);
      this.race.build(this.save);
      this.stage.raceStart();
      this.flow.go('race');
      // T02: every race start, not only the one off the title card -- a prefetch that failed there is tried
      // again here, so a run of restarts and "next race" never settles a race without its garage chunk
      this.over.prefetch();
      if (this.flow.side) return;
      platform.lifecycle('level_started', {
        world: this.race.world.div.name,
        level: String(this.save.cup.race + 1),
      });
      tele.raceStart(this.race.world, this.race.bare);
    }, wait);
  };

  /** Out of a race or the results and back to the title card (3.3.33: nothing ever went back, so the launch
   * game, the achievements, the board and the streak's ad all sat where a reload was the only way to them). */
  private readonly goHome = (): void => {
    if (this.flow.screen === 'title' || this.flow.over === 'launch') return;
    this.setPaused(false);
    this.flow.home();
    this.race.build(this.save); // the next race waits behind the card, as it does on a boot
    this.flow.go('title');
    this.parts.titleEl.classList.remove('hidden');
    this.showTitle();
  };

  /** §3.3.166: the player's way home (the results, the pause menu): the build waits behind the cover. The
   *  licence office and multiplayer go home at once (`goHome`): what they open next stands over the title. */
  readonly home = (): void => {
    if (this.flow.screen !== 'title') this.cover.cut(this.goHome);
  };

  /** The pause menu's restart: the same kind of race again, from its countdown. */
  readonly restart = (): void => {
    if (this.flow.screen !== 'race') return;
    if (this.flow.free?.rally) return this.flow.free.rally.again(this.side()); // G12
    if (this.flow.staked(this.save)?.ok === false) return;
    const w = this.race.world;
    if (!w.chase && !this.flow.free && !this.flow.daily) {
      tele.raceRestart();
      platform.lifecycle('level_failed', {
        world: w.div.name,
        level: String(this.save.cup.race + 1),
      });
    }
    this.nextRace('restart', w.chase); // it lifts the pause once the next race is built
  };

  /** The player's own pause and its menu. */
  readonly setPaused = (on: boolean): void => {
    if (!this.flow.pause(on)) return;
    // the frame loop would stop the bed, but a hidden page (which pauses here) runs no frames until it is
    // back: let go of the loops now rather than keep them in a suspended context the whole time away
    if (on) this.engine.value?.stop();
    if (on && !document.hidden) tele.paused();
    this.parts.hud.menu.show(on, { ...menuSettings(this.save), again: this.flow.staked(this.save) });
    hold('pause', on);
  };

  /**
   * T16: into a multiplayer race the net chunk has just built (RaceRun.buildNet), from the title card or
   * whatever stands over it. No platform level, no race telemetry: neither counts a race of the cup's.
   */
  readonly startNet = (): void => {
    if (this.flow.screen !== 'title') {
      this.setPaused(false);
      this.flow.home();
      this.flow.go('title');
    }
    this.parts.controls.grab();
    this.stage.raceStart();
    unlockAudio();
    this.parts.titleEl.classList.add('hidden');
    this.flow.go('race');
  };

  /** The world says the race is over: settle it once, then the highlight and the results. */
  private finishRace(): void {
    const w = this.race.world;
    if (!this.flow.settle(w)) return;
    if (this.race.net) return this.race.net.over(); // T16: nothing of the save's is settled by it
    const { free, daily } = this.flow;
    if (free?.rally) return free.rally.done(this.side(), w, this.race.falls); // G12
    if ((free || daily) && !this.parts.bot) ghostHook.keep?.(this.race, !!daily);
    if (free) return finishFree(this.side(), w, free, this.race.falls);
    if (daily) return finishDaily(this.side(), w, this.race.falls);
    if (w.chase) return finishShift(this.side(), w, this.race.falls);
    const { hud } = this.parts;
    const save = this.save;
    const res = settleWorld(save, w, this.race.falls, this.race.bare);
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
          this.over.garage(shop, show, 'results');
        },
        double,
        again: () => {
          if (!garageStop(save)) return this.nextRace('race_end');
          hud.results.hide();
          this.over.garage(shop, () => this.nextRace('race_end'), 'stop');
        },
        shift: () => this.nextRace('race_end', true),
        home: this.home,
      });
    const double = () => {
      void platform.showRewarded('double_cash').then((ok) => {
        const paid = ok && !res.doubled;
        if (paid) {
          countAd(save, 'double_cash'); // T13: a cap a day (src/adCap.ts)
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
    const after = () => this.over.celebrate(w, place, show);
    if (this.parts.bot || this.race.moments.score < HIGHLIGHT.min) return after();
    this.over.replay(this.race.recorder.finish(w), after);
  }

  /** G12: a race picked on a page over the title or over a race's results (src/free.ts `freeHook`). */
  private readonly ride = (f: Free): boolean => {
    if (this.flow.screen === 'race' || this.flow.over) return false;
    this.flow.stake(this.save, f);
    if (this.flow.screen === 'results') this.nextRace('rally');
    else {
      this.race.build(this.save);
      this.startRace();
    }
    return true;
  };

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
      this.over.lazy(
        'scenes',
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
    this.over.lab();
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
        this.over.garage(
          acts,
          () => {
            titleEl.classList.remove('hidden');
            this.showTitle();
          },
          'title',
        );
      },
      shift: this.goShift,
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
        else this.over.lazy('scenes', scenes, this.over.onTitle, (s) => s.openFree(app, save, go));
      },
      stop: () =>
        this.over.lazy('scenes', scenes, this.over.onTitle, (s) =>
          s.openStop(app, save, (d) => {
            if (pickDiv(save, d)) {
              storeSave(save);
              this.race.build(save);
            }
            this.showTitle();
          }),
        ),
      launch: () => this.over.openLaunch(),
      opts: () => hud.menu.show(true, menuSettings(save), 'settings'),
      licence: () => this.over.licence(this.over.onTitle, this.showTitle), // T06, G10: the exam, from the card
      online: () => this.over.lazy('net', mpPage, this.over.onTitle, (m) => m.openMp(this.mpHost())),
    });
  };

  /** T17: what the multiplayer chunk reaches back into (src/net/mpPage.ts). */
  readonly mpHost = (): MpPageHost => ({
    race: this.race,
    save: () => this.save,
    racing: () => this.flow.screen === 'race' && !this.flow.stopped,
    startNet: this.startNet,
    home: this.goHome,
    len: this.parts.len,
    app: this.parts.app,
    pay: (paid, place) => {
      this.save.cash += paid;
      void raceOver(this.save, 'online', { w: null, falls: 0, paid, place }).then(this.over.unpaid); // G01
    },
  });

  /** Dev and tests (`__game.mp`, `?mp=`): straight into a room, no page; resolves to the race's handle. */
  readonly mp = async (mode?: string, relay?: string, goAt = 0) => {
    const m = await load('net', mpPage);
    return m ? m.startMp(this.mpHost(), mode, relay, goAt) : null;
  };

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
    // 3.3.82: on the countdown's last beat a new player is asked for one steer, and the grid is steerable so
    // the answer shows. Read from `controls` rather than from the tick, since this is settled before the
    // world steps. §3.3.145: the countdown no longer waits for it; the card comes down on that steer or after
    // START_LIMIT_S.
    const steerNow = controls.steer !== 0 || controls.targetX !== null;
    startCoach.frame(dt, racing && !bot && !flow.paused && !askKeys, race.world.countdown, steerNow);
    hud.coach(startCoach.on && racing, 'steer');
    // the line yields to either big card, which asks for the same control in bigger letters (src/coach.ts)
    hud.showHint(
      askKeys ? null : hintNeed(racing && !bot && !flow.paused && save.races < 2 && !coach.on && !startCoach.on),
    );
    const waiting = keys.frame(dt, reach, askKeys && race.world.countdown > 0);
    const stopped = flow.stopped;
    tele.frame(ms, racing && !bot, !stopped && !waiting);
    this.stage.frame(ms, racing && !stopped && !waiting && !document.hidden);
    const live = racing && !stopped && !waiting && !document.hidden && flow.over !== 'replay' && flow.over !== 'launch';
    this.engine.value?.race(dt, live, race.world, race.view.riders, this.stage.camera);
    // T16: a multiplayer race runs on through a pause (the others are still riding); its own frame
    if (race.net) {
      race.net.frame(now, dt);
      hud.update(race.world, race.view, save.cash, dt);
      this.showStats?.(dt);
      return;
    }
    if (stopped) return;
    if (this.over.frame(dt)) return;
    // the hitstop and the slow-motion beat are the picture's alone (§3.3.138): the race runs on at `liveDt`
    let shownDt = race.loop.scale(dt, race.feel, MOTION.calm, race.loop.lag(race.pending));
    let liveDt = dt;
    // the slap card holds the race nearly still until the key (src/coach.ts); it slows rather than freezes, so
    // the rival it points at is still seen moving alongside. Single player's first race only: the race itself
    const w = race.world;
    if (flow.screen === 'race' && !waiting && w.countdown <= 0 && !w.player.finished) {
      const k = coach.frame(dt, w.player.state === 'ride' && w.targetFor(w.player, 0.3) !== null);
      shownDt *= k;
      liveDt *= k;
    }
    if (!startCoach.on) hud.coach(coach.on && flow.screen === 'race');
    if (flow.screen !== 'title' && !waiting) {
      race.loop.run(liveDt, () => race.tick());
      race.loop.show(
        shownDt,
        () => race.pending > 0,
        () => race.show(),
      );
    }
    race.ghost?.frame(shownDt, race.loop.seen);
    race.view.update(shownDt, race.loop.seen);
    hud.update(race.world, race.view, save.cash, dt);
    if (flow.screen === 'race' && !bot) funnel.playing(dt);
    this.showStats?.(dt);
  };
}
