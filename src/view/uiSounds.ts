// §3.3.163: the interface's sounds. The road signs (§3.3.149-160) made the screens move -- the results board
// drops and bounces, first place's post is driven into the ground and its flag snaps out, a low place's sign
// hangs crooked and swings, a page slides in, the licence gets its stamp -- and none of it made a sound.
// This listens for those animations and sounds each one on the frame it lands, not when it starts; and it
// gives a button press a sound by what the button is. The title stays silent: it is the screen seen most.
// Loaded once audio is unlocked (./audio), in one chunk with the sounds themselves (./synth, vite.config.ts),
// so none of it is on the first screen.

import type { SynthName } from './synth';

/** What this needs of the effects (./voices): the interface sounds and the old all-purpose click. */
export interface UiOut {
  ui(n: SynthName, vol: number, rate?: number, delay?: number): void;
  click(): void;
}

/**
 * The animations that make one sound: which, how loud, and how long after the animation starts it lands.
 * A sign's drop lands at 45% of 320 ms (style.signs.css; the bounce is in the sound); the results card and
 * its place sign start together, and the effects' own dedupe makes those one slam. First place's post hits
 * the ground at 55% of 560 ms (style.road.css); the licence's stamp and a new star (style.mods.css) overshoot
 * about a fifth of the way in (style.licence.css). Tomorrow's gift drops its box and knocks its lid open too, but it opens
 * with the game, before the first tap lets any sound out, so it has none.
 */
const AT: Record<string, [SynthName, number, number]> = {
  signdrop: ['slam', 0.55, 0.144],
  postsmash: ['smash', 0.7, 0.3],
  posthang: ['creak', 0.3, 0],
  signslide: ['slide', 0.25, 0],
  rbstamp: ['stamp', 0.6, 0.1],
  lcstamp: ['stamp', 0.6, 0.1],
};

/** One animation starting: which sound, when. `el` is the animated element (its own, not a pseudo-element's). */
function onAnimation(out: UiOut, name: string, el: Element, pseudo: string): void {
  // the title card drops back in and its signs swing whenever it comes back: the screen seen most stays quiet
  if (el.closest('#title')) return;
  const at = AT[name];
  if (at) out.ui(at[0], at[1], 1, at[2]);
  // first place's flag (::after on .p1)
  else if (name === 'signswing' && pseudo) out.ui('flap', 0.35);
  // calm motion fades the boards in: a page still swishes, the results board still lands
  else if (name === 'signfade') {
    if (el.closest('.subpage')) out.ui('slide', 0.18);
    else if (el.closest('#results')) out.ui('slam', 0.4);
  }
}

/** A button pressed: a sound by what kind of button it is; the rest keep the old click. */
function onPress(out: UiOut, b: Element): void {
  if (b.matches('.primary, .again')) out.ui('press', 0.5);
  else if (b.matches('.back')) out.ui('back', 0.45);
  else if (b.matches('.tg')) {
    // a page that redraws itself on the press leaves this button detached with the old state on it
    const was = b.getAttribute('aria-pressed') === 'true';
    out.ui('toggle', 0.45, (b.isConnected ? was : !was) ? 1.15 : 0.85);
  } else if (b.matches('.tab') || b.parentElement?.matches('.tabs')) out.ui('tab', 0.4);
  else out.click();
}

/** Start listening. Once: ./audio calls it the first time sound is unlocked. */
export function wireUi(out: UiOut): void {
  document.addEventListener('animationstart', (e) => {
    if (e.target instanceof Element) onAnimation(out, e.animationName, e.target, e.pseudoElement);
  });
  document.addEventListener('click', (e) => {
    const b = (e.target as Element).closest?.('button');
    if (b) onPress(out, b);
  });
}
