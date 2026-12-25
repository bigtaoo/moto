// §3.3.217: a button that spends for good asks once more. The first tap turns it red and says so, with the price still on
// it; the second does it; a tap on anything else, and it is what it was. The training ground's way back does it with
// its own code. X03: a key held down is one press, not the second tap (Enter held for 1.5 s spent $23,130).

import '../../style.labpage.css';
import { coreWord } from '../../i18n/lab';

/** Two taps nearer than this are one that slipped. */
export const SLIP_MS = 350;
/** X03: no second tap for this long, and the button is what it was. */
export const ASK_MS = 4000;

let asked: { b: HTMLElement; was: string; at: number } | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;

/** A browser clicks again for each repeat of an Enter held down; the click does not say so, the key does. */
const held = (e: KeyboardEvent): void => {
  if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault();
};

/** Put the button that was asking back. */
function calm(): void {
  const a = asked;
  asked = null;
  clearTimeout(timer);
  document.removeEventListener('click', elsewhere, true);
  document.removeEventListener('keydown', held, true);
  // drawn over meanwhile: it is itself again already
  if (!a?.b.classList.contains('sure')) return;
  a.b.classList.remove('sure');
  a.b.innerHTML = a.was;
}
const elsewhere = (e: Event): void => {
  if (!asked?.b.contains(e.target as Node)) calm();
};

/** Whether this tap on `b` is the one that does it. `price` (html) stays on the button while it asks; `words`: what it
 *  asks, where the page has its own. */
export function sure(b: HTMLElement, price = '', now = performance.now(), words = coreWord('sure')): boolean {
  if (asked?.b === b && b.classList.contains('sure')) {
    if (now - asked.at < SLIP_MS) return false;
    calm();
    return true;
  }
  calm();
  asked = { b, was: b.innerHTML, at: now };
  b.classList.add('sure');
  b.innerHTML = `<span>${words}</span> ${price}`;
  document.addEventListener('click', elsewhere, true);
  document.addEventListener('keydown', held, true);
  timer = setTimeout(calm, ASK_MS);
  return false;
}
