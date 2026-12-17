// S19 (§3.3.146): tomorrow's gift, taken. src/view/liveSlot.ts `giftCheck` fetches this when the title is
// up on the day the gift is good: it is paid at once (src/liveTake.ts giftTake), and a page over the title
// says what it was, the streak day it rides on, and what a race today puts up for tomorrow. One button
// closes it. A gift gone stale is only dropped (and reported); no page.

import { openPage } from './subpage';
import { icon } from './icons';
import { money } from '../i18n';
import { tl } from '../i18n/late';
import { giftTake } from '../liveTake';
import type { Save } from '../meta';
import { cue } from '../cues';
import '../style.collect.css';
import '../style.live.css';

export function gift(save: Save, app: HTMLElement, redraw: () => void): void {
  const g = giftTake(save);
  if (!g) return;
  redraw();
  cue('coin');
  const streak = `${tl('giftStreak', { n: g.n })}${g.pay > 0 ? ` · +${money(g.pay)}` : ''}`;
  const body = `<div class="wbgift">${icon('star')}<p>${streak}</p><b>+${money(g.cash)}</b></div>
    <div class="dc wk"><span>${tl('giftNext')}</span><b>+${money(g.next)}</b></div>
    <button class="shift wbtake"><span>${icon('play')} ${tl('wbTake')}</span></button>`;
  const page = openPage(app, tl('giftTitle'), body);
  page.el.classList.add('wbpage');
  const b = page.el.querySelector<HTMLButtonElement>('.wbtake');
  if (b) b.onclick = page.close;
}
