// The boot: the Bridge, the language, the WebGL stage, the save and the day's visit, the first race built
// behind the title card and its shaders warmed, then the frame loop. Lifted out of main.ts in S02.

import * as L from '../sim/ladder';
import { Stage } from '../view/stage';
import { setMuted, setChannel, setVolume } from '../view/audio';
import { preloadAudio } from '../view/audioFiles';
import { ACCESS } from '../view/access';
import { blocker } from '../view/blocker';
import { setCalm } from '../view/motion';
import { storeSave } from '../meta';
import { loadSave } from '../saveBoot';
import { counted } from '../shopping';
import { unlock, visit, dayMult } from '../rewards';
import { setHaptics } from '../haptics';
import { loadLang, t } from '../i18n';
import { today } from '../daily';
import * as platform from '../platform';
import * as funnel from '../funnel';
import * as tele from '../telemetry';
import * as errs from '../errorReport';
import { load } from '../lazy';
import { setReader } from '../storeShelf';
import { loadRoads, loadScenery } from '../view/sceneryLoad';
import { loadScreenFx } from '../view/screenFxLoad';
import { loadRivals } from '../view/rivalsLoad';
import type { Director } from './director';
import { botHook } from './race';
import { need } from '../view/dom';

/** How long the first race waits for the scenery chunk (S07), in ms. */
const SCENERY_WAIT = 2500;

/** How long the boot waits for the code that shares the save between two tabs (§3.3.261), in ms. Later than that it
 *  joins the running game. */
const PEN_WAIT = 3000;

/** What the boot is handed by main.ts. */
export interface BootParts {
  canvas: HTMLCanvasElement;
  params: URLSearchParams;
  /** The title card and the HUD's fixed text, in the current language. */
  localize: () => void;
  /** The guarded animation frame (src/frameGuard.ts). */
  frame: FrameRequestCallback;
  bot: boolean;
}

