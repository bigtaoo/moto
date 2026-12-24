// §3.3.213: the lab's ads (src/adCap.ts `LabAd`), offered and shown one way. What each gives is its page's.

import { countAd, type LabAd, labAdLeft } from '../../adCap';
import { event } from '../../funnel';
import type { LabSave } from '../../lab/core/dept';
import { rewardedReady, showRewarded } from '../../platform';

/** Whether the button for `slot` can be there: an ad is ready, and today's cap is not spent. */
export const adOpen = (save: LabSave, slot: LabAd): boolean => rewardedReady() && labAdLeft(save, slot);

const offered = new Set<LabAd>();
/** The button is on the page. `ad_offer` goes out once a session a slot, as src/adSlots.ts does; from here, because the
 *  type of `adOffer` (src/telemetry.ts) has no lab slots, and nothing it adds in a race belongs on a page. */
export function offer(slot: LabAd): void {
  if (offered.has(slot)) return;
  offered.add(slot);
  event('ad_offer', { placement: slot });
}

/** Show the ad for `slot`, with every button in `el` dead under it, and if it paid, `grant` what it was for. Counted only
 *  when that worked: the page may have been left and the save changed meanwhile. True: granted. The caller draws again
 *  and stores the save either way. */
export async function watch(save: LabSave, slot: LabAd, el: ParentNode | null, grant: () => boolean): Promise<boolean> {
  el?.querySelectorAll('button').forEach((b) => (b.disabled = true));
  const paid = await showRewarded(slot).catch(() => false);
  if (!paid || !labAdLeft(save, slot) || !grant()) return false;
  countAd(save, slot);
  return true;
}
