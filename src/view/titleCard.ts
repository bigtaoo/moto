// The title card's live parts: where the player stands, the streak's double-up ad, the security shift,
// the dummy launch and the leaderboard. Drawn again whenever one of them changes something.
// T06 (§3.3.123): the card keeps the garage, today's one thing and the More button; the rest is on the page
// behind that (G09: the lab's lobby, src/view/lab/lobbyPage.ts), drawn again with the card.

import { titleInfo } from './title';
import { cupRaces } from '../cup';
import { sitting } from '../rebirthRule';
import { t } from '../i18n';
import { gameNow } from '../clock';
import { labOpen } from '../opens';
import { load } from '../lazy';
import { withLate } from '../i18n/late';
import { onSelling, recheck } from '../storeShelf';
import { stageName } from '../names';
import type { Save } from '../meta';
import type { Unlocked } from '../rewards';
import type { Free } from '../free';
import { backCheck } from './liveSlot';
import { saveMark } from './saveMark';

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
  /** G10: the licence office, from the card once the exam is due (src/rebirthRule.ts). */
  licence: () => void;
  /** T17: the multiplayer page (src/net/mpPage.ts), from its door on the More page. */
  online: () => void;
}

/** The lobby's code, once it has come (src/view/lab/lobbyPage.ts): the page behind the More button. */
let lobby: typeof import('./lab/lobbyPage') | null = null;
const lobbyCode = async (loud: boolean): Promise<typeof lobby> => {
  lobby ??= await load('lobby', () => import('./lab/lobbyPage'), { loud });
  return lobby;
};

/** Wire the buttons the card has, wherever `root` holds one (the lobby has two of them too) to `on`. */
export function wireCard(root: HTMLElement, save: Save, on: TitleCardActions, redraw: () => void): void {
  const btn = (sel: string, fn: () => void): void => {
    const b = root.querySelector<HTMLElement>(sel);
    if (b) b.onclick = () => on.onTitle() && fn();
  };
  /** An action that leaves the title: the lobby goes first, so it isn't left over the race. */
  const away =
    (fn: () => void): (() => void) =>
    () => {
      lobby?.closeLobby();
      fn();
    };
  btn('.garagego', away(on.garage));
  btn('.examgo', on.licence);
  btn('.optsgo', on.opts);
  btn('.morego', () => {
    void lobbyCode(true).then((m) => {
      if (m && on.onTitle()) void m.openLobby(save, on, redraw);
    });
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
  btn('.wkgo', () => {
    void load('week', () => import('./weekPage')).then((m) =>
      m?.openWeek(on.app, save, (f) => on.onTitle() && away(() => on.free(f))()),
    );
  });
}

/** G09: the ring and the dot on the lab's button, as its doors have them: the departments' own rules
 *  say so, and those come in after the card is up. */
async function labDot(save: Save, info: HTMLElement): Promise<void> {
  const m = await load('lab', () => import('../lab/core/run'), { loud: false });
  info.querySelector('.morego')?.classList.add(...((await m?.lab.waiting(save, gameNow())) ?? []));
}

/** The title card for a returning player: where they stand, and what to go for. */
export function drawTitle(save: Save, on: TitleCardActions): void {
  // U05 (§3.3.153): the Race sign's one line under its name -- where the cup runs and which race is next. The
  // money is the plate in the corner, the titles and the cup's goal are the results' and the profile's.
  const best = document.getElementById('best');
  if (best && save.races > 0)
    best.textContent = sitting(save)
      ? t('rbTitle')
      : t('best', {
          div: stageName(save.div, save.tier, save.endless, save.reborn),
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
  wireCard(info, save, on, redraw);
  saveMark(); // X01
  onSelling(redraw); // T13: the bag appears when the launch's catalog read finds something to sell
  void recheck(performance.now()); // §3.3.135: and a read that failed is tried again here, now and then
  // quietly, so the tap finds it there; X04: and it says on the Race sign that the clock is held
  if (save.races > 0)
    void lobbyCode(false).then((m) => {
      m?.bookDot(save, info);
      setTimeout(() => m?.refillLobby(save, on, redraw)); // X06: a task of its own
    });
  if (labOpen(save)) void labDot(save, info);
  backCheck(save, on.app, redraw, on.onTitle); // P05: what waited for them, once a day
}
