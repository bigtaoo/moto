// The error side of telemetry, out of src/telemetry.ts since §3.3.98:
// - `error_report{kind}`, at most 3 of a kind a session, with the kind, the screen and the boot stage
// - the page's error, rejection and long-task listeners, and the counts they keep for each
//   performance_sample window (src/telemetry.ts sends the sample and takes the window from here)
// - where the boot is, from the first script line to ready: its stages go on game_loaded, and a page left
//   before ready says which stage it got to
// No messages beyond errInfo's short ones, no URLs. What was thrown also has its stack sent, cleaned, by a chunk
// fetched for it (src/errStack.ts, P14).

import { track, flushEarly } from './platform';
import * as funnel from './funnel';
import { loadErrors } from './loadErrors';
import { errInfo, type Heard } from './errInfo';
import { load } from './lazy';
import { facts, count, hiddenMs, trailField } from './health';
import { osOf, type Props } from './metrics';

const now = () => Math.round(performance.now());

type ErrKind =
  | 'js_error'
  | 'unhandled_rejection'
  | 'webgl_lost'
  | 'no_webgl'
  | 'save_read'
  | 'stall'
  | 'boot_fail'
  | 'boot_slow'
  | 'save_corrupt'
  | 'save_write'
  | 'save_read_late'
  | 'save_read_never'
  | 'bridge_init'
  | 'frame_crash'
  | 'board_cap'
  | 'lazy_load';
const reported = new Map<ErrKind, number>();
/** The system and its version, on whatever has to be told apart by it (§3.3.268). */
const OS = typeof navigator === 'undefined' ? '' : osOf(navigator.userAgent, navigator.maxTouchPoints || 0);
/** Counts since the last performance_sample (the guide wants them per window). */
const fresh = () => ({ js: 0, rej: 0, gl: 0, lt: 0, ltMs: 0, ltMax: 0, assets: loadErrors.n });
const win = fresh();
/** A player's race is on screen, unpaused: long tasks count only then, as the sample's window is the race's. */
let racing = false;

/** Whether long tasks count now (src/telemetry.ts's frame() says, every frame). */
export function countLongTasks(on: boolean): void {
  racing = on;
}

/** This window's counts, with the assets that failed in it; starts the next window. */
export function takeWindow(): typeof win {
  const out = { ...win, assets: loadErrors.n - win.assets };
  Object.assign(win, fresh());
  return out;
}

/**
 * One report per kind and occurrence, at most 3 of a kind a session: the kind and where. Since S01 a thrown
 * error also says what it was (src/errInfo.ts: the message cut short and the first stack frame, no URLs).
 */
export function report(kind: ErrKind, extra: Props = {}): void {
  const n = reported.get(kind) ?? 0;
  if (n >= 3) return;
  reported.set(kind, n + 1);
  track('error_report', {
    kind,
    screen: funnel.currentScreen(),
    stage,
    n: n + 1,
    os: OS,
    ...trailField(),
    ...extra,
  });
}

/** Report something thrown: what it was at once, its stack as soon as the chunk that cleans it is here. */
function threw(kind: ErrKind, thrown: unknown, extra?: Props, ev?: Heard): void {
  const n = reported.get(kind) ?? 0;
  report(kind, { ...errInfo(thrown, ev), ...extra });
  if (n < 3 && thrown instanceof Error)
    void load('errStack', () => import('./errStack'), { loud: false }).then((m) => m?.sendStack(kind, n + 1, thrown));
}

/** The canvas lost its WebGL context. §3.3.268: and got it back, `ms` later; until then session_end says it is gone. */
let glAt = 0;
export function glLost(): void {
  win.gl++;
  glAt = performance.now();
  facts.gl_gone = true;
  report('webgl_lost');
}
export function glBack(): void {
  delete facts.gl_gone;
  if (count('gl_back') <= 3)
    track('webgl_restored', {
      ms: Math.round(performance.now() - glAt),
      screen: funnel.currentScreen(),
    });
}

/**
 * Wire a page listener, if there is a page. Everything here and in src/telemetry.ts is wired at module
 * scope, so without this guard merely importing either file -- or anything that imports them, which is most
 * of the game's flow -- throws outside a browser, and none of it can be unit-tested (doc 3.3.32).
 */
export const on = (ev: string, f: (e: never) => void, opts?: boolean | AddEventListenerOptions): void => {
  globalThis.addEventListener?.(ev, f as EventListener, opts);
};

