// The leaderboards: a title-card button for lifetime takedowns, and one on the day's page for daily
// points (3.3.77). Only the buttons are here: the board they open (an `in_game` one drawn from its
// entries, a `native_popup` one the platform's overlay) is src/view/boardView.ts, a chunk of its own.

import { icon } from './icons';
import { t } from '../i18n';
import * as platform from '../platform';
import { load } from '../lazy';

/** Whether the platform has a board this game can open at all. */
const have = (): boolean => {
  const ty = platform.boardType();
  return ty === 'in_game' || ty === 'native_popup';
};

/** The title card's button, or nothing where there's no board the game can open. */
export function boardButton(): string {
  // 3.3.67: a tile like the ones beside it. It used to be a bare centred button under the grid, the one
  // thing on the lobby that matched nothing else on it.
  return have() ? `<button class="shift board"><span>${icon('star')} ${t('board')}</span></button>` : '';
}

/** The daily points board, at the foot of the day's page under the race that feeds it (3.3.77). */
export const dailyBoardButton = (): string =>
  have()
    ? `<button class="shift dboardgo"><span>${icon('star')} ${t('boardDaily')}</span><small>${t('boardDailyTip')}</small></button>`
    : '';

/** S20 (§3.3.147): the events' board, under the event's own week board on its page. Late strings: the
 *  event page is in a chunk that has them already. */
export const eventBoardButton = (label: string, tip: string): string =>
  have()
    ? `<button class="shift dboardgo evboardgo"><span>${icon('star')} ${label}</span><small>${tip}</small></button>`
    : '';

/** One board, as a card over whatever is behind it (src/view/boardView.ts, fetched on the first press). */
export function openBoard(app: HTMLElement, which: platform.BoardId): void {
  void load('board', () => Promise.all([import('./boardView'), import('../i18n/late').then((l) => l.loadLate())])).then(
    (m) => m?.[0].openBoard(app, which),
  );
}

/** Wire the title card's board button, if it has one. */
export function wireBoard(root: HTMLElement, app: HTMLElement): void {
  const btn = root.querySelector<HTMLButtonElement>('.board');
  if (btn) btn.onclick = () => openBoard(app, 'takedowns');
}
