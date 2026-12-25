// A screen that comes up over the end of a race: the player's thumb or Space may still be on the ride. For this long
// its way on does not count (src/view/resultsScreen.ts; §3.3.217: the lab's four races, whose page is the results).

/** How long the screen is up before a tap or key on its main button counts. */
export const ARM_MS = 600;

/** The way to give a page's main button the focus each time it is drawn. `late`: the page came by itself, at the end of
 *  a race, and until it has been up for `ARM_MS` the button is dead, however often it is drawn meanwhile. */
export function armer(late: boolean): (b: HTMLButtonElement | null) => void {
  const from = late ? performance.now() + ARM_MS : 0;
  const take = (b: HTMLButtonElement): void => b.focus({ preventScroll: true });
  return (b) => {
    if (!b) return;
    const left = from - performance.now();
    if (left <= 0) return take(b);
    b.disabled = true;
    // nor does the page's Back have it meanwhile: Space would go home (src/view/subpage.ts gives it the focus)
    (globalThis.document?.activeElement as HTMLElement | null)?.blur?.();
    setTimeout(() => {
      if (b.isConnected === false) return; // drawn again meanwhile, or the page left
      b.disabled = false;
      take(b);
    }, left);
  };
}
