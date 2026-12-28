// What goes to Playgama analytics beyond the early-session funnel (src/funnel.ts), per its telemetry guide
// (get_game_telemetry_guide) and what the other games measure:
// - `performance_sample` every ~30 s of visible, unpaused racing, with long tasks, heap and error counts
// - `progression_started/completed/failed` per race (step_id a division of a season, step_index the race on
//   the whole ladder), `failed{reason:'abandon'}` when the page goes in the middle of one, and the career's
//   milestones (cup, division, season, title, nemesis, ride unlocked)
// - `error_report{kind}`, 3 a kind, and the boot's stages on `game_loaded`: src/errorReport.ts
// - `boot_left{stage}` for a page left before it was up
// - `idle{screen}` when nobody has touched anything for a while, `ad_offer` for the rewarded offers,
//   `ad_interstitial{state}` for the between-races ad (platform.ts), `ad_open` on session_end
// - common fields on every event: device, orientation, language, build, career bucket, session number,
//   days since the first session, whether the game has the keyboard
// Bridge counts sessions, playtime, ads and purchases itself; none of that is repeated. No URLs or names:
// every value is a number, a flag or one of a fixed few words. The one exception is `error_report`, which
// carries `msg` (80 characters) and `at` (the stack's first frame, 90), both redacted by src/errInfo.ts.

import * as C from './sim/config';
import * as L from './sim/ladder';
import type { World } from './sim/world';
import type { CrashCause } from './sim/types';
import type { Save } from './meta';
import { CUP_RACES } from './cup';
import { upgradePrice, type UpKey } from './garageRules';
import type { Settlement } from './career';
import { count } from './health';
import { track, setCommonFields, flushEarly, deviceType, interstitialOpen } from './platform';
import { identify } from './collect';
import * as funnel from './funnel';
import { getLang } from './i18n';
import { labHook } from './raceOpts';
import { report, glLost, glBack, countLongTasks, takeWindow, bootStage, bootLeft, on } from './errorReport';
import {
  PerfSampler,
  RunStutter,
  careerBucket,
  stepId,
  stepIndex,
  deviceFields,
  dayOf,
  STALL_MS,
  GAP_MS,
  type Props,
} from './metrics';

declare const __BUILD__: string;
export const BUILD = typeof __BUILD__ === 'string' ? __BUILD__ : 'dev';

const now = () => performance.now();
const sampler = new PerfSampler(BUILD, now);
const stutter = new RunStutter();
let save: Save | null = null;
let canvas: HTMLCanvasElement | null = null;

// ---- the session -------------------------------------------------------------------------------

/**
 * The save is read: counts this session in it (the caller stores it), sets the fields every event carries,
 * and lets out the events held since the page started.
 */
/** §3.3.268: how the picture stands: the buffer's scale, and whether the browser caps the frames. */
let look: () => Props = () => ({});

export function begin(s: Save, c: HTMLCanvasElement, gfx: () => number, picture: () => Props = () => ({})): void {
  save = s;
  look = picture;
  canvas = c;
  s.sessions++;
  const today = dayOf(Date.now());
  if (!s.firstDay) s.firstDay = today;
  const device = deviceFields(navigator.userAgent, navigator.maxTouchPoints || 0, deviceType());
  setCommonFields(() => ({
    ...device,
    orient: innerWidth >= innerHeight ? 'land' : 'port',
    lang: getLang(),
    build: BUILD,
    new_player: s.sessions <= 1,
    career: careerBucket(s.races),
    rung: L.rung(s.div, s.tier),
    session_n: Math.min(20, s.sessions),
    days: Math.max(0, Math.min(30, today - s.firstDay)),
    focus: document.hasFocus(),
    gfx: gfx(),
    lab_cls: Math.min(6, s.reborn),
    ...labHook.fields?.(s), // once its rules are in (§3.3.209)
  }));
  c.addEventListener('webglcontextlost', glLost);
  c.addEventListener('webglcontextrestored', glBack);
  // The id our own collector joins a returning player's sessions on; the batches sent before this
  // (the boot marks, a boot error) carry the session id alone and join by that.
  identify(s.uid);
  flushEarly();
}

// ---- races -------------------------------------------------------------------------------------

