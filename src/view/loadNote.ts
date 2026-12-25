// T02 (§3.3.118): the note a chunk that failed to load leaves on screen (src/lazy.ts). It sits at the foot of
// the screen, out of the sight line, says what happened and that a tap tries again, and goes after a few
// seconds; where nothing else on screen can ask again (the results), it carries its own button.

import { t } from '../i18n';

let el: HTMLElement | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;

/** §3.3.216: the race it stood in the way of is on, or a page is opening where it lies. */
export const noteOff = (): void => el?.classList.remove('on');

/** Show (or refresh) the note. `retry`: the note's own button, which hides it and tries again; `text`: what it says
 *  in place of "couldn't load that". */
export function loadNote(retry?: () => void, text?: string): void {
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
  if (retry) {
    const b = document.createElement('button');
    b.textContent = t('loadRetry');
    b.onclick = () => {
      note.classList.remove('on');
      retry();
    };
    note.appendChild(b);
  }
  note.classList.add('on');
  clearTimeout(timer);
  // one with a button stays until it is used: it is the only way on
  if (!retry) timer = setTimeout(() => note.classList.remove('on'), 4500);
}
