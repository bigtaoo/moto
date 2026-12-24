// §3.3.210: the title the archive gives at the sixtieth level, for the places that show the player's own name (the
// league's board, the profile) and for the archive's own page. A star for every ten levels from there on.

import { loadWords, wordsOf } from '../../i18n/lab';
import type { ArchiveKey } from '../../i18n/lab/archive/en.archive';
import { levelOf } from '../../lab/archive/levels';
import { TITLE_AT } from '../../lab/archive/road';
import type { Save } from '../../meta';
import { icon } from '../icons';

const w = wordsOf<ArchiveKey>('archive');

/** "Crash Legend" and its stars, as HTML; empty below the level, or while the words are on their way. */
export function titleOf(save: Save): string {
  const lv = levelOf(save);
  const name = lv >= TITLE_AT ? w('title') : '';
  return name && `${name} ${icon('star').repeat(Math.min(10, 1 + Math.floor((lv - TITLE_AT) / 10)))}`;
}

/** Fetch what it needs, for a player who has one; true when there is a title to show. */
export async function loadTitle(save: Save): Promise<boolean> {
  if (levelOf(save) < TITLE_AT) return false;
  await loadWords('archive');
  return true;
}
