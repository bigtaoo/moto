// The browser and the HUD chrome wired to the game: the pause menu's settings, the keys and taps that
// are not steering, and the page going away. Lifted out of main.ts in 3.3.34, which had grown to four
// lines under the 500-line cap with no room for the next change.

import { unlockAudio, hold, setChannel, setMuted } from './audio';
import { setCalm, MOTION } from './motion';
import { setHaptics } from '../haptics';
import * as funnel from '../funnel';
import type { Save } from '../meta';
import { change } from '../settings';
import { cupRaces } from '../cup';
import { loadLang, resolve } from '../i18n';
import * as platform from '../platform';
import type { Hud } from './hud';
import type { Controls } from './input';
import type { Stage } from './stage';
import { load } from '../lazy';
import { loadLate, withLate } from '../i18n/late';
import { need } from './dom';

/** What the pause menu and the page chrome need to reach back into the game. */
export interface Wiring {
  save: () => Save;
  hud: Hud;
  controls: Controls;
  stage: () => Stage | undefined;
  titleEl: HTMLElement;
  /** Where the game is right now. */
  at: () => 'title' | 'race' | 'results';
  paused: () => boolean;
  setPaused: (on: boolean) => void;
  /** Leave the race for the title card. */
  home: () => void;
  /** Restart the race the player is in (the pause menu's own button). */
  restart: () => void;
  /** Start a race from the title card. */
  start: () => void;
  /** Draw every screen again after the language changed. */
  relocalize: () => void;
}

/** The player's own sound switch, kept in the save (out of main.ts in 3.3.64, to make room). */
function toggleSound(w: Wiring): void {
  const save = w.save();
  if (!save) return;
  change.sound(save, save.muted); // muted: the sound comes on
  setMuted('player', save.muted);
  w.hud.setSound(!save.muted);
}

/** The pause menu's buttons: resume, restart, the switches, how-to and the way home. */
export function wireMenu(w: Wiring): void {
  w.hud.menu.on = {
    resume: () => w.setPaused(false),
    restart: w.restart,
    music: (on) => {
      change.music(w.save(), on);
      setChannel('music', on);
    },
    sfx: (on) => {
      change.sfx(w.save(), on);
      setChannel('sfx', on);
    },
    haptics: (on) => {
      change.haptics(w.save(), on);
      setHaptics(on);
    },
    shake: (on) => {
      change.shake(w.save(), on);
      setCalm(w.save().calm);
    },
    quality: (q) => {
      change.quality(w.save(), q);
      w.stage()?.setQualityMode(q);
    },
    // the words arrive in their own chunk, so the screens redraw once it is here (3.3.39)
    lang: (l) => {
      change.lang(w.save(), l);
      // §3.3.213: a class road's name is a late word, so the title is drawn again with those in
      void loadLang(l ?? platform.language())
        .then(() => loadLate())
        .then(() => w.relocalize());
    },
    home: w.home,
    // S11: the second page comes in its own chunk, with its words
    more: (card, offRoad) => {
      // its words are the late table's (src/i18n/late.ts), fetched with it: until then they would read English
      void load(
        'moreOpts',
        withLate(() => import('./moreOpts')),
      ).then((m) => m?.drawMore(card, w.save(), offRoad));
    },
  };
}

/** The menu's switches as they stand, for `Menu.show`. */
export const menuSettings = (s: Save) => ({
  music: !s.musicOff,
  sfx: !s.sfxOff,
  haptics: !s.hapticsOff,
  quality: s.quality,
  shake: !MOTION.calm,
  lang: s.lang,
  auto: resolve(platform.language()),
  cupOf: cupRaces(s.cup),
});

/** In a race and not paused: arrows and the pad drive the rider. Launch mode keeps its own keys. */
const driving = (w: Wiring): boolean => (w.at() === 'race' && !w.paused()) || !!document.querySelector('.launch');

/**
 * S11: menus by arrow keys and a gamepad. Both load on first use, in their own chunks: the arrow keys'
 * menu walk (view/menuNav.ts) on the first arrow press off the road, the pad (view/pad.ts) when the
 * browser says one is plugged in -- or already was, on a page that loaded with it.
 */
