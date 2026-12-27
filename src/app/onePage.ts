// §3.3.261: the game open in two tabs. The one without the pen (src/pen.ts) stands still behind a notice that says
// where the game is, with a button to go on here: it takes the pen back and reads the save again. Nothing earned
// elsewhere meanwhile: the page goes on where it stood, race and all. Otherwise it starts over on the new save.
// A chunk of its own, fetched at the boot beside the Bridge: the first screen has no room for it.

import type { Director } from './director';
import { Pen } from '../pen';
import { store } from '../saveStore';
import { storeSave } from '../meta';
import { paidUp } from '../raceEnd';
import { within } from '../within';
import { hold } from '../view/audio';
import { loadLate, tl } from '../i18n/late';
import { t } from '../i18n';
import { need } from '../view/dom';

/** How long a page that is stopped has for the counts of a race just over, and then for its writes, ms: together
 *  less than src/pen.ts waits for the answer. */
const OWED_MS = 1100;
const WRITE_MS = 1000;
/** How often a page in a multiplayer room looks whether that is over, ms: the notice waits for it. */
const ROOM_MS = 500;

/** What every launch writes, whether or not anything was played. */
const LAUNCH = ['at', 'clock', 'clockLeft', 'sessions'] as const;

const alike = (a: unknown, b: unknown): boolean => {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  const [x, y] = [a, b] as Record<string, unknown>[];
  const keys = Object.keys(x);
  return keys.length === Object.keys(y).length && keys.every((k) => k in y && alike(x[k], y[k]));
};

/** Whether two saves differ in nothing but what a launch writes. */
export function samePlay(a: string | null, b: string | null): boolean {
  if (a === null || b === null) return false;
  try {
    const [x, y] = [a, b].map((j) => {
      const o = JSON.parse(j) as Record<string, unknown>;
      for (const k of LAUNCH) delete o[k];
      return o;
    });
    return alike(x, y);
  } catch {
    return false;
  }
}

/** In a room, or in a race out of one: other people are waiting there. */
const inRoom = (): boolean => !!document.querySelector('.mppage, .mpon');

/**
 * Before the save is read: this page takes the pen, or finds that pens are not to be had here. `late`: this chunk
 * came when the game had already started without it, so the save it read may be an old one by now.
 */
export async function takePen(d: Director, late = false): Promise<void> {
  if (typeof BroadcastChannel !== 'function' || !navigator.locks?.request) return;
  let note: HTMLElement | null = null;
  let room: ReturnType<typeof setInterval> | undefined;
  /** The last save another page wrote while this one stood. */
  let heard: string | null = null;

  const words = (): void => {
    if (!note) return;
    need(note, 'p').textContent = tl('awayNote') || t('savesOff');
    need(note, 'button').textContent = tl('awayHere') || t('reload');
  };

  /** Stand still and say why. */
  const stop = (): void => {
    if (note) return;
    if (inRoom()) {
      room ??= setInterval(stop, ROOM_MS);
      return;
    }
    clearInterval(room);
    room = undefined;
    d.flow.away = true;
    d.setPaused(true);
    hold('away', true);
    const el = (note = document.createElement('div'));
    el.className = 'overlay blocker';
    el.innerHTML = '<div class="card small" role="alertdialog"><p></p><button class="primary"></button></div>';
    const b = need<HTMLButtonElement>(el, 'button');
    b.onclick = () => void come();
    words();
    void loadLate().then(words);
    d.parts.app.inert = true; // no key and no pad reaches what is under it
    document.body.appendChild(el);
    b.focus({ preventScroll: true });
  };

  const come = async (): Promise<void> => {
    const b = note?.querySelector('button');
    if (b) b.disabled = true;
    await pen.take();
    if (!pen.mine) return void (b && (b.disabled = false)); // a third page was quicker
    const now = await store.peek();
    if (!pen.mine) return void (b && (b.disabled = false));
    const same = now === store.last || samePlay(now, store.last);
    if (!same || (heard !== null && !samePlay(heard, store.last))) {
      // never out of a room: written nothing until it is over, then the notice
      return !note && inRoom() ? stop() : location.reload();
    }
    const was = (JSON.parse(heard ?? now ?? 'null') ?? {}) as Record<string, unknown>;
    for (const k of LAUNCH) if (k in was) Object.assign(d.save, { [k]: was[k] });
    heard = null;
    store.hush(false);
    storeSave(d.save);
    clearInterval(room);
    room = undefined;
    // a race that began behind the notice too: the player starts it, not the clock (without one: a room, never paused)
    if (note) d.setPaused(true);
    note?.remove();
    note = null;
    d.parts.app.inert = false;
    d.flow.away = false;
    hold('away', false);
  };

  const pen = new Pen(
    {
      async hand() {
        stop();
        await within(paidUp(), OWED_MS, 'the counts').catch(() => {});
        await within(store.settled(), WRITE_MS, 'the save').catch(() => {});
        store.hush(true);
      },
      lost() {
        store.hush(true);
        stop();
      },
      back: () => void come(),
      heard: (json) => void (heard = json),
      hidden: () => document.hidden,
    },
    navigator.locks,
    () => new BroadcastChannel('dummy-brawl'),
  );
  store.onWrite = (json) => {
    heard = null;
    pen.wrote(json);
  };
  document.addEventListener('visibilitychange', () => {
    words(); // a tab that opened in the background read its save's language after the notice was up
    pen.look();
  });
  addEventListener('pageshow', (e) => {
    if (!e.persisted || !pen.drop()) return;
    store.hush(true);
    stop();
    void come();
  });
  if (!late) return void (await pen.start());
  // what this page wrote so far goes to the storage first, then nothing until the save there is known to be its own
  await within(store.settled(), WRITE_MS, 'the save').catch(() => {});
  store.hush(true);
  const pens = await pen.start();
  if (pen.mine) return come();
  if (pens) return; // it stands behind the notice
  store.hush(false);
  storeSave(d.save);
}
