// G09: the crash lab's lobby, the page behind the title's More button: the departments that are open, then what
// the More page always held (src/view/lab/lobbyParts.ts). Before race 4 (`labOpen`, src/opens.ts) it is the
// More page as it was. A department's page is laid over it, so closing that one
// comes back here.
//
// A department puts itself here by being open and having a page: its plate wears its icon, its name, a
// ring until the player has been in, and a dot when something waits (src/view/lab/lobbyNext.ts: one ring at a
// time when many are new). One with a line for the top of the lobby
// (`Shell.strip`) gets that too. No department's name appears in this file.

import '../../style.lobby.css';
import { load } from '../../lazy';
import { gameNow } from '../../clock';
import { t, num } from '../../i18n';
import { loadLate } from '../../i18n/late';
import { coreWord, wordsOf } from '../../i18n/lab';
import type { LobbyKey } from '../../i18n/lab/lobby/en.lobby';
import type { Host, Shell, StripModule } from '../../lab/core/dept';
import { doorsOf } from '../../lab/core/doors';
import { onPage, openDept, readyLab } from '../../lab/core/open';
import { power } from '../../lab/core/power';
import type { Lab } from '../../lab/core/run';
import { coreOf } from '../../lab/core/state';
import type { Save } from '../../meta';
import { labOpen } from '../../opens';
import * as platform from '../../platform';
import { streakDouble } from '../../shopping';
import { today } from '../../daily';
import * as tele from '../../telemetry';
import { event } from '../../funnel';
import { wireBoard } from '../board';
import { fillLive } from '../liveSlot';
import { fillMp } from '../mpSlot';
import { icon } from '../icons';
import { scrollHint } from '../scrollHint';
import { openPage } from '../subpage';
import { wireCard, type TitleCardActions } from '../titleCard';
import { deptIcon } from './deptIcons';
import { marks, nextDoor, nextLine } from './lobbyNext';
import { moreParts } from './lobbyParts';

const w = wordsOf<LobbyKey>('lobby');
/** A department's name, in the player's language. */
export const deptName = (id: Shell['id']): string => w(id as LobbyKey);

/** The page while it is open: drawn again with the card, closed when the player leaves the title. */
let open: { el: HTMLElement; close: () => void } | null = null;
/** The lab, once its rules are in; null while no department is open to this save. */
let lab: Lab | null = null;
let strips: StripModule[] = [];

export function closeLobby(): void {
  open?.close();
  open = null;
}

/** The streak's double-up ad is on offer today. */
const adUp = (save: Save): boolean =>
  !save.streak.doubled && save.streak.pay > 0 && save.streak.day === today() && platform.rewardedReady();

/** The departments: what the player has, and a plate for each door that is open. */
function deptParts(l: Lab, save: Save): string {
  const now = gameNow();
  const open = l.doors(save, now).map((s) => s.id);
  const plates = [...marks(open, doorsOf(save).seen, (id) => l.dot(save, id, now))]
    .map(
      ([id, cls]) =>
        `<button class="shift dept${cls}" data-dept="${id}"><span>${deptIcon(id)} ${deptName(id)}</span></button>`,
    )
    .join('');
  const next = nextDoor(save.races);
  const door = next ? `<p class="labdoor">${icon('lock')} ${w('nextDoor', { n: num(next) })}</p>` : '';
  const have = `<p class="labhave"><span>${coreWord('power')} <b>${num(power(l, save, now))}</b></span><span>${coreWord('data')} <b>${num(coreOf(save).data)}</b></span></p>`;
  return `<section class="grp depts"><div class="cuphead">${w('depts')}</div>${have}<div class="labnext"></div><div class="labstrips"></div><div class="tiles mini">${plates}${door}</div></section>`;
}

