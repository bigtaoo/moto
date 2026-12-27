// Achievements paid out, and the streak's double-pay ad. What the garage's buttons spend is src/shopActions.ts.

import { storeSave, type Save } from './meta';
import type { Unlocked } from './rewards';
import * as funnel from './funnel';
import * as platform from './platform';
import { cue } from './cues';

/** Count achievements just won (the caller shows them). */
export function counted(save: Save, got: Unlocked[]): Unlocked[] {
  for (const a of got) funnel.event('achievement', { id: a.id, n: save.ach.length, cash: a.pay });
  if (got.length) cue('coin');
  return got;
}

/** The title card's "watch an ad, double today's streak pay" button. */
export function streakDouble(save: Save, btn: HTMLButtonElement, redraw: () => void): void {
  btn.onclick = () => {
    btn.disabled = true;
    void platform.showRewarded('streak_double').then((ok) => {
      if (ok && !save.streak.doubled) {
        save.cash += save.streak.pay;
        save.streak.doubled = true;
        storeSave(save);
        cue('coin');
      }
      redraw();
    });
  };
}
