// G09: the crash lab's lobby, the page behind the title's More button: the departments that are open, then what
// the More page always held (src/view/lab/lobbyParts.ts). Before race 2 (`labOpen`, src/opens.ts) it is the
// More page as it was. A department's page is laid over it, so closing that one
// comes back here.
//
// A department puts itself here by being open and having a page: its plate wears its icon, its name, a
// ring until the player has been in, and a dot when something waits (src/view/lab/lobbyNext.ts: one ring at a
// time when many are new). One with a line for the top of the lobby
// (`Shell.strip`) gets that too. No department's name appears in this file.
//
// §3.3.216: everything it draws with is asked for at once, and it opens with what is in after `HOLD_MS`: a plate
// whose department's rules are still on their way is dim and has no mark, and a tap on it asks for them aloud
// (`openDept`). What comes later is drawn in then.

import { bookHas } from '../../book';
import '../../style.lobby.css';
import { load } from '../../lazy';
import { gameNow, holding } from '../../clock';
import { t, num } from '../../i18n';
import { loadLate, tl } from '../../i18n/late';
import { coreWord, loadWords, wordsOf } from '../../i18n/lab';
import type { LobbyKey } from '../../i18n/lab/lobby/en.lobby';
import type { DeptId, Host, Shell, StripModule } from '../../lab/core/dept';
import { seenOf } from '../../lab/core/doors';
import { onPage, openDept, readyLab, waitNote } from '../../lab/core/open';
import { power } from '../../lab/core/power';
import { lab as game, type Lab } from '../../lab/core/run';
import { coreOf } from '../../lab/core/state';
import type { Save } from '../../meta';
import { labOpen } from '../../opens';
import * as platform from '../../platform';
import { streakDouble } from '../../shopping';
import { today } from '../../daily';
import * as tele from '../../telemetry';
import { event } from '../../funnel';
import { wireBoard } from '../board';
import { fillLive, liveSoon } from '../liveSlot';
import { fillMp } from '../mpSlot';
import { loadNote, noteOff } from '../loadNote';
import { icon } from '../icons';
import { scrollHint } from '../scrollHint';
import { storeSeen } from '../storeSeen';
import { drawn } from '../drawn';
import { soon } from '../inTurn';
import { openPage } from '../subpage';
import { wireCard, type TitleCardActions } from '../titleCard';
import { deptIcon } from './deptIcons';
import { letters } from './letters';
import { marks, nextDoor, nextLine } from './lobbyNext';
import { moreParts } from './lobbyParts';
import { newsDoor } from './newsDoor';
import { starterLine, storeDoor } from './storeDoor';

const w = wordsOf<LobbyKey>('lobby');
/** A department's name, in the player's language. */
export const deptName = (id: Shell['id']): string => w(id as LobbyKey);

/** The page while it is open: drawn again with the card, closed when the player leaves the title. */
let open: { el: HTMLElement; close: () => void } | null = null;
/** The lab, once its words are in; null while no department is open to this save. */
let lab: Lab | null = null;
/** The first pays are made, and every rule is in: the numbers and the lines over the plates can be read. */
let ready = false;
const strips = new Map<DeptId, StripModule>();
/** The longest the page waits for all of its chunks before it opens with what is in, ms. */
const HOLD_MS = 1200;

export function closeLobby(): void {
  open?.close();
  open = null;
}

/** The streak's double-up ad is on offer today. */
const adUp = (save: Save): boolean =>
  !save.streak.doubled && save.streak.pay > 0 && save.streak.day === today() && platform.rewardedReady('streak_double');

