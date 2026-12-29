// Wires the game together and nothing else (S02): the page's elements, the HUD, input and the coaches are
// made here and handed to the Director (src/app/director.ts), which runs the screens and the frame; the
// boot (src/app/boot.ts) brings the platform, the stage and the save up.

import './style.css';
import * as C from './sim/config';
import { worldAt } from './view/road';
import { Controls, controlKind, riderBounds } from './view/input';
import { Hud } from './view/hud';
import { wireMenu, wireChrome, type Wiring } from './view/wiring';
import { hold, setMuted } from './view/audio';
import { installIconCss } from './view/icons';
import { blocker } from './view/blocker';
import { Director } from './app/director';
import { boot } from './app/boot';
import { botHook } from './app/race';
import { debugParams, loopback } from './debugParams';
import * as funnel from './funnel';
import * as errs from './errorReport';
import { guardFrames } from './frameGuard';
import * as platform from './platform';
import { setLang, t } from './i18n';
import { SlapCoach, StartCoach } from './coach';
import { KeyWait } from './keyWait';
import { load, onLazyFail } from './lazy';
import { count, facts } from './health';
import type { DeptId } from './lab/core/dept';
import { mine } from './view/me';
import { loadNote } from './view/loadNote';
import { need } from './view/dom';

const params = new URLSearchParams(location.search);
// English until the platform says otherwise (3.4.2: the language comes from the Bridge only); ?lang=xx wins
setLang(params.get('lang') ?? 'en');
installIconCss();
// T02: a chunk that fails twice is reported, and told on screen when the player asked for it (src/lazy.ts)
onLazyFail((what, loud, retry) => {
  errs.report('lazy_load', { what });
  if (loud) loadNote(retry, undefined, what);
});
// no long-press menu, text selection callout or drag ghost on a phone (Playgama 1.4.5)
document.addEventListener('contextmenu', (e) => e.preventDefault());
const BOT = params.has('bot');
const debug = debugParams(params, import.meta.env.DEV || loopback(location.hostname));
const LEN = Number(debug.get('len')) || undefined;

const canvas = document.getElementById('c') as HTMLCanvasElement;
const app = need(document, '#app');
const titleEl = need(document, '#title');
const hud = new Hud(app);

/** The title screen and the HUD's fixed text, in the current language. */
function localize(): void {
  need<HTMLParagraphElement>(titleEl, 'p').textContent = t('tagline');
  need(titleEl, '.primary b').textContent = t('race');
  hud.localize();
}

/** The countdown's wait for a keyboard player's click, and the telemetry for it (src/keyWait.ts). */
const keys = new KeyWait((seconds, held) => funnel.event('keys_wait', { seconds, held: held ? 1 : 0 }));
/** The first slap, taught by force in a rookie's first race (3.3.64, src/coach.ts). */
const coach = new SlapCoach((r) =>
  funnel.event('slap_coach', {
    slapped: r.slapped,
    ms: r.ms,
    n: r.n,
    early: r.early,
    kind: controlKind(),
  }),
);
/** The first steer, asked for on the last beat of a new player's first countdown (3.3.82, src/coach.ts). */
const startCoach = new StartCoach((r) =>
  funnel.event('start_coach', {
    steered: r.steered,
    ms: r.ms,
    shown: r.shown,
    kind: controlKind(),
  }),
);

// the race's world and view are read when the input asks, never while it is being made
const controls = new Controls(
  canvas,
  () => (d.race.world ? mine(d.race.world).x : 0),
  () => (d.race.world ? riderBounds(d.race.world) : [-C.EDGE, C.EDGE]),
  () => (d.race.view ? d.race.view.steerPxPerMetre() : 0),
);

const d = new Director({
  app,
  titleEl,
  hud,
  controls,
  coach,
  startCoach,
  keys,
  bot: BOT,
  len: LEN,
});