interface Race {
  world: World;
  step: Props;
  falls: number;
  /** Presses by kind in the race: whether the player found the keys, drags a mouse, or plays by touch. */
  presses: { key: number; mouse: number; touch: number };
  /** The player's crashes by what put them down (the sim's crash causes). */
  by: Record<CrashCause, number>;
  downMs: number;
  wasDown: boolean;
  pauses: number;
  hides: number;
}
let race: Race | null = null;
/** When the last results screen came up, and what was bought on it. */
let resultsAt = 0;
let buys = 0;

/**
 * The ladder position strides CUP_RACES per rung whatever the cup's length, so an index means the same
 * place in every build: a new career's three-race first cup (3.3.59) leaves rung 0's fourth index unused.
 */
function stepOf(div: number, tier: number, cupRace: number, ride: number): Props {
  return {
    step_id: stepId(div, tier),
    step_index: stepIndex(div, tier, cupRace, CUP_RACES),
    tier,
    div,
    cup_race: cupRace,
    ride,
  };
}

/** A race starts (the first, or the next from the results); `bare`: without the lab's rules (src/raceOpts.ts). */
export function raceStart(w: World, bare?: boolean): void {
  if (!save) return;
  const step = stepOf(save.div, save.tier, save.cup.race + 1, save.garage.cur);
  race = {
    world: w,
    step,
    falls: 0,
    presses: { key: 0, mouse: 0, touch: 0 },
    by: { ko: 0, car: 0, wall: 0, cones: 0, oil: 0, cow: 0, lift: 0, puddle: 0, bag: 0, tug: 0, sled: 0, wrong: 0 },
    downMs: 0,
    wasDown: false,
    pauses: 0,
    hides: 0,
  };
  stutter.reset();
  const between: Props = resultsAt
    ? { results_sec: Math.round((now() - resultsAt - funnel.over.ms) / 1000), buys }
    : {};
  // the lab's pages over the results are not the results (§3.3.209)
  if (resultsAt && funnel.over.ms) between.lab_sec = Math.round(funnel.over.ms / 1000);
  if (bare) between.bare = true;
  resultsAt = 0;
  buys = 0;
  track('progression_started', {
    ...step,
    career_race: save.races + 1,
    cash: save.cash,
    up_total: upTotal(save),
    up_top: save.up.top,
    nemesis: w.nemesis > 0,
    mutator: w.mutator ?? 'none',
    boss: w.boss >= 0,
    ...labHook.fields?.(save, true),
    ...between,
  });
}

/** The way the race was played: the kind of most presses, or none. */
function inputKind(p: Race['presses']): string {
  const [k, n] = Object.entries(p).sort((a, b) => b[1] - a[1])[0];
  return n > 0 ? k : 'none';
}
on(
  'keydown',
  (e: KeyboardEvent) => {
    if (race && !e.repeat) race.presses.key++;
  },
  { capture: true, passive: true },
);
on(
  'pointerdown',
  (e: PointerEvent) => {
    if (race) race.presses[e.pointerType === 'mouse' ? 'mouse' : 'touch']++;
  },
  { capture: true, passive: true },
);

const upTotal = (s: Save) => s.up.top + s.up.steer + s.up.hp;

/** The race as it stands, for an end or an abandon. */
function raceFields(r: Race): Props {
  const w = r.world;
  return {
    ...r.step,
    place: w.standing,
    racers: w.racers,
    kos: w.kos,
    grudge_kos: w.grudgeKos,
    shoves: w.shoves,
    fines: w.fines,
    near_misses: w.flair.near,
    best_chain: w.flair.best,
    flair_cash: w.flair.nearPay + w.flair.chainPay,
    falls: r.falls,
    falls_ko: r.by.ko,
    falls_car: r.by.car,
    falls_wall: r.by.wall,
    falls_cones: r.by.cones,
    falls_oil: r.by.oil,
    falls_cow: r.by.cow,
    down_s: Math.round(r.downMs / 1000),
    time_s: Math.round(w.time),
    pauses: r.pauses,
    hides: r.hides,
    revenge: w.revenge,
    input: inputKind(r.presses),
    capped: w.time >= C.TIME_CAP_S,
    ...stutter.fields(),
  };
}

