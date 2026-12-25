// T11 (§3.3.134): what the progress track's take button does to the save (src/view/trackPage.ts), kept in the flow
// layer. Out of src/liveTake.ts in X02: it brings the lab's ledger along, which the welcome back has no use for.

import { gameNow } from './clock';
import * as funnel from './funnel';
import { liveOf } from './live';
import { liveMult } from './liveTake';
import { storeSave, type Save } from './meta';
import { claimAll, type Claimed } from './season';
import { payLab } from './trackLab';

/** The track's take button: every tier reached claimed, the lab's part of them with it (G22), the save kept and the take reported. */
export function takeTrack(save: Save): Claimed {
  const l = liveOf(save, gameNow());
  const from = l.trk.got;
  const got = claimAll(save, l, liveMult(save));
  const forLab = payLab(save, from, from + got.tiers);
  storeSave(save);
  if (got.tiers > 0)
    funnel.event('track_claim', {
      s: l.trk.s,
      tiers: got.tiers,
      cash: got.cash,
      show: got.show,
      look: got.look ? 1 : 0,
      ...forLab,
    });
  return got;
}
