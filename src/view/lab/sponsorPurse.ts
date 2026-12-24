// G08: the idle money as the lobby's strip and the sponsors' page both show it: what is in the purse, one tap to
// take it, and the ad that doubles it. The amount is worked out when it is drawn and again when it is taken.

import '../../style.sponsor.css';
import { countAd, type LabAd, labAdLeft } from '../../adCap';
import { gameNow } from '../../clock';
import { cue } from '../../cues';
import { event } from '../../funnel';
import { money, num } from '../../i18n';
import { wordsOf } from '../../i18n/lab';
import type { SponsorKey } from '../../i18n/lab/sponsor/en.sponsor';
import { tl } from '../../i18n/late';
import type { Host, LabSave } from '../../lab/core/dept';
import { DOUBLE_FROM, purse, TAKE_FROM } from '../../lab/sponsor/idle';
import { firstPrize, reps } from '../../lab/sponsor/record';
import { idleMore, take } from '../../lab/sponsor/rules';
import { idlePay } from '../../lab/sponsor/terms';
import { rewardedReady, showRewarded } from '../../platform';
import { icon } from '../icons';
import { deptIcon } from './deptIcons';

const w = wordsOf<SponsorKey>('sponsor');

type Slot = Extract<LabAd, 'idle_double' | 'deal_swap'>;
const offered = new Set<Slot>();
/** `ad_offer` once a session a slot, as src/adSlots.ts does. Sent from here: the type of `adOffer`
 *  (src/telemetry.ts) has no lab slots, and nothing it adds in a race belongs on a page. */
export function offer(slot: Slot): void {
  if (offered.has(slot)) return;
  offered.add(slot);
  event('ad_offer', { placement: slot });
}
/** Show the ad for `slot` and, if it paid, `grant`. The caller draws again either way. */
export async function watch(host: Host, slot: Slot, left: () => boolean, grant: () => boolean): Promise<void> {
  const ok = await showRewarded(slot).catch(() => false);
  if (!ok || !left() || !grant()) return;
  countAd(host.save, slot);
  cue('coin');
}

const doubleOpen = (save: LabSave): boolean => labAdLeft(save, 'idle_double') && rewardedReady();

/** What was taken a moment ago, shown once in the place of the button. */
let just = 0;

export function purseHtml(save: LabSave): string {
  const now = gameNow();
  const p = purse(save, now, idleMore(save, now));
  const some = p.hours >= TAKE_FROM && p.cash > 0;
  const twice = p.hours >= DOUBLE_FROM && p.cash > 0 && doubleOpen(save);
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
    '</div>'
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
    take1.onclick = () => {
      just = take(save);
      if (just) cue('coin');
      done();
    };
  if (take2)
    take2.onclick = () => {
      // the plain one too: what is taken while the ad runs cannot be doubled
      take2.disabled = true;
      if (take1) take1.disabled = true;
      void watch(
        host,
        'idle_double',
        () => labAdLeft(save, 'idle_double'),
        () => {
          just = take(save, true);
          return just > 0;
        },
      ).then(done);
    };
}
