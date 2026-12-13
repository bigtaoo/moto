// The title card's live parts: where the player stands, the streak's double-up ad, the security shift,
// the dummy launch and the leaderboard. Drawn again whenever one of them changes something.

import { titleInfo } from './title';
import { wireBoard } from './board';
import { streakDouble } from '../shopping';
import { cupGoal, cupRaces, goalText } from '../cup';
import { today } from '../daily';
import * as platform from '../platform';
import * as tele from '../telemetry';
import { t } from '../i18n';
import { load, withLate } from '../lazy';
import { stageName } from '../names';
import type { Save } from '../meta';
import type { Unlocked } from '../rewards';
import type { Free } from '../free';

export interface TitleCardActions {
  /** Achievements the boot found won (an older save, a long streak): marked new on the card. */
  ach: Unlocked[];
  app: HTMLElement;
  /** False once the player has left the title: the card's buttons go dead rather than firing into a race. */
  onTitle: () => boolean;
  shift: () => void;
  /** Today's challenge race: the same race for everybody who rides it today (src/dailyRace.ts). */
  dailyRace: () => void;
  /** The free race: a stage the player picks, for a stake (3.3.69); S14: or `pick`, the week's theme. */
  free: (pick?: Free) => void;
  /** Where the next cup runs (3.3.69). */
  stop: () => void;
  launch: () => void;
  /** Upgrades, rides and looks, on their own screen. */
  garage: () => void;
  /** The settings card (the pause menu without the race's rows). */
  opts: () => void;
}

/** The title card for a returning player: where they stand, and what to go for. */
export function drawTitle(save: Save, on: TitleCardActions): void {
  const best = document.getElementById('best');
  if (best && save.races > 0) {
    best.textContent =
      t('best', {
        div: stageName(save.div, save.tier, save.endless),
        n: save.cup.race + 1,
        m: cupRaces(save.cup),
        cash: save.cash,
      }) + (save.titles ? t('champs', { n: save.titles }) : '');
    const g = cupGoal(save.cup, save.div, save.gate);
    if (g) best.textContent += ` · ${goalText(g)}`;
  }
  // A returning player has read the tagline: its 52 px go to the grid of places to go instead.
  // (It is translated -- main.ts writes t('tagline') into it on boot -- so this is about room, not words.)
  const tag = document.querySelector<HTMLElement>('#title .card p');
  if (tag) tag.classList.toggle('gone', save.races > 0);
  const info = document.getElementById('titleinfo');
  if (!info) return;
  const ad = !save.streak.doubled && save.streak.pay > 0 && save.streak.day === today() && platform.rewardedReady();
  info.innerHTML = titleInfo(save, on.ach, ad);
  if (ad) tele.adOffer('streak_double');
  const x2 = info.querySelector<HTMLButtonElement>('.x2');
  if (x2)
    streakDouble(save, x2, () => {
      if (on.onTitle()) drawTitle(save, on);
    });
  const sh = info.querySelector<HTMLButtonElement>('.shiftgo');
  if (sh)
    sh.onclick = () => {
      if (on.onTitle()) on.shift();
    };
  const fr = info.querySelector<HTMLButtonElement>('.freego');
  if (fr)
    fr.onclick = () => {
      if (on.onTitle()) on.free();
    };
  const st = info.querySelector<HTMLButtonElement>('.stopgo');
  if (st)
    st.onclick = () => {
      if (on.onTitle()) on.stop();
    };
  const lg = info.querySelector<HTMLButtonElement>('.launchgo');
  if (lg)
    lg.onclick = () => {
      if (on.onTitle()) on.launch();
    };
  const gg = info.querySelector<HTMLButtonElement>('.garagego');
  if (gg)
    gg.onclick = () => {
      if (on.onTitle()) on.garage();
    };
  const og = info.querySelector<HTMLButtonElement>('.optsgo');
  if (og)
    og.onclick = () => {
      if (on.onTitle()) on.opts();
    };
  // S11: the profile, in its own chunk
  const pg = info.querySelector<HTMLButtonElement>('.profgo');
  if (pg)
    pg.onclick = () => {
      if (on.onTitle())
        void load('profile', () =>
          Promise.all([import('./profilePage'), import('../i18n/late').then((l) => l.loadLate())]),
        ).then((r) => r && on.onTitle() && r[0].openProfile(on.app, save));
    };
  // S16: the store, in its own chunk; the button is only there where the host sells anything
  const sg = info.querySelector<HTMLButtonElement>('.storego');
  if (sg)
    sg.onclick = () => {
      if (on.onTitle())
        void load('store', () => import('./storePage')).then(
          (m) => m && on.onTitle() && m.openStore(on.app, save, () => on.onTitle() && drawTitle(save, on)),
        );
    };
  // 3.3.66: the two folds are pages of their own now, so the card itself stays one screen
  const dl = info.querySelector<HTMLButtonElement>('.dailygo');
  if (dl)
    dl.onclick = () => {
      if (!on.onTitle()) return;
      void load(
        'daily',
        withLate(() => import('./dailyPage')),
      ).then((m) =>
        m?.openDaily(
          on.app,
          save,
          () => on.onTitle() && on.dailyRace(),
          () => dl.click(),
        ),
      );
    };
  // S14: the achievements are the first page of the book (src/view/bookPage.ts), in its own chunk
  const ac = info.querySelector<HTMLButtonElement>('.achsgo');
  if (ac)
    ac.onclick = () => {
      if (on.onTitle()) void load('book', () => import('./bookPage')).then((m) => m?.openBook(on.app, save, on.ach));
    };
  const wk = info.querySelector<HTMLButtonElement>('.wkgo');
  if (wk)
    wk.onclick = () => {
      if (on.onTitle())
        void load('week', () => import('./weekPage')).then((m) =>
          m?.openWeek(on.app, save, (f) => on.onTitle() && on.free(f)),
        );
    };
  const cal = info.querySelector<HTMLElement>('.calgo');
  if (cal) {
    cal.onclick = (e) => {
      // the double-up ad sits in the row: its tap is its own
      if (on.onTitle() && !(e.target as HTMLElement).closest('.x2'))
        void load('week', () => import('./weekPage')).then((m) => m?.openCalendar(on.app, save));
    };
    cal.onkeydown = (e) => {
      if (e.target === cal && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        cal.click();
      }
    };
  }
  wireBoard(info, on.app);
}
