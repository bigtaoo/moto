// T02 (§3.3.118): the note a chunk that failed to load leaves on screen (src/lazy.ts). It sits at the foot of
// the screen, out of the sight line, says what happened and that a tap tries again, and goes after a few
// seconds; where nothing else on screen can ask again (the results), it carries its own button.

import { t } from '../i18n';

let el: HTMLElement | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;

/** Show (or refresh) the note. `retry`: the note's own button, which hides it and tries again. */
export function loadNote(retry?: () => void): void {
  if (typeof document === 'undefined') return;
  if (!el) {
    el = document.createElement('div');
    el.className = 'loadnote';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    document.body.appendChild(el);
  }
  const note = el;
  note.textContent = t('loadFail');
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
