// One race's objects -- the world, its view, the recorder and the best moment for the highlight -- and the
// tick that feeds the world the player's input and hands its events out. Lifted out of main.ts in S02.
//
// §3.3.138 (T14): two worlds from the same options. `live` is the race: it takes the input every tick at the
// real pace and nothing stops it. `world` is the one on screen: it steps through the very same inputs when
// the picture's clock (src/loop.ts) says so, a moment behind after a hitstop or a slow-motion beat, and level
// with the race the rest of the time. Everything that draws, sounds or counts reads `world`.
//
// src/app/ is the layer that wires the flow (src/*.ts) to the view (src/view/): the only code, with
// main.ts, that reaches into both. src/layers.test.ts keeps the flow layer out of the view.

import { World } from '../sim/world';
import * as C from '../sim/config';
import { Recorder } from '../sim/replay';
import { BOSS } from '../sim/fun';
import { TIERS } from '../sim/ladder';
import { RaceView } from '../view/scene';
import { rivals } from '../view/rivalsLoad';
import { hangCharm } from '../view/charm';
import { loadRoads } from '../view/sceneryLoad';
import type { Talk } from '../view/talk';
import type { Stage } from '../view/stage';
import type { Controls } from '../view/input';
import type { Hud } from '../view/hud';
import { react } from '../view/react';
import { sfx } from '../view/audio';
import { Moments } from '../moments';
import { Loop, newFeel, type Feel } from '../loop';
import { bare, labHook, raceOpts, rideOf } from '../raceOpts';
import { PAINTS, HATS, BACKS } from '../shop';
import { cupRaces, isFinale, purseUp, riderName } from '../cup';
import { sitting } from '../rebirthRule';
import { REVENGE_PAY } from '../feud';
import { usedControl, type SlapCoach, type StartCoach } from '../coach';
import { t, money } from '../i18n';
import { tl } from '../i18n/late';
import { ruleLine, stageLabel } from '../names';
import * as funnel from '../funnel';
import type { GameFlow } from '../gameFlow';
import type { Save } from '../meta';
import type { Input, WorldOpts } from '../sim/types';
import { load } from '../lazy';
import { dailyRaceOpen } from '../dailyRace';
import { setMe, me } from '../view/me';
import { seatRider } from '../sim/seats';
import type { Look } from '../../server/mpProtocol';
import type { Worn } from '../view/scene';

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

/** ?bot: who rides for the player. Its chunk is only fetched by a page that asked for it, before the first race. */
export const botHook: { ride?: typeof import('../sim/bot').botInput } = {};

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

/**
 * T16: a multiplayer race's driver (src/net/netRace.ts, in the net chunk). It feeds both worlds from the
 * relay's confirmed log and runs the frame instead of the single-player clock below.
 */
export interface NetDrive {
  frame(now: number, dt: number): void;
  /** The picture reached the race's end (the Director's finishRace). */
  over(): void;
  dispose(): void;
}

/** One of the race's ticks, as the picture is to step through it. */
interface Fed {
  input: Input;
}

export class RaceRun {
  /** The race on screen: `live`'s ticks, shown when the picture's clock gets to them. */
  world!: World;
  /** The race itself, at the real pace (see the top of this file). */
  live!: World;
  /** The live ticks the picture has yet to show, oldest first. */
  private fed: Fed[] = [];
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
  /** T16: set while the race is a multiplayer one. */
  net: NetDrive | null = null;
  /**
   * T16: when (performance.now()) the local rider's slap was drawn ahead of the picture (src/net/netRace.ts):
   * the picture's own swing for it, a moment later, is not drawn again.
   */
  ownSwing = -1e9;

  constructor(
    private readonly p: RaceParts,
    now: number,
  ) {
    this.loop = new Loop(now);
  }

  /** What the crash lab put into this race (G03), and whether the boss is in it (G10), as text to compare. */
  private lab = '';
  /** §3.3.209: built without the lab's rules, and paid as such (src/raceOpts.ts `bare`). */
  bare = false;
  private static text = (b: { build?: unknown; cls?: number } | null | undefined, boss: boolean): string =>
    JSON.stringify([b?.build, b?.cls, boss]);

  /** G03: whether a career race built now would ride on other numbers: the one behind the title is made before
   *  the lab's rules are in, and before what the player then buys. */
  stale(save: Save): boolean {
    if (this.bare && labHook.block) return true; // even if they change nothing in it, it is paid by how it was built
    const race = { chase: false, ride: rideOf(save) };
    return this.lab !== RaceRun.text(labHook.block?.(save, save.tier, race), isFinale(save.cup));
  }

