// G09: the sign in front of a department the first time: its icon, what it is, and the first thing to do there.
// The department's own words say so (`what` and `first` in its table, src/i18n/lab.test.ts holds every built one
// to it). The green button goes in; Back leaves, and the next tap on the plate opens the department itself.

import '../../style.lobby.css';
import { wordsOf } from '../../i18n/lab';
import type { LobbyKey } from '../../i18n/lab/lobby/en.lobby';
import type { DeptId } from '../../lab/core/dept';
import { drawn } from '../drawn';
import { after } from '../inTurn';
import { tap } from '../patch';
import { openPage } from '../subpage';
import { deptIcon } from './deptIcons';

const w = wordsOf<LobbyKey>('lobby');

export function sign(app: HTMLElement, id: DeptId, enter: () => void): void {
  const own = wordsOf<'what' | 'first'>(id);
  const page = openPage(
    app,
    w(id as LobbyKey),
    `<div class="labsign"><i class="signart">${deptIcon(id)}</i><p>${own('what')}</p><p class="todo">${own('first')}</p></div>
    <button class="primary signgo">${w('enter')}</button>`,
  );
  page.el.classList.add('signpage');
  const b = page.el.querySelector<HTMLButtonElement>('.signgo');
  if (!b) return;
  let went = false;
  tap(b, () => {
    if (went) return;
    went = true;
    enter();
    // the sign goes from under the page, not before it: a page may wait for its words, and between the two the browser
    // would draw what is under them both for one frame (X06)
    let left = 20;
    const gone = (): void => {
      if (left-- && page.el.isConnected && !page.el.nextElementSibling?.matches('.subpage')) after(gone);
      else {
        page.el.remove();
        drawn(); // the focus is on its way to the page
      }
    };
    after(gone);
  });
  drawn(b);
}
