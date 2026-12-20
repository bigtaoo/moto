// The title card's live parts: where the player stands, the streak's double-up ad, the security shift,
// the dummy launch and the leaderboard. Drawn again whenever one of them changes something.
// T06 (§3.3.123): the card keeps the garage, today's one thing and the More button; the rest is on the
// More page (src/view/title.ts `moreInfo`), wired by the same `wire` and drawn again with the card.

import { moreInfo, titleInfo } from './title';
import { wireBoard } from './board';
import { openPage } from './subpage';
import { streakDouble } from '../shopping';
import { cupRaces } from '../cup';
import { today } from '../daily';
import * as platform from '../platform';
import * as tele from '../telemetry';
import { t } from '../i18n';
import { loadLate } from '../i18n/late';
import { load, withLate } from '../lazy';
import { onSelling, recheck } from '../storeShelf';
import { stageName } from '../names';
import type { Save } from '../meta';
import type { Unlocked } from '../rewards';
import type { Free } from '../free';
import { fillLive, welcomeCheck, giftCheck } from './liveSlot';
import { fillMp } from './mpSlot';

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
  /** T06: back to the factory, from the card once the career qualifies (src/rebirthRule.ts). */
  rebuild: () => void;
  /** T17: the multiplayer page (src/net/mpPage.ts), from its door on the More page. */
  online: () => void;
}

/** The More page while it is open: drawn again with the card, closed when the player leaves the title. */
let more: { el: HTMLElement; close: () => void } | null = null;

const closeMore = (): void => {
  more?.close();
  more = null;
};

/** The streak's double-up ad is on offer today. */
const adUp = (save: Save): boolean =>
  !save.streak.doubled && save.streak.pay > 0 && save.streak.day === today() && platform.rewardedReady();

/** Wire every button `root` holds (the card, or the More page's body) to `on`. */
function wire(root: HTMLElement, save: Save, on: TitleCardActions, redraw: () => void): void {
  const btn = (sel: string, fn: () => void): void => {
    const b = root.querySelector<HTMLElement>(sel);
    if (b) b.onclick = () => on.onTitle() && fn();
  };
  /** An action that leaves the title: the More page goes first, so it isn't left over the race. */
  const away =
    (fn: () => void): (() => void) =>
    () => {
      closeMore();
      fn();
    };
  const x2 = root.querySelector<HTMLButtonElement>('.x2');
  if (x2) streakDouble(save, x2, redraw);
  btn('.shiftgo', away(on.shift));
  btn(
    '.freego',
    away(() => on.free()),
  );
  btn('.stopgo', away(on.stop));
  btn('.launchgo', away(on.launch));
  btn('.garagego', away(on.garage));
  btn('.rebuildgo', away(on.rebuild));
  btn('.optsgo', on.opts);
  btn('.morego', () => openMore(save, on, redraw));
  // S11: the profile, in its own chunk
  btn('.profgo', () => {
    void load('profile', () => Promise.all([import('./profilePage'), loadLate()])).then(
      (r) => r && on.onTitle() && r[0].openProfile(on.app, save),
    );
  });
  // S16: the store, in its own chunk; the button is only there where the host sells anything
  btn('.storego', () => {
    void load('store', () => import('./storePage')).then((m) => m && on.onTitle() && m.openStore(on.app, save, redraw));
  });
  // 3.3.66: the two folds are pages of their own now, so the card itself stays one screen
  const dl = root.querySelector<HTMLButtonElement>('.dailygo');
  btn('.dailygo', () => {
    void load(
      'daily',
      withLate(() => import('./dailyPage')),
    ).then((m) =>
      m?.openDaily(
        on.app,
        save,
        () => on.onTitle() && away(on.dailyRace)(),
        () => dl?.isConnected && dl.click(),
      ),
    );
  });
  // S14: the achievements are the first page of the book (src/view/bookPage.ts), in its own chunk
  btn('.achsgo', () => {
    void load('book', () => import('./bookPage')).then((m) => m?.openBook(on.app, save, on.ach));
  });
  btn('.wkgo', () => {
    void load('week', () => import('./weekPage')).then((m) =>
      m?.openWeek(on.app, save, (f) => on.onTitle() && away(() => on.free(f))()),
    );
  });
  const cal = root.querySelector<HTMLElement>('.calgo');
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
  wireBoard(root, on.app);
}

/** Fill the More page's body (again, when the card is drawn again under it). */
function fillMore(save: Save, on: TitleCardActions, redraw: () => void): void {
  const body = more?.el.querySelector<HTMLElement>('.pbody');
  if (!body) return;
  const ad = adUp(save);
  body.innerHTML = moreInfo(save, ad);
  if (ad) tele.adOffer('streak_double');
  wire(body, save, on, redraw);
  fillLive(body, save, {
    app: on.app,
    onTitle: on.onTitle,
    ride: (f) => {
      closeMore();
      on.free(f);
    },
    redraw,
  });
  fillMp(body, () => {
    closeMore();
    on.online();
  });
}

/** T06: the More page, a screen of its own over the title (its Back, or the backdrop, closes it). */
function openMore(save: Save, on: TitleCardActions, redraw: () => void): void {
  // U07a (§3.3.158): its groups' names are late words, almost always in by now (src/i18n/late.ts)
  void loadLate().then(() => {
    closeMore();
    more = openPage(on.app, t('more'), '');
    more.el.classList.add('morepage');
    fillMore(save, on, redraw);
    more.el.querySelector<HTMLButtonElement>('.back')?.focus({ preventScroll: true });
  });
}

/** The title card for a returning player: where they stand, and what to go for. */
export function drawTitle(save: Save, on: TitleCardActions): void {
  // U05 (§3.3.153): the Race sign's one line under its name -- where the cup runs and which race is next. The
  // money is the plate in the corner, the titles and the cup's goal are the results' and the profile's.
  const best = document.getElementById('best');
  if (best && save.races > 0)
    best.textContent = t('best', {
      div: stageName(save.div, save.tier, save.endless),
      n: save.cup.race + 1,
      m: cupRaces(save.cup),
    });
  // A returning player has read the tagline: its 52 px go to the grid of places to go instead.
  // (It is translated -- main.ts writes t('tagline') into it on boot -- so this is about room, not words.)
  const tag = document.querySelector<HTMLElement>('#title .card p');
  if (tag) tag.classList.toggle('gone', save.races > 0);
  const info = document.getElementById('titleinfo');
  if (!info) return;
  const redraw = (): void => {
    if (on.onTitle()) drawTitle(save, on);
  };
  info.innerHTML = titleInfo(save);
  wire(info, save, on, redraw);
  onSelling(redraw); // T13: the bag appears when the launch's catalog read finds something to sell
  void recheck(performance.now()); // §3.3.135: and a read that failed is tried again here, now and then
  if (more?.el.isConnected) fillMore(save, on, redraw);
  else more = null;
  welcomeCheck(save, on.app, redraw);
  giftCheck(save, on.app, redraw); // S19: tomorrow's gift, on the day it is good
}
