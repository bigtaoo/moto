// §3.3.210: the titles a player has, for the places that show their own name (the league's board, the profile) and
// for the archive's own page. The archive gives one at the sixtieth level, with a star for every ten levels from
// there on; a sponsor gives one at the tenth level of reputation (§3.3.217).

import { loadWords, wordsOf } from '../../i18n/lab';
import type { ArchiveKey } from '../../i18n/lab/archive/en.archive';
import type { SponsorKey } from '../../i18n/lab/sponsor/en.sponsor';
import { levelOf } from '../../lab/archive/levels';
import { TITLE_AT } from '../../lab/archive/road';
import { doneBy } from '../../lab/sponsor/record';
import { repAt, REP_GIFT } from '../../lab/sponsor/terms';
import type { Save } from '../../meta';
import { icon } from '../icons';
import { NAMES } from './sponsorNames';

const w = wordsOf<ArchiveKey>('archive');
const s = wordsOf<SponsorKey>('sponsor');

/** The archive's: "Crash Legend" and its stars, as HTML; empty below the level, or while the words are on their way. */
export function levelTitle(save: Save): string {
  const lv = levelOf(save);
  const name = lv >= TITLE_AT ? w('title') : '';
  return name && `${name} ${icon('star').repeat(Math.min(10, 1 + Math.floor((lv - TITLE_AT) / 10)))}`;
}

/** The sponsors whose face the player is. */
const faces = (save: Save): number[] => doneBy(save).flatMap((n, i) => (repAt(n).lv >= REP_GIFT.title ? [i] : []));

/** Every title there is, the archive's first. */
export const titlesOf = (save: Save): string[] =>
  [levelTitle(save), ...faces(save).map((i) => s('face', { name: NAMES[i] }))].filter(Boolean);

/** The one to stand beside a name. */
export const titleOf = (save: Save): string => titlesOf(save)[0] ?? '';

/** Fetch what they need, for a player who has any; true when there is a title to show. */
export async function loadTitle(save: Save): Promise<boolean> {
  const [level, face] = [levelOf(save) >= TITLE_AT, faces(save).length > 0];
  await Promise.all([level && loadWords('archive'), face && loadWords('sponsor')]);
  return level || face;
}
