// G09: the results card's line on the race that opened a department: its icon and its name, nothing to press.
// The door itself is in the lobby (src/view/lab/lobbyPage.ts), where its plate wears a ring until it is opened.

import { wordsOf } from '../../i18n/lab';
import type { LobbyKey } from '../../i18n/lab/lobby/en.lobby';
import type { DeptId, RowCtx } from '../../lab/core/dept';
import { deptIcon } from './deptIcons';

const w = wordsOf<LobbyKey>('lobby');

export function row(c: RowCtx): HTMLElement | null {
  const ids = Array.isArray(c.note) ? (c.note as DeptId[]) : [];
  if (!ids.length) return null;
  const el = document.createElement('p');
  el.className = 'labnew';
  el.innerHTML = `<span>${w('opened')}</span> ${ids.map((id) => `<b>${deptIcon(id)} ${w(id as LobbyKey)}</b>`).join(' ')}`;
  return el;
}
