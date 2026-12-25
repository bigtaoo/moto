// X01: what the player sees while the save is not being kept: a note that says what a reload would lose, with "try
// again", and a warning sign in the title card's corner that stays until a write lands and opens the note again.
//
// The note opens by itself once a session. It never stands over a race or a page: it waits for the title or the
// results, and one that was up long enough to be read does not come back after the race that took it down.

import '../style.savenote.css';
import { t } from '../i18n';
import { tl } from '../i18n/late';
import { currentScreen } from '../funnel';
import { retrySave } from '../saveRetry';
import { store } from '../saveStore';
import { icon } from './icons';

const TICK_MS = 500;
/** Ticks on screen after which the note counts as read. */
const READ = 8;

let note: HTMLElement | null = null;
let timer: ReturnType<typeof setInterval> | undefined;
let popped = false;
let open = false;
let seen = 0;
let busy = false;

const button = (cls: string, html: string, label: string, tap: () => void): HTMLButtonElement => {
  const b = document.createElement('button');
  b.className = cls;
  b.innerHTML = html;
  if (label) b.setAttribute('aria-label', label);
  b.onclick = tap;
  return b;
};

function build(): HTMLElement {
  const el = document.createElement('div');
  el.className = 'savenote';
  el.setAttribute('role', 'status');
  el.append(
    document.createElement('p'),
    button('shift again', t('loadRetry'), '', () => void again()),
    button('iconbtn shut', '&times;', t('back'), () => {
      open = false;
      saveNote();
    }),
  );
  document.body.append(el);
  return el;
}

/** The player's "try again": the button rests until the answer, which takes the note away or shakes it. */
async function again(): Promise<void> {
  if (busy) return;
  busy = true;
  note?.classList.remove('no');
  saveNote();
  const ok = await retrySave();
  busy = false;
  saveNote();
  if (!ok) note?.classList.add('no');
}

/** Where the note may stand: the title and the results, with no page, launch or settings over them. */
const clear = (): boolean =>
  /^(title|results)$/.test(currentScreen()) &&
  !document.querySelector('.overlay.subpage, .launch, #paused:not(.hidden)');

/** The sign in the title's corner. Every drawing of the card wipes it. */
function mark(on: boolean): void {
  const old = document.querySelector('.savemark');
  if (!on) return old?.remove();
  if (old) return;
  document.querySelector('#titleinfo .optsgo')?.after(
    button('iconbtn savemark', icon('warn'), t('savesOff'), () => {
      open = true;
      seen = 0;
      saveNote();
    }),
  );
}

/** Bring the note and the sign in line with the store. */
export function saveNote(): void {
  const what = store.trouble;
  mark(!!what);
  if (!what) {
    clearInterval(timer);
    timer = undefined;
    open = false;
    note?.remove();
    note = null;
    return;
  }
  timer ??= setInterval(saveNote, TICK_MS); // the screens do not say when they change
  if (!popped && clear()) popped = open = true;
  if (currentScreen() === 'race' && seen >= READ) open = false;
  const show = open && clear();
  if (!show && !note) return;
  note ??= build();
  const p = note.firstElementChild as HTMLElement;
  const text = tl(what === 'save' ? 'saveLost' : 'saveCopy');
  if (p.textContent !== text) p.textContent = text; // written again it would be read out again
  (note.children[1] as HTMLButtonElement).disabled = busy;
  note.classList.toggle('on', show);
  note.classList.toggle('top', currentScreen() === 'results');
  if (show) seen++;
}