export async function boot(d: Director, b: BootParts): Promise<void> {
  const { canvas, params, localize, bot } = b;
  const { app, titleEl, hud } = d.parts;
  // §3.3.261: one page of the game at a time writes the save; without the chunk every page does, as before
  const penCode = () => import('./onePage');
  const onePage = load('onePage', penCode, { loud: false });
  const penReady = Promise.race([onePage, new Promise<null>((ok) => setTimeout(ok, PEN_WAIT, null))]);
  await platform.initPlatform();
  if (platform.initFail) errs.bridgeFailed(platform.initFail.why, platform.initFail.ms);
  errs.bootMark('bridge');
  // §3.3.145: the platform's loading bar, at each step below; game_ready takes it to 100
  platform.loadProgress(10);
  // the language's words are their own chunk (3.3.39): fetch it before the first screen is drawn
  await loadLang(params.get('lang') ?? platform.language());
  localize();
  errs.bootStep('lang');
  platform.loadProgress(20);
  try {
    d.stage = new Stage(canvas);
  } catch (e) {
    console.error(e);
    titleEl.classList.add('hidden');
    blocker(app, 'noGl');
    errs.noWebgl();
    return;
  }
  const stage = d.stage;
  errs.bootStep('gl');
  platform.loadProgress(35);
  // the sky and the landmarks are a chunk of their own (S07), fetched alongside the save and the rest
  const sceneryReady = loadScenery(stage);
  // and so are the speed lines and the wheel marks (S10); the first race waits for both together
  const fxReady = loadScreenFx();
  // and so are the rivals' looks and lines (§3.3.108)
  const rivalsReady = loadRivals();
  canvas.addEventListener('webglcontextlost', () => {
    d.flow.glLost = true;
    d.setPaused(true);
    const el = blocker(app, 'glLost');
    canvas.addEventListener(
      'webglcontextrestored',
      () => {
        d.flow.glLost = false;
        el.remove();
      },
      { once: true },
    );
  });
  if (params.has('stats')) {
    // its own chunk (S03): only a measuring run asks for it
    void load('devStats', () => import('../view/devStats'), { loud: false }).then((m) => {
      if (!m) return; // the run goes on without its overlay
      d.showStats = m.statsOverlay(
        stage.renderer,
        () =>
          `${d.flow.over === 'launch' ? 'launch' : d.flow.chase && d.flow.screen === 'race' ? 'shift' : d.flow.screen} d${d.save?.div ?? 0} q${stage.tier}×${stage.resScale.toFixed(2)}`,
      );
    });
  }
  const pen = await penReady;
  await pen?.takePen(d);
  errs.bootStep('pen');
  const read = await loadSave(); // src/saveBoot.ts: a broken save is set aside, the backup slot kept fresh
  const save = (d.save = read.save);
  // the player's own pick beats the platform's language; ?lang=xx beats both (3.3.38)
  if (save.lang && !params.has('lang')) {
    await loadLang(save.lang);
    localize();
  }
  errs.bootMark('save');
  platform.loadProgress(50);
  tele.begin(
    save,
    canvas,
    () => stage.tier,
    () => stage.look,
  );
  stage.setQualityMode(save.quality);
  stage.onQuality = (tier, prev) => tele.qualityChanged(tier, prev, stage.qualityMode);
  stage.onCap = (on, fps) => tele.fpsCap(on, fps, stage.tier);
  // the day's visit: the streak goes on or starts over; a new player's first is their tutorial and pays nothing
  const streakPay = visit(
    save.streak,
    today(),
    dayMult(L.stage(save.div, save.tier, save.endless).prize),
    save.races > 0,
  );
  save.cash += streakPay;
  if (streakPay) funnel.event('streak', { n: save.streak.n, cash: streakPay });
  d.bootAch = counted(save, unlock(save));
  // a save that couldn't be read is left alone: this session plays on a fresh one and writes nothing
  if (!read.off) storeSave(save);
  else hud.flash(t('savesOff'), 'warn');
  // later than `load` waits as well: the game may have hours to go, and the chunk still counts when it lands
  if (!pen)
    void onePage
      .then((m) => m ?? penCode())
      .then(
        (m) => m.takePen(d, true),
        () => {}, // not to be had: every page writes, as before
      );
  setMuted('host', !platform.audioEnabled());
  setMuted('player', save.muted);
  setChannel('music', !save.musicOff);
  setChannel('sfx', !save.sfxOff);
  // S11: the second settings page's volumes and colour-blind shapes
  setVolume('music', save.musicVol);
  setVolume('sfx', save.sfxVol);
  // S16: what the store sold this player, on this or another device (src/platformPay.ts), where there is a store.
  // T13: and whether it has anything to sell at all -- the title's bag waits for that (src/storeShelf.ts).
  if (platform.payOn())
    void load('platformPay', () => import('../platformPay'), { loud: false }).then((m) => {
      if (!m) return;
      if (!read.off) void m.restore(save);
      void setReader(() => m.catalog().then((c) => !!c), performance.now()); // §3.3.135: retried on the title
    });
  // the key preset only when it is not the default: its own chunk (view/keyset.ts)
  if (save.keys)
    void load('keyset', () => import('../view/keyset'), { loud: false }).then((m) => m?.setKeyset(save.keys));
  ACCESS.cb = save.cb;
  setHaptics(!save.hapticsOff);
  setCalm(save.calm);
  hud.setSound(!save.muted);
  // the first race waits for the sky a little, never for good: a stalled request would otherwise leave the
  // game on its title card. Late, the sky goes up when it lands and the landmarks start with the next race.
  await Promise.race([
    Promise.all([sceneryReady, fxReady, rivalsReady, loadRoads(save.reborn, save.races)]),
    new Promise((ok) => setTimeout(ok, SCENERY_WAIT)),
  ]);
  errs.bootStep('sky');
  // ?bot: the rider the capture scripts watch, waited for in full: a race it joins late is another race
  if (bot) botHook.ride = (await load('bot', () => import('../sim/bot'), { loud: false }))?.botInput;
  platform.loadProgress(65);
  d.race.build(save);
  errs.bootStep('built');
  platform.loadProgress(75);
  // every shader built before the first frame, so the race doesn't hitch on its first hits
  await d.race.view.prewarm();
  errs.bootStep('warm');
  platform.loadProgress(90);
  d.flow.announce();
  need<HTMLButtonElement>(titleEl, 'button').removeAttribute('disabled'); // a race is ready: the card's button works now
  d.showTitle();
  requestAnimationFrame(b.frame);
  // The first real draw costs a frame of its own - the uploads and pipeline validation the prewarm's compile
  // doesn't settle - and the sandbox's telemetry caught it in every machine's first race: one frame of 1.0 to
  // 4.2 s, one or two seconds in, i.e. inside the starting countdown, and never again that session. A new
  // player goes straight into that race, so the session's first drawn frame was the race's. Spend it here
  // instead, behind the title card where nothing is moving, and start the race on a warm pipeline.
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  // ready once the shaders are built and a frame of it is on the screen (3.4: game_ready at the first playable frame)
  platform.gameReady();
  // §3.3.131: what the first screen doesn't need goes only after game_ready, which Playgama measures the first
  // load by: the recorded effects (~105 kB, a fifth of it; nothing plays before the first tap unlocks audio,
  // and that tap decodes whatever has come or fetches it), and the end-of-race screens a race start prefetches
  // (~35 kB), which is why a new player's first race now starts after the message, not before it
  preloadAudio();
  // the remote switches (P13) and a friend's challenge link
  void load('after', () => import('./afterReady'), { loud: false }).then((m) => m?.after(d));
  // a new player is straight into their first race, no menu tap; the countdown is the tutorial's start
  if (bot || save.races === 0) d.startRace();
  if (!bot && save.races === 0) funnel.startTutorial();
  errs.bootDone();
}