/** The race is over and settled into the save: its progression event and the career's milestones. */
export function raceEnd(s: Settlement): void {
  const r = race;
  if (!r || !save) return;
  race = null;
  sendSample(sampler.flush());
  const place = r.world.standing;
  const done = place <= L.PROMOTE;
  track(done ? 'progression_completed' : 'progression_failed', {
    ...raceFields(r),
    ...(done ? {} : { reason: 'place' }),
    career_race: save.races,
    earned: s.earned,
    cash: save.cash,
    up_total: upTotal(save),
    up_top: save.up.top,
  });
  milestones(s);
  resultsAt = now();
  funnel.over.ms = 0;
}

function milestones(s: Settlement): void {
  if (!save) return;
  const from = stepId(s.div, s.tier);
  const e = s.end;
  if (e) {
    track('cup_completed', {
      step_id: from,
      rank: e.rank,
      promoted: e.promoted,
      champion: e.champion,
      next_tier: e.nextTier,
      bonus: e.bonus,
    });
    if (e.promoted)
      track('division_reached', { step_id: stepId(save.div, save.tier), rung: L.rung(save.div, save.tier) });
    if (e.champion) track('title_won', { step_id: from, tier: s.tier, titles: save.titles, endless: save.endless });
    if (e.nextTier) track('season_reached', { tier: save.tier, season: L.TIERS[save.tier].name.toLowerCase() });
    const was = L.rung(s.div, s.tier);
    const is = L.rung(save.div, save.tier);
    const cash = save.cash;
    L.VEHICLES.forEach((v, i) => {
      if (i > 0 && v.rung > was && v.rung <= is)
        track('ride_unlocked', { ride: i, rung: v.rung, cash, affordable: cash >= v.price });
    });
  }
  const f = s.feud;
  if (f.fresh !== null) track('nemesis', { result: 'new', step_id: from });
  if (f.beaten)
    track('nemesis', { result: f.broken ? 'broken' : 'beaten', step_id: from, revenge: f.revenge, cash: f.cash });
}

/** The player restarted the race from the pause menu: it ends as a failure with that reason. */
export function raceRestart(): void {
  const r = race;
  if (!r) return;
  race = null;
  sendSample(sampler.flush());
  track('progression_failed', {
    ...raceFields(r),
    reason: 'restart',
    started: r.world.countdown <= 0,
  });
}

/** The renderer's quality tier moved (the governor, or the player's setting). */
export function qualityChanged(tier: number, prev: number, mode: string): void {
  track('quality_changed', { tier, prev, mode, ...look() });
}

/** §3.3.268: the browser holds the game at 30 frames a second, or no longer does (src/view/quality.ts). */
export function fpsCap(on: boolean, fps: number, tier: number): void {
  if (count('caps') <= 6) track('fps_cap', { on, fps: Math.round(fps * 10) / 10, tier });
}

/** The player crashed (the sim's crash event): counted by cause on the race's progression event. */
export function crashed(cause: CrashCause): void {
  if (race) race.by[cause]++;
}

/** Something bought on the results screen (counted onto the next progression_started). */
export function bought(): void {
  buys++;
}

/** The player opened the pause menu. */
export function paused(): void {
  if (race) race.pauses++;
}

/** A rewarded ad was offered (the result is platform.ts's ad_result). */
export function adOffer(
  placement:
    | 'double_cash'
    | 'streak_double'
    | 'launch_double'
    | 'daily_swap'
    | 'week_step'
    | 'free_tune'
    | 'test_ride'
    | 'streak_mend',
): void {
  track('ad_offer', { placement, ...(race ? { step_id: race.step.step_id as string } : {}) });
}

// ---- frames ------------------------------------------------------------------------------------