let heldAt = 0;
platform.host.onPause = (on) => {
  // §3.3.268: how long the platform held the game, and where
  if (on) heldAt ||= performance.now();
  else if (heldAt && count('held') <= 12)
    platform.track('host_pause', { screen: d.flow.screen, sec: Math.round((performance.now() - heldAt) / 100) / 10 });
  if (!on) heldAt = 0;
  facts.held_now = on;
  d.flow.hostPaused = on;
  hold('host', on);
  // the ad is closing: this, not the showInterstitial() call, is the moment the keyboard can be asked back
  // (the ad frame holds the focus for as long as it is open)
  if (!on) controls.grab();
};
platform.host.onAudio = (on) => setMuted('host', !on);

/** Everything the pause menu and the page chrome reach back into (src/view/wiring.ts). */
const wiring: Wiring = {
  save: () => d.save,
  hud,
  controls,
  stage: () => d.stage,
  titleEl,
  at: () => d.flow.screen,
  paused: () => d.flow.paused,
  setPaused: d.setPaused,
  home: d.home,
  start: d.startRace,
  relocalize: () => {
    localize();
    if (d.flow.screen === 'title' && d.flow.over !== 'launch') d.showTitle();
  },
  restart: d.restart,
};
wireMenu(wiring);
wireChrome(wiring);

// S01: a frame that throws is caught; half a second of them in a row and the crash screen takes over
const { frame } = guardFrames(d.step, {
  onThrow: errs.frameThrew,
  onCrash: (e, n) => {
    errs.frameCrashed(e, n);
    blocker(app, 'crashed');
  },
});

/** T16/T17: a multiplayer race from the console or the address (`?mp=quick|create|<code>`); the last one. */
let mpNow: unknown = null;
const mp = (mode?: string, relay?: string, goAt = 0) =>
  d.mp(mode, relay, goAt).then((x) => {
    mpNow = x;
    return x;
  });

// a boot that fails before its localize() still puts words on the title (the page holds only blanks)
boot(d, { canvas, params, localize, frame, bot: BOT })
  .then(() => {
    const mode = debug.get('mp');
    if (mode) void mp(mode, debug.get('relay') ?? undefined, Number(debug.get('go')) || 0);
  })
  .catch((e) => {
    console.error(e);
    localize();
    errs.bootFailed();
  });

// For poking at the game from the console while testing, and for the capture scripts (?bot); not in a
// player's build (S01)
if (import.meta.env.DEV || BOT)
  Object.assign(window, {
    __game: {
      get world() {
        return d.race.world;
      },
      /** The race itself, ahead of `world` (the picture) after a hitstop or slow motion (§3.3.138). */
      get live() {
        return d.race.live;
      },
      get view() {
        return d.race.view;
      },
      get state() {
        return d.flow.screen;
      },
      get paused() {
        return { player: d.flow.paused, host: d.flow.hostPaused };
      },
      hud,
      get save() {
        return d.save;
      },
      get botInput() {
        return botHook.ride;
      },
      platform,
      coach,
      startCoach,
      /** The screens, the race kind and the pauses (src/gameFlow.ts). */
      flow: d.flow,
      /** Bug report: this race so far as a replay (seed, options, every input), JSON to paste. */
      replay: () => JSON.stringify(d.race.recorder.finish(d.race.world)),
      /** Sim (x, y, z) in the bent, hilly world the view draws, so a tool can put a camera somewhere by hand. */
      worldAt,
      /** G01: a crash-lab department's page, by its directory's name, if it is open to this save: for tools. */
      lab: (id: DeptId) => load('lab', () => import('./lab/core/open')).then((m) => m?.openDept(id, d.save, app)),
      /** T16: a multiplayer race (quick, create or a room code); the last desync report, if any. */
      mp,
      mpReport: () => localStorage.getItem('db.mpReport'),
      /** The multiplayer race last asked for (its status, hashes, outage(ms), go(), quit()). */
      get mpNow() {
        return mpNow;
      },
    },
  });