  /** A new race, from the save and the kind of race the flow has lined up. */
  build(save: Save): void {
    const { hud, controls, flow, bot } = this.p;
    this.drop();
    // the roads of this licence, and on the last one before the next licence that one's too
    loadRoads(save.reborn + (save.tier === TIERS.length - 1 ? 1 : 0));
    const mode = flow.lineUp(this.p.len);
    const opts = raceOpts(save, mode);
    this.bare = bare(save, mode);
    this.lab = RaceRun.text(opts, isFinale(save.cup));
    const side = !bot && ((flow.free !== null && !flow.free.rally) || !!flow.daily); // G12: no ghost on a rally
    if (side && flow.free) ghostHook.road?.(opts);
    this.world = new World(opts);
    this.live = new World(structuredClone(opts));
    this.fed = [];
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
      undefined,
      opts.cls,
    );
    // S13: the entrance rental is for a cup race; save.pit is read bare so the pit's rules stay off this screen
    this.view.entrance = !flow.chase && !flow.free && !flow.daily && save.pit.intro === true;
    this.view.rookie = save.races === 0; // T10: the short opener
    hangCharm(this.view, save); // G11: four pieces of a set show on the ride
    this.ghost = side ? (ghostHook.make?.(this, opts, !!flow.daily) ?? null) : null;
    if (dailyRaceOpen(save)) void load('ghostRun', () => import('./ghostRun'), { loud: false }); // there for the first free or daily race
    setMe(0, undefined, flow.free?.rally?.foes);
    const lazy = rivals();
    lazy?.looks.crewOn(this.view, this.world, save); // G13: before the tags, which take his name
    hud.setup(this.world);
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

  /** The race on screen before goes: its ghost, its view, its multiplayer driver. */
  private drop(): void {
    this.net?.dispose();
    this.net = null;
    this.ghost?.dispose();
    this.ghost = null;
    this.view?.dispose();
  }

  /**
   * T16: a multiplayer race, made from what the relay's start says (src/net/opts.ts) and nothing of the
   * save's but the looks. The local rider is seat `seat`'s (src/sim/seats.ts), and everything drawn and
   * heard as "mine" follows it (src/view/me.ts). No ghost, no coach, no cup pill. `tags` (T17): each seat's
   * handle from the relay (null for the AI's), so the other humans are named by it (src/view/me.ts nameOf).
   */
  buildNet(
    save: Save,
    opts: WorldOpts,
    seat: number,
    tags: readonly (number | null)[] = [],
    looks: readonly (Look | null)[] = [],
  ): void {
    const { hud, controls } = this.p;
    this.drop();
    this.world = new World(opts);
    this.live = new World(structuredClone(opts));
    this.fed = [];
    this.recorder = new Recorder(opts);
    this.moments = new Moments();
    const handles = new Map<number, number>();
    for (const [k, tag] of tags.entries()) if (tag != null) handles.set(seatRider(this.world, k).id, tag);
    setMe(seatRider(this.world, seat).id, handles);
    const paint = PAINTS[save.paint.cur];
    this.view = new RaceView(
      this.p.stage(),
      this.world,
      opts.seed,
      paint,
      HATS[save.hat.cur],
      BACKS[save.back.cur],
      -1,
      worn(this.world, seat, looks),
    );
    hud.setup(this.world);
    const lazy = rivals();
    this.talk = lazy ? new lazy.talk.Talk(hud.tags, this.world) : null;
    hud.results.hide();
    hud.setLeague(stageLabel(this.world.div, this.world.divIndex));
    hud.setNemesis(null, '', 0);
    controls.reset();
    this.p.startCoach.arm(false);
    this.p.coach.arm(false);
    this.loop.reset();
    this.feel = newFeel(false);
    this.atkBuffer = 0;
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
    const ev = free?.ev ?? free?.rally;
    const extra = ev
      ? free?.rally?.rule || (w.mutator ? t(`mut_${w.mutator}`) : '')
      : daily
        ? w.mutator
          ? t('dRaceMut', { name: t(`mut_${w.mutator}`) })
          : ''
        : w.mutator
          ? // G18b: class S has a twist in every race, and only the week's own pays
            purseUp(save.cup, w)
            ? t('mutPill', { name: t(`mut_${w.mutator}`) })
            : tl('ruleHouse', { name: t(`mut_${w.mutator}`) })
          : '';
    // the boss of the cup's last race
    const n = Math.round(BOSS.pay * w.div.prize);
    const boss =
      ev || daily || w.boss < 0
        ? ''
        : w.twin
          ? tl('ruleTwin', { n })
          : `${t('bossPill', { n })}${cupRaces(save.cup) > 1 ? ` · ${t('x2pts')}` : ''}`;
    // G18a: and the licence class's rules, before the race they change
    const rules = ruleLine(extra, [
      boss,
      w.rain && tl('ruleRain'),
      w.night && tl('ruleNight'),
      w.wrong && tl('ruleWrong'),
    ]);
    // a free race is nobody's cup: the stage's name and the stake, not "race 1 of 4" (3.3.69)
    const league = w.chase
      ? t('shiftPill')
      : ev
        ? free?.rally?.rule
          ? ev.name
          : `${stageLabel(w.div, w.divIndex)}${ev.name ? ` · ${ev.name}` : ''}`
        : daily
          ? `${stageLabel(w.div, w.divIndex)} · ${t('dRace')}`
          : free
            ? `${stageLabel(w.div, w.divIndex)} · ${t('freeStake')} ${money(free.stake)}`
            : sitting(save)
              ? `${stageLabel(w.div, w.divIndex)} · ${t('rbTitle')}`
              : t('pill', {
                  div: stageLabel(w.div, w.divIndex),
                  n: save.cup.race + 1,
                  m: cupRaces(save.cup),
                });
    this.p.hud.setLeague(league, rules);
    this.p.hud.setNemesis(nem, nem ? riderName(nem.id) : '', Math.round(REVENGE_PAY * w.div.prize));
  }