/** Wire what only the lobby has; the card's own buttons are `wireCard`'s. */
function wire(body: HTMLElement, save: Save, on: TitleCardActions, redraw: () => void): void {
  wireCard(body, save, on, redraw);
  const btn = (sel: string, fn: () => void): void => {
    const b = body.querySelector<HTMLElement>(sel);
    if (b) b.onclick = () => on.onTitle() && fn();
  };
  /** An action that leaves the title: this page goes first, so it isn't left over the race. */
  const away = (sel: string, fn: () => void): void =>
    btn(sel, () => {
      closeLobby();
      fn();
    });
  const x2 = body.querySelector<HTMLButtonElement>('.x2:not(.stopgo)');
  if (x2) streakDouble(save, x2, redraw);
  away('.shiftgo', on.shift);
  away('.freego', () => on.free());
  away('.stopgo', on.stop);
  away('.launchgo', on.launch);
  // S11: the profile, in its own chunk
  btn('.profgo', () => {
    void load('profile', () => Promise.all([import('../profilePage'), loadLate()])).then(
      (r) => r && on.onTitle() && r[0].openProfile(on.app, save),
    );
  });
  // S14: the achievements are the first page of the book (src/view/bookPage.ts), in its own chunk
  btn('.achsgo', () => {
    void load('book', () => import('../bookPage')).then((m) => m?.openBook(on.app, save, on.ach));
  });
  const cal = body.querySelector<HTMLElement>('.calgo');
  if (cal) {
    cal.onclick = (e) => {
      // the double-up ad sits in the row: its tap is its own
      if (on.onTitle() && !(e.target as HTMLElement).closest('.x2'))
        void load('week', () => import('../weekPage')).then((m) => m?.openCalendar(on.app, save));
    };
    cal.onkeydown = (e) => {
      if (e.target === cal && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        cal.click();
      }
    };
  }
  wireBoard(body, on.app);
  for (const b of body.querySelectorAll<HTMLButtonElement>('.dept'))
    b.onclick = () => {
      const id = b.dataset.dept as Shell['id'];
      if (on.onTitle()) void openDept(id, save, on.app, redraw);
    };
}

/** The lobby's own line, then the departments', over the plates. */
function fillStrips(body: HTMLElement, l: Lab, save: Save, on: TitleCardActions, redraw: () => void): void {
  const box = body.querySelector('.labstrips');
  const host: Host = {
    app: on.app,
    save,
    changed: () => l.stored(save, redraw),
    go: (id) => void openDept(id, save, on.app, redraw),
  };
  const slot = body.querySelector('.labnext');
  void nextLine(l, host, gameNow()).then((el) => el && slot?.replaceChildren(el));
  for (const m of strips)
    try {
      const el = m.strip(host);
      if (el) box?.append(el);
    } catch (e) {
      // reported by the window's handler (src/errorReport.ts); the lobby stands without that line
      queueMicrotask(() => {
        throw e;
      });
    }
}

/** Draw the page's body (again, when the card is drawn again under it). */
export function refillLobby(save: Save, on: TitleCardActions, redraw: () => void): void {
  if (!open?.el.isConnected) {
    open = null;
    return;
  }
  const body = open.el.querySelector<HTMLElement>('.pbody');
  if (!body) return;
  const ad = adUp(save);
  body.innerHTML = `<div class="morebody">${lab ? deptParts(lab, save) : ''}${moreParts(save, ad)}</div>`;
  if (ad) tele.adOffer('streak_double');
  if (lab) fillStrips(body, lab, save, on, redraw);
  wire(body, save, on, redraw);
  fillLive(body, save, {
    app: on.app,
    onTitle: on.onTitle,
    ride: (f) => {
      closeLobby();
      on.free(f);
    },
    redraw,
  });
  fillMp(body, () => {
    closeLobby();
    on.online();
  });
}

/** The lab's rules, words and strips, when it is open to this save. */
async function fetchLab(save: Save): Promise<void> {
  lab = null;
  strips = [];
  if (!labOpen(save)) return;
  const l = await readyLab(save);
  const doors = l.doors(save, gameNow());
  if (!doors.length) return;
  const got = await Promise.all(
    doors.map((s) => (s.strip ? load(`lab.${s.id}.strip`, s.strip, { loud: false }) : null)),
  );
  strips = got.filter((m): m is StripModule => m !== null);
  lab = l;
}

/** T06: a screen of its own over the title (its Back, or the backdrop, closes it). */
export async function openLobby(save: Save, on: TitleCardActions, redraw: () => void): Promise<void> {
  // U07a (§3.3.158): the groups' names are late words, almost always in by now (src/i18n/late.ts)
  await Promise.all([loadLate(), fetchLab(save)]);
  if (!on.onTitle()) return;
  closeLobby();
  if (lab) onPage('lobby', on.app);
  open = openPage(on.app, lab ? t('lab') : t('more'), '');
  open.el.classList.add('morepage');
  scrollHint(open.el);
  if (lab) event('lab_open', { dept: 'lobby', new: 0 });
  refillLobby(save, on, redraw);
  open.el.querySelector<HTMLButtonElement>('.back')?.focus({ preventScroll: true });
}
