// The early-session funnel, sent as Bridge analytics events (platform.track): how long the game took to
// load, when the first input came, whether the player was still playing at 30 s and 60 s, how the first
// race went step by step, and what they were doing when they left. Platform messages (game_ready,
// level_*) are counted by Bridge already and are not repeated here.

import { track } from './platform';
import { hiddenMs, screenIn, standing, where } from './health';

const t0 = performance.now();
const sec = () => Math.round((performance.now() - t0) / 1000);
let firstInput = false;
let played = 0;
const marks = [30, 60, 180, 600];
let racesThisSession = 0;
let screen = 'title';
let tutorial = false;
const steps = new Set<string>();

/** The first frame is up and the game can be played; `boot` the boot's stages (src/errorReport.ts). */
export function loaded(boot: Record<string, number> = {}, os = ''): void {
  track('game_loaded', { ms: Math.round(performance.now() - t0), ...boot, ...(os && { os }) });
  beats();
}

/** §3.3.268: a page the browser closed without a word sends no session_end: at these seconds in sight a `beat` says
 *  where the player was, so the last one stands in for it. */
const BEATS = [60, 120, 240, 480, 960, 1920, 3840];
function beats(): void {
  let n = 0;
  const timer = setInterval(() => {
    if (document.hidden || performance.now() - hiddenMs() < BEATS[n] * 1000) return;
    track('beat', { n: ++n, screen: currentScreen(), played: Math.round(played), ...standing() });
    if (n >= BEATS.length) clearInterval(timer);
  }, 10_000);
}

/** Any tap or key; only the first one of the session is sent. */
export function input(): void {
  if (firstInput) return;
  firstInput = true;
  track('first_input', { ms: Math.round(performance.now() - t0), screen: currentScreen() });
}

/** The screen the player is on (for the leave reason). */
export function setScreen(s: string): void {
  if (s !== screen) screenIn();
  screen = s;
}
/** What the lab lays over that screen, once it has (§3.3.209, src/lab/core/pages.ts): the page's name, and how
 *  long there was one since the last race ended. */
export const over: { name?: () => string | undefined; ms: number } = { ms: 0 };
export const currentScreen = (): string => over.name?.() ?? screen;
where.screen = currentScreen;

/** Seconds of actual racing (not paused); sends play_30s, play_60s ... as they pass. */
export function playing(dt: number): void {
  played += dt;
  while (marks.length && played >= marks[0]) track(`play_${marks.shift()}s`, { races: racesThisSession });
}

/** A race is over (its progression event is src/telemetry.ts's). */
export function raceDone(place: number): void {
  racesThisSession++;
  if (tutorial) {
    tutorial = false;
    track('tutorial_completed', { place, sec: sec() });
  }
}

/** The first race of a new player is the tutorial; its steps are the first steer and the first slap. */
export function startTutorial(): void {
  tutorial = true;
  track('tutorial_step', { step: 'start' });
}
export function tutorialStep(step: 'steer' | 'slap' | 'hit'): void {
  if (!tutorial || steps.has(step)) return;
  steps.add(step);
  track('tutorial_step', { step, sec: sec() });
}

/** Something worth counting in the career (upgrade bought, ride bought, sound switched ...). */
export function event(name: string, data?: Record<string, string | number | boolean>): void {
  track(name, data);
}

/** What the player was in the middle of as they left (the race's state, the cash left unspent ...). */
let leaveFields: () => Record<string, string | number | boolean> = () => ({});
export const onLeave = (f: typeof leaveFields): void => {
  leaveFields = f;
};

// leaving: the last screen, how long, how many races. Sent when the page goes hidden, not only on pagehide
// (3.3.62): Bridge flushes its event queue by beacon on `visibilitychange` → hidden, and anything queued after
// that is lost when the tab closes. On the sandbox half of the r43 sessions had no session_end at all. The
// listener sits on window in the capture phase, so it runs before Bridge's own on document. A player who
// comes back (another tab, the phone's home screen) sends another one when they leave again: the last
// session_end of a session is where they left, the same rule Bridge has for its core_session_end.
// Guarded, because this is module scope: without it importing this file outside a browser throws, and
// it is imported by most of the game's flow (doc 3.3.32).
let left = false;
let leaves = 0;
let leftAt = 0;
export function leave(how: 'hidden' | 'pagehide' = 'hidden'): void {
  if (left) return;
  left = true;
  leftAt = performance.now();
  track('session_end', {
    reason: currentScreen(),
    sec: sec(),
    races: racesThisSession,
    played: Math.round(played),
    how,
    nth: ++leaves,
    ...standing(),
    ...leaveFields(),
  });
}
/** Visible again after a leave: the next leave is sent too. §3.3.268: and that the player came back is (10 a session). */
export function returned(): void {
  if (left && leaves <= 10)
    track('session_back', {
      screen: currentScreen(),
      nth: leaves,
      away: Math.round((performance.now() - leftAt) / 1000),
    });
  left = false;
}
if (typeof addEventListener === 'function') {
  addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) leave();
      else returned();
    },
    true,
  );
  addEventListener('pagehide', () => leave('pagehide'));
  // back out of the browser's own page cache: iOS Safari's back button, a swipe between apps
  addEventListener('pageshow', (e) => e.persisted && returned());
}
