// The leaderboard itself, as a card over the title (3.3.77): its own chunk, fetched the first time a board
// button is pressed (12-10, to keep the first screen in budget). The buttons are src/view/board.ts's.
// Player names come from the platform, so they only ever go in as text.

import { icon } from './icons';
import { t } from '../i18n';
import { tl } from '../i18n/late';
import * as platform from '../platform';
import { signIn } from '../accountSave';
import * as funnel from '../funnel';
import { need } from './dom';

function row(e: platform.BoardEntry): HTMLElement {
  const r = document.createElement('div');
  r.className = e.me ? 'br me' : 'br';
  const rank = document.createElement('i');
  rank.textContent = String(e.rank);
  const name = document.createElement('span');
  name.textContent = e.name || '—';
  const score = document.createElement('b');
  score.textContent = String(e.score);
  r.append(rank, name, score);
  return r;
}

const line = (text: string): HTMLElement => Object.assign(document.createElement('p'), { textContent: text });

function load(rows: HTMLElement, which: platform.BoardId): void {
  rows.replaceChildren(line('…'));
  platform
    .boardEntries(which)
    .then((list) => {
      rows.replaceChildren(...(list.length ? list.map(row) : [line(tl('boardEmpty'))]));
    })
    .catch(() => rows.replaceChildren(line(tl('boardFail'))));
}

/** The optional sign-in, inside the board and nowhere else: a guest's score lands with no name, and this
 *  puts one on it. Only where the platform can sign them in and they haven't — never at launch (1.2.2). */
function signInButton(card: HTMLElement, rows: HTMLElement, which: platform.BoardId): void {
  if (!platform.canSignIn()) return;
  const b = document.createElement('button');
  b.className = 'x2 signin';
  b.textContent = tl('boardSignIn');
  b.onclick = async () => {
    b.disabled = true;
    funnel.event('board_signin');
    const ok = await signIn();
    if (!ok) {
      b.disabled = false;
      return;
    } // closed or refused: the board stays as it was
    b.remove();
    platform.resendScore(); // every board's score again, under the name they now have
    load(rows, which);
  };
  card.insertBefore(b, rows.nextSibling);
}

/** One board, as a card over whatever is behind it. */
export function openBoard(app: HTMLElement, which: platform.BoardId): void {
  const ty = platform.boardType();
  funnel.event('board_open', { type: ty, board: which });
  if (ty === 'native_popup') return platform.showBoardPopup(which);
  const el = document.createElement('div');
  el.className = 'overlay boardview';
  const head =
    which === 'daily_points' ? t('boardDaily') : which === 'event_points' ? tl('evPoints') : tl('boardTitle');
  el.innerHTML = `<div class="card small"><h2>${icon('star')} ${head}</h2><div class="rows"></div><button class="primary">${t('back')}</button></div>`;
  need<HTMLButtonElement>(el, 'button').onclick = () => el.remove();
  app.appendChild(el);
  const rows = need<HTMLElement>(el, '.rows');
  load(rows, which);
  signInButton(need<HTMLElement>(el, '.card'), rows, which);
}
