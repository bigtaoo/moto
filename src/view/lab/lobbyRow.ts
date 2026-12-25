// G09: the results card's line on the race that opened a department: its icon and its name, which go there (§3.3.217).
// The door is in the lobby too (src/view/lab/lobbyPage.ts), where its plate wears a ring until it is opened.

import { wordsOf } from '../../i18n/lab';
import type { LobbyKey } from '../../i18n/lab/lobby/en.lobby';
import type { DeptId, RowCtx } from '../../lab/core/dept';
import { openDept } from '../../lab/core/open';
import type { Save } from '../../meta';
import { deptIcon } from './deptIcons';

const w = wordsOf<LobbyKey>('lobby');

export function row(c: RowCtx): HTMLElement | null {
  const ids = Array.isArray(c.note) ? (c.note as DeptId[]) : [];
  if (!ids.length) return null;
  const el = document.createElement('p');
  el.className = 'labnew';
  el.innerHTML = `<span>${w('opened')}</span> ${ids.map((id) => `<button data-dept="${id}">${deptIcon(id)} ${w(id as LobbyKey)}</button>`).join(' ')}`;
  const app = document.getElementById('app');
  if (app)
    for (const b of el.querySelectorAll<HTMLButtonElement>('button'))
      b.onclick = () => {
        b.disabled = true; // until the page is there: a second tap would open it twice
        void openDept(b.dataset.dept as DeptId, c.save as Save, app).then(() => (b.disabled = false));
      };
  return el;
}
