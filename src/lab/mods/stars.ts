// The stars of a ride, a weapon or a crew mate as the save has them (docs/养成系统方案.md §5.3): what the test bay
// asks before it draws a card, and what the mod bay (G06) raises; and the plates on what has all six (G22). Only
// reads; the buying is the mod bay's.
import type { Save } from '../../meta';
import { type CardId, coreOf, count, isRec } from '../core/state';

/** Cards of the second to the sixth star. The simulator's table is held to these (scripts/grow/mods.ts). */
export const STAR_CARDS: readonly number[] = [4, 20, 50, 110, 240];
export const MOST_STARS = STAR_CARDS.length + 1;

/** Past any plate money can buy (the 150th is a hundred thousand billion dollars in Legend): a save that says more is broken. */
export const MOST_PLATES = 150;

/** Stars of `id`, 1 to 6. Kept as `save.lab.mods.stars = { r0: 3 }`; a first star is not written down. */
export function starsOf(save: Save, id: CardId): number {
  const mods = save.lab.mods;
  const stars = isRec(mods) && isRec(mods.stars) ? (count(mods.stars[id]) ?? 0) : 0;
  return Math.min(MOST_STARS, Math.max(1, stars));
}

/** Whether cards of `id` are worth having past its sixth star: rides and weapons are plated with them, the crew is not. */
export const plated = (id: CardId): boolean => id[0] !== 'm';

/** Plates on `id`. Kept as `save.lab.mods.plates = { r0: 3 }`; none before the sixth star, or if the number is broken. */
export function platesOf(save: Save, id: CardId): number {
  const mods = save.lab.mods;
  if (!plated(id) || starsOf(save, id) < MOST_STARS) return 0;
  const n = isRec(mods) && isRec(mods.plates) ? (count(mods.plates[id]) ?? 0) : 0;
  return n > MOST_PLATES ? 0 : n;
}

/** How many more cards of `id` have a star to go to, past the ones in hand. None once it can be full. */
export function room(save: Save, id: CardId): number {
  let need = 0;
  for (let i = starsOf(save, id) - 1; i < STAR_CARDS.length; i++) need += STAR_CARDS[i];
  return Math.max(0, need - (coreOf(save).cards[id] ?? 0));
}
