// G11: the way in for gear. Whoever gives a piece -- a rally stage (G12), a tower floor (G19), a crate (G05), the
// league, the flea market -- calls `grant` and draws what it returns. It goes through the ledger like all the
// rest, and what the backpack has no room for waits outside it: nothing is lost.
//
//   import { grant } from '../gear/grant';
//   const got = grant(save, 1, cls, 'rally.stage');   // Piece[]; cls: the class of the content, 0 D .. 6 Legend
//
// A giver that has to show the piece before the player takes it (a crate) rolls first, `roll(cls)`, keeps
// `pack(piece)`, and hands it over with `grantPieces`.

import type { Save } from '../../meta';
import { hasPart } from '../core/state';
import { give, type Source, TRAY } from '../core/wallet';
import { pack, type Piece, type Rng, roll } from './piece';
import { collect } from './store';

/** Give these very pieces. Before the gear store opens they wait in the ledger, 200 at most (wallet.ts TRAY), and are
 *  in the backpack the moment it does. The caller stores the save. */
export function grantPieces(save: Save, got: readonly Piece[], src: Source): void {
  // not before `Rules.first`: that fills the part, and only while there is none
  const open = hasPart(save, 'gear');
  if (open) collect(save);
  for (let i = 0; i < got.length; i += TRAY) {
    give(save, { gear: got.slice(i, i + TRAY).map(pack) }, src);
    if (open) collect(save);
  }
}

/** Give `n` pieces as content of class `cls` drops them, and say which. */
export function grant(save: Save, n: number, cls: number, src: Source, rng: Rng = Math.random): Piece[] {
  const got = Array.from({ length: Math.max(0, Math.floor(n) || 0) }, () => roll(cls, rng));
  grantPieces(save, got, src);
  return got;
}
