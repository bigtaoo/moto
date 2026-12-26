// G08: the idle money as the lobby's strip and the sponsors' page both show it: what is in the purse, one tap to
// take it, and the ad that doubles it. The amount is worked out when it is drawn and again when it is taken.

import '../../style.sponsor.css';
import { gameNow } from '../../clock';
import { cue } from '../../cues';
import { money, num } from '../../i18n';
import { wordsOf } from '../../i18n/lab';
import type { SponsorKey } from '../../i18n/lab/sponsor/en.sponsor';
import { tl } from '../../i18n/late';
import type { Host, LabSave } from '../../lab/core/dept';
import { DOUBLE_FROM, purse, TAKE_FROM } from '../../lab/sponsor/idle';
import { firstPrize, reps } from '../../lab/sponsor/record';
import { idleMore, take } from '../../lab/sponsor/rules';
import { idlePay } from '../../lab/sponsor/terms';
import { icon } from '../icons';
import { tap } from '../patch';
import { deptIcon } from './deptIcons';
import { adOpen, noAd, offer, watch } from './labAd';

const w = wordsOf<SponsorKey>('sponsor');

/** What was taken a moment ago, shown once in the place of the button. */
let just = 0;

export function purseHtml(save: LabSave): string {
  const now = gameNow();
  const p = purse(save, now, idleMore(save, now));
  const some = p.hours >= TAKE_FROM && p.cash > 0;
  const twice = p.hours >= DOUBLE_FROM && p.cash > 0 && adOpen(save, 'idle_double');
  if (twice) offer('idle_double');
  const got = just;
  just = 0;
  // full: that it earns no more is the news, not how much it earned an hour
  const how = p.full
    ? w('full')
    : `${w('perHour', { n: money(idlePay(firstPrize(save), 1, reps(save))) })} · ${w('fullIn', { n: num(Math.max(1, Math.ceil(p.left / 3_600_000))) })}`;
  return (
    `<div class="sppurse${p.full ? ' full' : ''}"><span class="spsign">${deptIcon('sponsor')}</span>` +
    `<div class="spsum"><b>${w('idle')}</b><strong>${got ? `+${money(got)}` : money(p.cash)}</strong>` +
    `<small>${how}</small></div>` +
    (some
      ? `<div class="spgo"><button class="x2 sptake">${tl('bkTake')}</button>${
          twice
            ? `<button class="x2 sptwice" aria-label="${tl('double', { n: p.cash })} (${tl('watchAd')})">${icon('play')} ×2</button>`
            : ''
        }</div>`
      : '') +
    `</div>${noAd('idle_double')}`
  );
}

/** Wire what `purseHtml` drew in `el`. `redraw` draws `el` again, before the lobby behind it: the first to be
 *  drawn says what was taken. */
export function wirePurse(el: HTMLElement, host: Host, redraw: () => void): void {
  const { save } = host;
  const done = (): void => {
    redraw();
    host.changed();
  };
  const take1 = el.querySelector<HTMLButtonElement>('.sptake');
  const take2 = el.querySelector<HTMLButtonElement>('.sptwice');
  if (take1)
    tap(take1, () => {
      just = take(save);
      if (just) cue('coin');
      done();
    });
  if (take2)
    tap(take2, () => {
      // the plain one is dead under the ad too: what is taken while it runs cannot be doubled
      void watch(save, 'idle_double', el, () => {
        just = take(save, true);
        return just > 0;
      }).then((ok) => {
        if (ok) cue('coin');
        done();
      });
    });
}