on(
  'error',
  (e: ErrorEvent) => {
    if (e instanceof ErrorEvent) {
      win.js++;
      threw('js_error', e.error, {}, e);
    }
  },
  true,
);
on('unhandledrejection', (e: PromiseRejectionEvent) => {
  win.rej++;
  threw('unhandled_rejection', e.reason);
});

// long main-thread tasks (Chromium): counted only while racing, as the sample's window is the race's
if (globalThis.PerformanceObserver?.supportedEntryTypes?.includes('longtask')) {
  new PerformanceObserver((list) => {
    if (!racing) return;
    for (const e of list.getEntries()) {
      win.lt++;
      win.ltMs += e.duration;
      win.ltMax = Math.max(win.ltMax, e.duration);
    }
  }).observe({ type: 'longtask' });
}

// ---- boot --------------------------------------------------------------------------------------

/** Where the boot is: script (this file ran), bridge (the Bridge is up), save (the save is read), ready. */
let stage = 'script';
const boot: Record<string, number> = { script_ms: now() };

export const bootStage = (): string => stage;

/** The boot reached a stage; ms since the page started loading. */
export function bootMark(to: 'bridge' | 'save'): void {
  stage = to;
  bootStep(to);
}
/**
 * §3.3.268: a step inside a stage, on the same clock: `lang` (the words are in), `gl` (the WebGL stage is up), `pen`
 * (this page may write the save), `sky` (the scenery is in, or no longer waited for), `built` (the first race stands),
 * `warm` (its shaders are built; what is left is two animation frames, which a page out of sight does not get).
 */
let step = 'script';
export function bootStep(to: 'lang' | 'gl' | 'pen' | 'sky' | 'built' | 'warm' | 'bridge' | 'save'): void {
  step = to;
  boot[`${to}_ms`] = now();
}
/** A number worth having beside the steps: how many reads the save took. */
export const bootNote = (k: string, v: number): void => {
  boot[k] = v;
};
/** Where the boot has got to, for whatever reports one that has not finished. */
const bootSoFar = (): Props => ({
  step,
  step_ms: boot[`${step}_ms`] ?? 0,
  hid_ms: hiddenMs(),
});
const slow = setTimeout(() => report('boot_slow', bootSoFar()), 20_000);

/** The page went before the game was up. */
export const bootLeft = (): Props => ({
  stage,
  ms: now(),
  os: OS,
  ...bootSoFar(),
  ...boot,
});

/** The game is up: the boot's stages go on game_loaded. */
export function bootDone(): void {
  stage = 'ready';
  clearTimeout(slow);
  funnel.loaded({ ...boot, ready_ms: now(), hid_ms: hiddenMs() }, OS);
}
/** The browser has no WebGL: the game can't run here. */
export function noWebgl(): void {
  report('no_webgl');
  flushEarly();
}
/** §3.3.268: the Bridge never came up (`why`: `late`, `error`, or `missing` where its script did not load). */
export const bridgeFailed = (why: string, ms: number): void => report('bridge_init', { why, ms });
/** The save couldn't be read (so this session won't write over it): no answer in time, or an error. */
export const saveReadFailed = (why = 'late', ms = 0): void => report('save_read', { why, ms });
/** §3.3.268: and none of the reads behind the game answered either. */
export const saveReadNever = (tries: number, ms: number): void => report('save_read_never', { tries, ms });
/**
 * §3.3.131: after a `save_read`, a read behind the game answered: `had` a save there (saves stay off) or not
 * (saves back on), after `tries` reads, `ms` after the boot gave up.
 */
export const saveReadLate = (had: boolean, tries: number, ms: number): void =>
  report('save_read_late', { had, tries, ms });
/** The save was there but was not JSON: `restored` when the backup slot took its place, `len` its size. */
export const saveCorrupt = (restored: boolean, len: number): void => report('save_corrupt', { restored, len });
/** A write ran out of retries (it goes again with the next save); X01: `what`, the save or one of its side slots. */
export const saveWriteFailed = (what = 'save'): void => report('save_write', { what });
/** A frame threw (the first of a streak; src/frameGuard.ts catches them, so the page's error listener doesn't). */
export const frameThrew = (thrown: unknown): void => threw('js_error', thrown, { frame: true });
/** The frame loop kept throwing and was stopped behind the crash screen (src/frameGuard.ts). */
export const frameCrashed = (thrown: unknown, frames: number): void => threw('frame_crash', thrown, { frames });
/** A score past what a race can make was kept off the board (src/boardGuard.ts). */
export const boardCapped = (board: string, score: number, why: string): void =>
  report('board_cap', { board, score, why });
/** The boot threw; whatever got through to the Bridge goes out with it. */
export function bootFailed(): void {
  report('boot_fail');
  flushEarly();
}
