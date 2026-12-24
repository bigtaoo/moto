// G04: the level on the results card: its number, the bar and what this race put on it, and what a new level
// gave. It is plain styles from the moment it is drawn, with nothing to press and nothing to wait for: the
// next race's button is never held up by it.

import { num } from '../../i18n';
import type { Note } from '../../lab/archive/rules';
import type { Finish, RowCtx } from '../../lab/core/dept';
import { bar, lines, lootLines, w } from './archiveLoot';

/** The races whose bar has moved already: the card is drawn again after a doubled prize or a purchase. */
const shown = new WeakSet<Finish>();

export function row(c: RowCtx): HTMLElement | null {
  const n = c.note as Note | undefined;
  if (!n) return null;
  const go = !shown.has(c.finish);
  shown.add(c.finish);
  const { lv, have, cost } = n.now;
  const el = document.createElement('div');
  el.className = `lablv${n.up ? ' up' : ''}${go ? ' go' : ''}`;
  el.innerHTML =
    `<b class="lvn">${num(lv)}</b><div class="lvhead"><span>${n.up ? w('up') : w('level', { n: num(lv) })}</span>` +
    `<em>${w('gain', { n: num(n.xp) })}</em></div>${bar(n.was, have / cost, go)}` +
    (n.held ? `<p>${w('waits', { n: num(n.held) })}</p>` : '') +
    (n.loot ? `<ul>${lines(lootLines(n.loot, false))}</ul>` : '');
  return el;
}
