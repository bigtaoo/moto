// The stars of a ride, a weapon or a crew mate as the save has them (docs/养成系统方案.md §5.3): what the test bay
// asks before it draws a card, and what the mod bay (G06) raises. Only reads; the buying is the mod bay's.
import type { Save } from '../../meta';
import { type CardId, coreOf, count, isRec } from '../core/state';

/** Cards of the second to the sixth star. The simulator's table is held to these (scripts/grow/mods.ts). */
export const STAR_CARDS: readonly number[] = [4, 20, 50, 110, 240];
export const MOST_STARS = STAR_CARDS.length + 1;

/** Stars of `id`, 1 to 6. Kept as `save.lab.mods.stars = { r0: 3 }`; a first star is not written down. */
export function starsOf(save: Save, id: CardId): number {
  const mods = save.lab.mods;
  const stars = isRec(mods) && isRec(mods.stars) ? (count(mods.stars[id]) ?? 0) : 0;
  return Math.min(MOST_STARS, Math.max(1, stars));
}

/** How many more cards of `id` have a star to go to, past the ones in hand. None once it can be full. */
export function room(save: Save, id: CardId): number {
  let need = 0;
  for (let i = starsOf(save, id) - 1; i < STAR_CARDS.length; i++) need += STAR_CARDS[i];
  return Math.max(0, need - (coreOf(save).cards[id] ?? 0));
}
