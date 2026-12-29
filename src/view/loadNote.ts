// T02 (§3.3.118): the note a chunk that failed to load leaves on screen (src/lazy.ts). It sits at the foot of
// the screen, out of the sight line, says what happened and that a tap tries again, and goes after a few
// seconds; where nothing else on screen can ask again (the results), it carries its own button.

import { t } from '../i18n';
import { mayStartOver, startOver } from '../startOver';

let el: HTMLElement | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
/** §3.3.265: what did not come when it was asked for. */
const missed = new Set<string>();
/** Counts the notes, so that an answer that is late for one does not touch the next. */
let turn = 0;

/** §3.3.216: the race it stood in the way of is on, or a page is opening where it lies. */
export const noteOff = (): void => el?.classList.remove('on');

/** Show (or refresh) the note. `retry`: the note's own button, which hides it and tries again; `text`: what it says
 *  in place of "couldn't load that". `what`: the chunk's name; the second time for the same one the button reloads the
 *  page, where that costs nothing (src/startOver.ts). */
export function loadNote(retry?: () => void, text?: string, what?: string): void {
  if (typeof document === 'undefined') return;
  if (!el) {
    el = document.createElement('div');
    el.className = 'loadnote';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    document.body.appendChild(el);
  }
  const note = el;
  note.textContent = text || t('loadFail');
  const button = (label: string, act: () => void, kind = ''): void => {
    const b = document.createElement('button');
    b.className = kind;
    b.textContent = label;
    b.onclick = () => {
      note.classList.remove('on');
      act();
    };
    note.querySelector('button')?.remove();
    note.appendChild(b);
  };
  if (retry) button(t('loadRetry'), retry);
  const mine = ++turn;
  if (what && missed.has(what))
    void mayStartOver().then((ok) => {
      if (!ok || mine !== turn || !note.classList.contains('on')) return;
      button(t('reload'), () => void startOver(), 'over');
      clearTimeout(timer); // it stays, as any note with a button
    });
  if (what) missed.add(what);
  note.classList.add('on');
  clearTimeout(timer);
  // one with a button stays until it is used: it is the only way on
  if (!retry) timer = setTimeout(() => note.classList.remove('on'), 4500);
}