function wireNav(w: Wiring): void {
  let nav: Promise<typeof import('./menuNav') | null> | null = null;
  document.addEventListener('keydown', (e) => {
    if (!e.key.startsWith('Arrow') || driving(w)) return;
    e.preventDefault();
    // quiet: the mouse and the fingers still work; the next arrow press tries again
    nav ??= load('menuNav', () => import('./menuNav'), { loud: false }).then((m) => {
      if (!m) nav = null;
      return m;
    });
    void nav.then((m) => m?.key(e.key));
  });
  let pad = false;
  const plug = (): void => {
    if (pad) return;
    pad = true;
    void load('pad', () => import('./pad'), { loud: false }).then((m) => {
      if (!m) return void (pad = false); // the next plug-in tries again
      new m.Pad({
        controls: w.controls,
        racing: () => w.at() === 'race' && !w.paused(),
        paused: w.paused,
        setPaused: w.setPaused,
      }).start();
    });
  };
  addEventListener('gamepadconnected', plug);
  if ([...(navigator.getGamepads?.() ?? [])].some((g) => g)) plug();
}

/** Everything outside the race that listens: keys, the HUD's own buttons, the page going away. */
export function wireChrome(w: Wiring): void {
  const { hud, controls, titleEl } = w;
  wireNav(w);
  controls.onPause = () => w.setPaused(!w.paused());
  controls.onAny = () => {
    unlockAudio();
    funnel.input();
  };
  // any first tap or key unlocks sound (iOS wants it in the gesture's own handler, which may be the release)
  for (const ev of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'])
    document.addEventListener(
      ev,
      () => {
        unlockAudio();
        funnel.input();
      },
      true,
    );
  // Enter or Space: start from the title, go on from the results (a focused button takes its own key)
  document.addEventListener('keydown', (e) => {
    if (e.repeat || (e.key !== 'Enter' && e.key !== ' ')) return;
    const b = (e.target as Element).closest?.('button');
    if (b) {
      if (e.key === ' ') b.click();
      return;
    }
    // T06: not while a page is open over the card (the More page, and what it opens; §3.3.217: over the results too)
    if (document.querySelector('.overlay.subpage')) return;
    if (w.at() === 'title' && !titleEl.classList.contains('hidden')) w.start();
    else if (w.at() === 'results') {
      if (!hud.garage?.continue()) hud.results.continue();
    } else return;
    e.preventDefault();
  });
  hud.muteBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
  hud.muteBtn.addEventListener('click', () => toggleSound(w));
  hud.pauseBtn.addEventListener('click', () => w.setPaused(true));
  // §3.3.175: a mouse click leaves these two holding the focus, and a focused button takes Space as its own
  // click (above), so every slap after a click toggled the sound or paused again. A pointer's click (detail
  // > 0) hands the focus back to the game; a key's click (Tab, the arrow menus) keeps it where it was put.
  for (const b of [hud.muteBtn, hud.pauseBtn])
    b.addEventListener('click', (e) => {
      if (e.detail > 0 && document.activeElement === b) controls.grab();
    });
  // a click, not a press: a finger steering across the screen when the button comes up doesn't buy an ad
  for (const ev of ['pointerdown', 'pointerup'] as const) hud.tauntBtn.addEventListener(ev, (e) => e.stopPropagation());
  hud.tauntBtn.addEventListener('pointerdown', () => {
    controls.taunt = true;
  });
  // the brake is held, not tapped: the press must not reach the canvas (a tap there is a slap), and every
  // way a finger can leave the button has to let the brake go, or the bike would stay slowed
  for (const ev of ['pointerdown', 'pointerup', 'pointercancel'] as const)
    hud.brakeBtn.addEventListener(ev, (e) => e.stopPropagation());
  hud.brakeBtn.addEventListener('pointerdown', (e) => {
    controls.holdBrake = true;
    hud.brakeBtn.setPointerCapture(e.pointerId);
  });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    hud.brakeBtn.addEventListener(ev, () => {
      controls.holdBrake = false;
    });
  }
  // a hidden page is silent whatever screen it is on, and a race pauses
  document.addEventListener('visibilitychange', () => {
    hold('hidden', document.hidden);
    if (document.hidden) w.setPaused(true);
  });
  need<HTMLButtonElement>(titleEl, 'button').addEventListener('click', () => w.start());
  window.addEventListener('resize', () => {
    w.stage()?.resize();
    hud.resize();
  });
}
