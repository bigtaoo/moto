// §3.3.206: whose the cards are that a contract or a level gives. As in a crate (src/lab/box/draw.ts): what has a
// star to go to comes first, and past the last star they are kept for plates (./facts.ts) rather than sold.
import type { Save } from '../../meta';
import type { CardId } from '../core/state';
import { room } from './stars';

/** `n` cards shared out over `ids`, each as far as it has room for more; what no star takes is `rest`'s, a ride or a
 *  weapon (the crew has no plates). Only counts: the caller gives them. */
export function deal(save: Save, ids: Iterable<CardId>, n: number, rest: CardId): [CardId, number][] {
  const out = new Map<CardId, number>();
  let left = n;
  for (const id of new Set(ids)) {
    const k = Math.min(left, room(save, id));
    if (k > 0) out.set(id, k);
    left -= k;
  }
  if (left > 0) out.set(rest, (out.get(rest) ?? 0) + left);
  return [...out];
}
