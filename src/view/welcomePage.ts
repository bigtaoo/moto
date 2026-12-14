// T11 (§3.3.134): the welcome back's page. src/view/liveSlot.ts fetches this once a day; it notes the day
// (src/welcome.ts `visit`) and, for a player back after three days or more, opens a page over the title:
// the gift, already paid, and the short goal that pays again. One button closes it.

import { openPage } from './subpage';
import { icon } from './icons';
import { money } from '../i18n';
import { tl } from '../i18n/late';
import { WB_RACES, WB_DAYS, WB_GOAL_PTS } from '../welcome';
import { welcomeBack } from '../liveTake';
import type { Save } from '../meta';
import { cue } from '../cues';
import '../style.collect.css';
import '../style.live.css';

export function welcome(save: Save, app: HTMLElement, redraw: () => void): void {
  const g = welcomeBack(save);
  if (!g) return;
  redraw();
  cue('coin');
  const body = `<div class="wbgift">${icon('star')}<p>${tl('wbAway', { n: g.away })}</p><b>+${money(g.cash)}</b><small>+${money(g.show)} ${tl('showCash')}</small></div>
    <div class="cuphead">${tl('wbGoal')}</div>
    <div class="dc wk"><span>${tl('wbGoalLine', { n: WB_RACES, d: WB_DAYS })}</span><b>0/${WB_RACES}</b><small>+${money(g.goalCash)} · +${WB_GOAL_PTS} ${tl('trkPtsShort')}</small></div>
    <button class="shift wbtake"><span>${icon('play')} ${tl('wbTake')}</span></button>`;
  const page = openPage(app, tl('wbTitle'), body);
  page.el.classList.add('wbpage');
  const b = page.el.querySelector<HTMLButtonElement>('.wbtake');
  if (b) b.onclick = page.close;
}
