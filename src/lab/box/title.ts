// The gear a season's title and a new licence bring (§3.3.212, §3.3.220): of a quality as high as the class, each
// piece for the slot that needs it most once the one before it is on.

import type { Save } from '../../meta';
import { classOf } from '../core/price';
import type { Source } from '../core/wallet';
import { grantPieces } from '../gear/grant';
import { roll } from '../gear/piece';
import { barestSlot } from '../gear/store';
import { titleQuality } from './table';

/** `n` pieces for the class the save is in. Before the gear store opens nothing says which slot they should be for.
 *  The caller stores the save. */
export function titleGear(save: Save, n: number, src: Source): void {
  const cls = classOf(save);
  for (let i = 0; i < n; i++)
    grantPieces(
      save,
      [roll(cls, Math.random, { q: titleQuality(cls), slot: cls ? barestSlot(save) : undefined })],
      src,
    );
}
