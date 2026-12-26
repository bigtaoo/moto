// X06: the first line of text in a size or a weight that has not been on the screen makes the browser get that cut of the
// font ready: 5 to 18 ms with the processor slowed four times, in the middle of laying a page out. The departments use a
// dozen that the lobby and the title do not, so they are made ready while the lobby stands there, one to a frame.

import { after } from '../inTurn';

const CUTS =
  '900 22,900 18,900 17,900 16,900 14,900 13,900 12,800 14,800 13,800 11,700 14,700 13,700 12,700 12 italic,700 13 italic,900 20,900 24'.split(
    ',',
  );
/** Letters of the system's font, and digits, which have one of their own (src/style.css). */
const LETTERS = 'Aa 12';

let left = CUTS;

/** Make the letters ready, once in a session, and stop when `on` is gone: the next lobby goes on from there. */
export function letters(on: HTMLElement): void {
  if (!left.length) return;
  const el = document.createElement('i');
  el.setAttribute('aria-hidden', 'true');
  el.style.cssText = 'position:absolute;top:0;visibility:hidden;font-style:normal';
  el.textContent = LETTERS;
  on.append(el);
  const next = (): void => {
    const [cut] = left;
    if (!cut || !el.isConnected) return el.remove();
    left = left.slice(1);
    const [weight, size, style = 'normal'] = cut.split(' ');
    el.style.fontWeight = weight;
    el.style.fontSize = `${size}px`;
    el.style.fontStyle = style;
    after(next);
  };
  after(next);
}