  /** The race's ticks the picture has yet to show. */
  get pending(): number {
    return this.fed.length;
  }

  /** One 30 Hz tick of the race: the input in and the live world stepped. The picture shows it later (show). */
  tick(): void {
    const { flow, bot } = this.p;
    const live = this.live;
    const inp = live.input;
    if (flow.screen === 'race' && bot) {
      botHook.ride?.(live, 0.8);
    } else this.hands(inp, flow.screen === 'race');
    // whole centimetres (S15): a ghost's rows pack to the very number the world was fed (src/ghostCode.ts)
    if (inp.targetX !== null) inp.targetX = Math.round(inp.targetX * 100) / 100 + 0; // + 0: never -0
    // the picture is fed the input as the race took it, before the step uses it up (a taunt, a slap)
    this.fed.push({ input: { ...inp } });
    this.recorder.capture(live);
    live.step();
    // the slap is held until the bike swings (atkBuffer): the race's swing, not the picture's, lets go of it
    let swung = false;
    for (const e of live.events.splice(0)) if (e.type === 'swing' && e.rider === 0) swung = true;
    this.swung(swung);
  }

  /**
   * The local hands into `inp`: the keys or the finger, and a slap held (atkBuffer) until the race swings it.
   * Off a race (`racing` false) nothing is held: a finger left on the screen when the race ended must not
   * steer the results away.
   */
  hands(inp: Input, racing: boolean): void {
    const { controls } = this.p;
    if (!racing) {
      inp.targetX = null;
      inp.steer = 0;
      inp.brake = inp.attack = inp.charge = false; // a taunt is left as it was, as it always was
      return;
    }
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
  }

  /** The race swung the local rider's slap (true), or one more tick of holding it went by. */
  swung(yes: boolean): void {
    if (yes) this.atkBuffer = 0;
    else if (this.atkBuffer > 0) this.atkBuffer--;
  }

  /** The picture steps through the race's oldest tick it has not shown yet, and hands its events out. */
  show(): void {
    const fed = this.fed.shift();
    if (!fed) return;
    Object.assign(this.world.input, fed.input);
    this.play();
  }

  /** The picture's step onto the input already in it (T16: a multiplayer race feeds it from the relay's log). */
  play(): void {
    const { hud, flow } = this.p;
    this.world.step();
    this.ghost?.tick(this.world);
    let over = false;
    // taken off the world before any is handled: one that throws must not leave the rest, the race's end
    // above all, to be handled again on every tick after
    const my = me();
    for (const e of this.world.events.splice(0)) {
      // T16: another human's purse, combo or ticket is theirs to see, not ours
      if ('by' in e && e.by !== undefined && e.by !== my) continue;
      if (e.type === 'swing' && e.rider === my && performance.now() - this.ownSwing < 1000) {
        this.ownSwing = -1e9;
        if (flow.screen === 'race') this.moments.note(e, this.world);
        continue;
      }
      if (e.type === 'swing' && e.rider === my) {
        usedControl('slap');
        funnel.tutorialStep('slap');
        this.p.coach.swung();
      }
      if (e.type === 'hit' && e.from === my) funnel.tutorialStep('hit');
      if (e.type === 'crash' && e.rider === my) this.falls++;
      // G19: how far a tower floor's condition is, on the plate; the line under it has been read by now
      if (flow.free?.rally?.note?.(e, this.world)) hud.setLeague(flow.free.rally.name);
      if (flow.screen === 'race') this.moments.note(e, this.world);
      this.talk?.note(e);
      this.view.note(e);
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

/**
 * §3.3.144: the other people's looks in an online race, by rider id. A look with an index past this game's
 * lists (a newer game's paint, or a hat whose chunk failed to load) is left out: that seat keeps its AI look.
 */
function worn(w: World, seat: number, looks: readonly (Look | null)[]): Map<number, Worn> {
  const out = new Map<number, Worn>();
  for (const [k, l] of looks.entries()) {
    if (!l || k === seat || k > (w.more?.length ?? 0)) continue;
    const [paint, hat, back] = [PAINTS[l[0]], HATS[l[1]], BACKS[l[2]]];
    if (paint && hat !== undefined && back !== undefined) out.set(seatRider(w, k).id, { paint, hat, back });
  }
  return out;
}
