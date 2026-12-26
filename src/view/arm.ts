// A screen that comes up over the end of a race: the player's thumb or Space may still be on the ride. For this long
// its way on does not count (src/view/resultsScreen.ts; §3.3.217: the lab's four races, whose page is the results).

import { drawn, held } from './drawn';

/** How long the screen is up before a tap or key on its main button counts. */
export const ARM_MS = 600;

const deaf = (e: Event): void => {
  e.preventDefault();
  e.stopImmediatePropagation();
};

/** The way to give a page's main button the focus each time it is drawn. `late`: the page came by itself, at the end of
 *  a race, and until it has been up for `ARM_MS` the button is dead, however often it is drawn meanwhile, and nothing
 *  else on it hears a click (X03): not Back, nor what is behind the card, nor the choices of a page with no such button
 *  (a rally stage's: Space on it went back to the title). */
export function armer(late: boolean): (b: HTMLButtonElement | null) => void {
  const from = late ? performance.now() + ARM_MS : 0;
  const take = (b: HTMLButtonElement): void => drawn(b);
  if (late) {
    // a key's click and a pad's come this way too
    document.addEventListener('click', deaf, true);
    setTimeout(() => document.removeEventListener('click', deaf, true), ARM_MS);
  }
  return (b) => {
    const left = from - performance.now();
    if (left <= 0) return b ? take(b) : undefined;
    // src/view/subpage.ts gave it to Back: a key held on until the page is awake would go home
    (held() as HTMLElement | null)?.blur?.();
    drawn(null);
    if (!b) return;
    b.disabled = true;
    setTimeout(() => {
      if (b.isConnected === false) return; // drawn again meanwhile, or the page left
      b.disabled = false;
      take(b);
    }, left);
  };
}
