// G10: where the licence office leaves the player. Out of overScreens.ts in X02: it is read by the office's page
// only (src/view/lab/licencePage.ts), so it comes with the lab and not with the first screen.
// It works on what it is handed, and knows the app layer by type only (src/layers.test.ts).

import type { OverScreens } from './app/overScreens';
import * as funnel from './funnel';

/** The licence office is done with the player: from wherever it was opened to the title card of the career as it now
 *  is, or (`ride`) on into its next race. */
export function onward(over: OverScreens, ride: boolean): void {
  const { flow, hud, app, titleEl, home, race, save, showTitle, start } = over.c;
  for (const p of app.querySelectorAll('.subpage')) p.remove();
  if (flow.over === 'garage') {
    over.leaveGarage();
    hud.garage?.hide();
    funnel.setScreen('title');
  }
  if (flow.screen !== 'title') {
    hud.results.hide();
    home();
  } else {
    race().build(save());
    titleEl.classList.remove('hidden');
    showTitle();
  }
  if (ride) start();
}
