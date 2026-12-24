// G05: the results card's line on the crates: one is waiting and can be opened from here, or how many races the
// next one is away.

import '../../style.boxrow.css';
import { wordsOf } from '../../i18n/lab';
import type { BoxKey } from '../../i18n/lab/box/en.box';
import type { RowCtx } from '../../lab/core/dept';
import { openDept } from '../../lab/core/open';
import { hasPart } from '../../lab/core/state';
import { progress, waiting } from '../../lab/box/rules';
import { EVERY } from '../../lab/box/table';
import type { Save } from '../../meta';
import { deptIcon } from './deptIcons';

const w = wordsOf<BoxKey>('box');

export function row(c: RowCtx): HTMLElement | null {
  const save = c.save as Save;
  if (!hasPart(save, 'box')) return null; // it never opened: reading it would make it (src/lab/box/bay.ts)
  const n = waiting(save);
  let el: HTMLElement = document.createElement('div');
  el.className = `labbox${n ? ' got' : ''}`;
  if (!n) {
    const { left, done } = progress(save);
    el.innerHTML = `${deptIcon('box')}<span>${w('left', { n: left })}</span><i class="boxbar"><i style="width:${(done / EVERY) * 100}%"></i></i>`;
    return el;
  }
  el.innerHTML = `${deptIcon('box')}<span>${w('ready', { n })}</span><button class="shift">${w('open')}</button>`;
  const b = el.querySelector<HTMLButtonElement>('button');
  const app = document.getElementById('app');
  if (b && app)
    b.onclick = () => {
      b.disabled = true; // until the page is there: a second tap would open it twice
      const again = (): void => {
        const now = row(c);
        if (!now) return;
        el.replaceWith(now);
        el = now;
      };
      void openDept('box', save, app, again).then(() => (b.disabled = false));
    };
  return el;
}