let wasActive = false;
let lastInput = now();
let idleScreen = '';
let idleSent = 0;
let idleWas = false;
const IDLE_S: Record<string, number> = { race: 30, results: 45, title: 30 }; // the scooter rides itself: 15 s of straight road with no input is still playing
for (const ev of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'])
  on(
    ev,
    () => {
      lastInput = now();
    },
    { capture: true, passive: true },
  );

/**
 * One animation frame: `ms` its real length (before any clamp), `racing` a player's race on screen (no
 * bot), `active` not paused by anyone and not waiting on the keys.
 */
export function frame(ms: number, racing: boolean, active: boolean): void {
  const on = racing && active && !document.hidden;
  countLongTasks(on);
  if (on) {
    if (ms >= STALL_MS && ms < GAP_MS) report('stall', { ms: Math.min(4900, Math.round(ms / 100) * 100) });
    sendSample(sampler.frame(ms));
    stutter.frame(ms);
  } else if (wasActive) {
    sendSample(sampler.flush());
    stutter.away();
  }
  wasActive = on;
  const r = race;
  if (r && racing) {
    const down = r.world.player.state === 'down';
    if (down && !r.wasDown) r.falls++;
    if (down && on) r.downMs += ms;
    r.wasDown = down;
  }
  idle(racing || funnel.currentScreen() !== 'race');
}

/** Nobody has touched the game for a while on this screen: once a screen visit, 5 a session. */
function idle(player: boolean): void {
  const scr = funnel.currentScreen();
  if (scr !== idleScreen) {
    idleScreen = scr;
    lastInput = now();
    idleWas = false;
  }
  const limit = IDLE_S[scr.startsWith('lab_') ? 'results' : scr];
  if (!player || !limit || idleWas || idleSent >= 5 || document.hidden) return;
  if (now() - lastInput < limit * 1000) return;
  idleWas = true;
  idleSent++;
  const extra: Props = race
    ? { step_id: race.step.step_id as string, place: race.world.standing, race_t: Math.round(race.world.time) }
    : {};
  track('idle', { screen: scr, sec: limit, ...extra });
}

function sendSample(p: Props | null): void {
  if (!p) return;
  const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
  const win = takeWindow();
  const extra: Props = {
    long_task_count: win.lt,
    long_task_total_ms: Math.round(win.ltMs),
    long_task_max_ms: Math.round(win.ltMax),
    memory_supported: !!mem,
    js_error_count: win.js,
    rejection_count: win.rej,
    webgl_context_loss_count: win.gl,
    asset_load_error_count: win.assets,
    dpr: Math.round(devicePixelRatio * 4) / 4,
    mpix: canvas ? Math.round((canvas.width * canvas.height) / 1e5) / 10 : 0,
  };
  if (mem) {
    extra.memory_used_mb = Math.round(mem.usedJSHeapSize / 1048576);
    extra.memory_measurement_type = 'js_heap';
  }
  if (race)
    Object.assign(extra, {
      step_id: race.step.step_id,
      racers: race.world.racers,
    });
  track('performance_sample', { ...p, ...look(), ...extra });
}

// ---- leaving -----------------------------------------------------------------------------------

if (typeof document !== 'undefined')
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (race) race.hides++;
      sendSample(sampler.flush());
      stutter.away();
    }
  });

// what the player was in the middle of goes on session_end; a race left half-run is an abandon
funnel.onLeave(() => {
  if (bootStage() !== 'ready') return { boot_stage: bootStage(), step: bootLeft().step };
  const s = save;
  if (!s) return {};
  const out: Props = { cash: s.cash, ...look() };
  if (interstitialOpen()) out.ad_open = true; // gone with an ad on screen (3.3.71)
  const scr = funnel.currentScreen();
  if (scr === 'results')
    out.can_buy = (['top', 'steer', 'hp'] as UpKey[]).some((k) => {
      const p = upgradePrice(s, k);
      return p !== null && p <= s.cash;
    });
  if (race && scr === 'race') {
    const w = race.world;
    Object.assign(out, {
      step_id: race.step.step_id,
      race_t: Math.round(w.time),
      place: w.standing,
      down: w.player.state === 'down',
      started: w.countdown <= 0,
    });
  }
  return out;
});
// gone out of sight before the save was read: a phone may close it there without another word
on('visibilitychange', () => document.hidden && bootStage() !== 'ready' && flushEarly(true));
on('pagehide', () => {
  if (bootStage() !== 'ready') {
    track('boot_left', bootLeft());
    flushEarly(); // §3.3.268: held until the save is read, and a page that goes before that took them with it
    return;
  }
  sendSample(sampler.flush());
  if (race && funnel.currentScreen() === 'race') {
    track('progression_failed', { ...raceFields(race), reason: 'abandon', started: race.world.countdown <= 0 });
    race = null;
  }
});
