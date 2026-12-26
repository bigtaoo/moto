// §3.3.213: the lab's ads (src/adCap.ts `LabAd`), offered and shown one way. What each gives is its page's.

import '../../style.labpage.css';
import { countAd, type LabAd, labAdLeft } from '../../adCap';
import { event } from '../../funnel';
import { coreWord } from '../../i18n/lab';
import type { LabSave } from '../../lab/core/dept';
import { rewardedReady, showRewarded } from '../../platform';

/** Whether the button for `slot` can be there: an ad is ready, and today's cap is not spent. */
export const adOpen = (save: LabSave, slot: LabAd): boolean => rewardedReady(slot) && labAdLeft(save, slot);

const offered = new Set<LabAd>();
/** The button is on the page. `ad_offer` goes out once a session a slot, as src/adSlots.ts does; from here, because the
 *  type of `adOffer` (src/telemetry.ts) has no lab slots, and nothing it adds in a race belongs on a page. */
export function offer(slot: LabAd): void {
  if (offered.has(slot)) return;
  offered.add(slot);
  event('ad_offer', { placement: slot });
}

/** The slot whose ad did not pay a moment ago. */
let missed: LabAd | null = null;
/** §3.3.217: what the page says beside that button the next time it is drawn, once: an ad closed early, or none that
 *  came, looked like a dead button. */
export function noAd(slot: LabAd): string {
  if (missed !== slot) return '';
  missed = null;
  return `<p class="labnoad" role="status">${coreWord('noAd')}</p>`;
}

/** Show the ad for `slot`, with every button in `el` dead under it, and if it paid, `grant` what it was for. Counted only
 *  when that worked: the page may have been left and the save changed meanwhile. True: granted. The caller draws again
 *  and stores the save either way. */
export async function watch(save: LabSave, slot: LabAd, el: ParentNode | null, grant: () => boolean): Promise<boolean> {
  const live = [...(el?.querySelectorAll('button') ?? [])].filter((b) => !b.disabled);
  for (const b of live) b.disabled = true;
  const paid = await showRewarded(slot).catch(() => false);
  for (const b of live) b.disabled = false; // what draws the page again changes only what is new on it
  missed = paid ? null : slot;
  if (!paid || !labAdLeft(save, slot) || !grant()) return false;
  countAd(save, slot);
  return true;
}
