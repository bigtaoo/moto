// P15: the lobby's door to "what's new" (src/view/lab/newsPage.ts): one plate more in its last group, put in once
// that is drawn. Its dot is the news nobody has read. It does not light the title's button: a dot there means
// something to take (§3.3.213).

import { wordsOf } from '../../i18n/lab';
import type { LobbyKey } from '../../i18n/lab/lobby/en.lobby';
import { loadLate } from '../../i18n/late';
import { newsWaits } from '../../lab/core/doors';
import { readyLab } from '../../lab/core/open';
import { load } from '../../lazy';
import type { Save } from '../../meta';
import { icon } from '../icons';
import { loadRivals, rivals } from '../rivalsLoad';
import type { TitleCardActions } from '../titleCard';

const w = wordsOf<LobbyKey>('lobby');

/** The page, its words, the weapons' names and the doors that open by a rule of their own. */
const fetchPage = (save: Save) =>
  Promise.all([
    import('./newsPage'),
    loadRivals().then(() => rivals()?.talk.gearLoad() ?? null),
    loadLate(),
    readyLab(save),
  ]);

export function newsDoor(body: HTMLElement, save: Save, on: TitleCardActions, redraw: () => void): void {
  const groups = body.querySelectorAll('.morebody .grp .tiles');
  const b = document.createElement('button');
  b.className = `shift newsgo${newsWaits(save) ? ' has' : ''}`;
  b.innerHTML = `<span>${icon('bang')} ${w('news')}</span>`;
  b.onclick = () => {
    if (!on.onTitle()) return;
    void load('news', () => fetchPage(save)).then((m) => {
      if (!m || !on.onTitle()) return;
      m[0].openNews(on.app, save, m[1], redraw);
      b.classList.remove('has');
    });
  };
  groups[groups.length - 1]?.append(b);
}
