// §3.3.217: a button that spends for good asks once more. The first tap turns it red and says so, with the price still on
// it; the second does it; a tap on anything else, and it is what it was. The training ground's way back and the rally's
// way out did this before, each in its page's own words.

import '../../style.labpage.css';
import { coreWord } from '../../i18n/lab';

/** Two taps nearer than this are one that slipped. */
export const SLIP_MS = 350;

let asked: { b: HTMLElement; was: string; at: number } | null = null;

/** Put the button that was asking back. */
function calm(): void {
  const a = asked;
  asked = null;
  document.removeEventListener('click', elsewhere, true);
  // drawn over meanwhile: it is itself again already
  if (!a?.b.classList.contains('sure')) return;
  a.b.classList.remove('sure');
  a.b.innerHTML = a.was;
}
const elsewhere = (e: Event): void => {
  if (!asked?.b.contains(e.target as Node)) calm();
};

/** Whether this tap on `b` is the one that does it. `price` (html) stays on the button while it asks. */
export function sure(b: HTMLElement, price = '', now = performance.now()): boolean {
  if (asked?.b === b && b.classList.contains('sure')) {
    if (now - asked.at < SLIP_MS) return false;
    calm();
    return true;
  }
  calm();
  asked = { b, was: b.innerHTML, at: now };
  b.classList.add('sure');
  b.innerHTML = `<span>${coreWord('sure')}</span> ${price}`;
  document.addEventListener('click', elsewhere, true);
  return false;
}