/** The departments: what the player has, and a plate for each door that is open. */
function deptParts(l: Lab, save: Save): string {
  const now = gameNow();
  const open = l.doors(save, now).map((s) => s.id);
  const plates = [...marks(open, seenOf(save), (id) => l.dot(save, id, now))]
    .map(
      ([id, cls]) =>
        `<button class="shift dept${l.has(id) ? cls : ' wait'}" data-dept="${id}"><span>${deptIcon(id)} ${deptName(id)}</span></button>`,
    )
    .join('');
  const next = nextDoor(save.races);
  const door = next ? `<p class="labdoor">${icon('lock')} ${w('nextDoor', { n: num(next) })}</p>` : '';
  const have = !ready
    ? ''
    : `<p class="labhave"><button class="powgo">${coreWord('power')} <b>${num(power(l, save, now))}</b></button><span>${coreWord('data')} <b>${num(coreOf(save).data)}</b></span></p>`;
  return `<section class="grp depts"><div class="cuphead">${w('depts')}</div>${have}<div class="labnext"></div><div class="shopline"></div><div class="labstrips"></div><div class="tiles mini">${plates}${door}</div></section>`;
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
  // P12: what the power is made of
  btn('.powgo', () => {
    void load('lab.power', () => import('./powerPage')).then((m) => m?.openPower(on.app, save));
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
}

/** Each department's plate opens it. */
function wireDepts(body: HTMLElement, save: Save, on: TitleCardActions, redraw: () => void): void {
  for (const b of body.querySelectorAll<HTMLButtonElement>('.dept'))
    b.onclick = () => {
      const id = b.dataset.dept as Shell['id'];
      if (!on.onTitle()) return;
      void openDept(id, save, on.app, redraw).then((up) => {
        if (!up || ready || !game.whole) return;
        ready = true; // the tap brought the rules, and the first pays with them
        refillLobby(save, on, redraw);
      });
    };
}

/** The lobby's own line, then the departments', over the plates: each in a task of its own (X06). What stood in their
 *  places before stays there meanwhile. */
function fillStrips(body: HTMLElement, l: Lab, save: Save, on: TitleCardActions, redraw: () => void): void {
  const box = body.querySelector('.labstrips');
  const host: Host = {
    app: on.app,
    save,
    changed: () => l.stored(save, redraw),
    go: (id) => void openDept(id, save, on.app, redraw),
  };
  const slot = body.querySelector('.labnext');
  soon(() => {
    if (!slot?.isConnected) return;
    const lines: HTMLElement[] = [];
    for (const { id } of l.doors(save, gameNow()))
      try {
        const el = strips.get(id)?.strip(host);
        if (el) lines.push(el);
      } catch (e) {
        // reported by the window's handler (src/errorReport.ts); the lobby stands without that line
        queueMicrotask(() => {
          throw e;
        });
      }
    box?.replaceChildren(...lines);
    drawn();
    soon(() => {
      if (!slot.isConnected) return;
      void nextLine(l, host, gameNow()).then((el) => {
        slot.replaceChildren(...(el ? [el] : []));
        drawn();
        letters(body);
      });
    });
  });
}

/** X04: with the clock held (src/clock.ts) the Race sign's one line says what lets it go, in place of the race
 *  that is next: here, because these words are not in the first screen's code. */
function sayHeld(on: TitleCardActions): void {
  void loadLate().then(() => {
    const best = document.getElementById('best');
    if (best && on.onTitle() && holding()) best.textContent = tl('dayHeld');
  });
}

/** §3.3.262: the title's way in here has the dot when a finished page of the book has a prize: that rule reads every
 *  look in the game, so it is asked once this code is there. The departments' dot is src/view/titleCard.ts `labDot`. */
export function bookDot(save: Save, info: ParentNode): void {
  if (bookHas(save)) info.querySelector('.morego')?.classList.add('has');
}

/** Draw the page's body (again, when the card is drawn again under it). */
export function refillLobby(save: Save, on: TitleCardActions, redraw: () => void): void {
  if (holding()) sayHeld(on);
  storeSeen();
  if (!open?.el.isConnected) {
    open = null;
    return;
  }
  const body = open.el.querySelector<HTMLElement>('.pbody');
  if (!body) return;
  const root = body.querySelector<HTMLElement>('.morebody') ?? document.createElement('div');
  root.className = 'morebody';
  if (!root.isConnected) body.replaceChildren(root);
  if (!lab) return void drawMore(root, save, on, redraw);
  const l = lab;
  // X06: the departments first and the rest a task later, each laid out on its own; what stood there stays meanwhile
  const were = stood(root, ['.labnext', '.labstrips']);
  root.querySelector('.depts')?.remove();
  root.insertAdjacentHTML('afterbegin', deptParts(l, save));
  if (ready) were(root);
  wireDepts(root, save, on, redraw);
  starterLine(open.el, save, on, redraw); // P08
  drawn();
  soon(() => {
    if (!root.isConnected) return;
    drawMore(root, save, on, redraw);
    newsDoor(body, save, on, redraw); // P15
    storeDoor(body, save, on, redraw); // P08
    if (ready) soon(() => root.isConnected && fillStrips(root, l, save, on, redraw));
  });
}

/** What stands in the places `at` now; the answer puts it back there after they were written again. */
function stood(root: HTMLElement, at: string[]): (root: HTMLElement) => void {
  const were = at.map((s) => [s, [...(root.querySelector(s)?.childNodes ?? [])]] as const);
  return (to) => were.forEach(([s, was]) => to.querySelector(s)?.append(...was));
}

/** The lower part of the page: what the More page held. */
function drawMore(root: HTMLElement, save: Save, on: TitleCardActions, redraw: () => void): void {
  const ad = adUp(save);
  const were = stood(root, ['.liveslot', '.trkslot']);
  for (const g of root.querySelectorAll(':scope > .grp:not(.depts)')) g.remove();
  root.insertAdjacentHTML('beforeend', moreParts(save, ad));
  were(root);
  if (ad) tele.adOffer('streak_double');
  wire(root, save, on, redraw);
  fillLive(root, save, {
    app: on.app,
    onTitle: on.onTitle,
    ride: (f) => {
      closeLobby();
      on.free(f);
    },
    redraw,
  });
  fillMp(root, () => {
    closeLobby();
    on.online();
  });
  drawn();
}

/** The lab's rules, words and strips, when it is open to this save, all at once. */
async function fetchLab(save: Save): Promise<void> {
  lab = null;
  ready = false;
  strips.clear();
  if (!labOpen(save)) return;
  const asked = new Set<DeptId>();
  const lines = () =>
    Promise.all(
      game.doors(save, gameNow()).map(async ({ id, strip }) => {
        if (!strip || asked.has(id)) return;
        asked.add(id);
        const m = await load(`lab.${id}.strip`, strip, { loud: false });
        if (m) strips.set(id, m);
      }),
    );
  await Promise.all([
    Promise.all([loadWords('core'), loadWords('lobby')]).then(() => {
      if (w('depts') && game.doors(save, gameNow()).length) lab = game;
    }),
    lines(), // of the doors that open by the races run
    readyLab(save).then((l) => {
      ready = l.whole;
      return lines(); // and of those the rules open
    }),
  ]);
}

waitNote.say = () => loadNote(undefined, tl('labWait')); // X02: a department's plate that waits for its page
waitNote.off = noteOff;

/** T06: a screen of its own over the title (its Back, or the backdrop, closes it). */
export async function openLobby(save: Save, on: TitleCardActions, redraw: () => void): Promise<void> {
  // U07a (§3.3.158): the groups' names are late words, almost always in by now (src/i18n/late.ts)
  let all = false;
  const rest = Promise.all([loadLate(), fetchLab(save), liveSoon(save)]).then(() => {
    all = true;
  });
  await Promise.race([rest, new Promise((r) => setTimeout(r, HOLD_MS))]);
  if (!on.onTitle()) return;
  closeLobby();
  const here = labOpen(save) && game.doors(save, gameNow()).length > 0;
  if (here) onPage('lobby', on.app);
  noteOff(); // it would lie over the plates; Race says it again
  open = openPage(on.app, here ? t('lab') : t('more'), '');
  open.el.classList.add('morepage');
  scrollHint(open.el);
  if (here) event('lab_open', { dept: 'lobby', new: 0 });
  refillLobby(save, on, redraw);
  const { el } = open;
  el.querySelector<HTMLButtonElement>('.back')?.focus({ preventScroll: true });
  if (!all) void rest.then(() => open?.el === el && refillLobby(save, on, redraw));
}
