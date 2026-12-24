// G04: the level on the results card: its number, the bar and what this race put on it, and what a new level
// gave. It is plain styles from the moment it is drawn, with nothing to wait for: the next race's button is never
// held up by it. Three gifts or more (§3.3.210: a new career's fourth race pays several levels at once) are one
// line, the best of them and how many are left, and a tap on the plate opens the list.

import { num } from '../../i18n';
import type { Note } from '../../lab/archive/rules';
import type { Finish, RowCtx } from '../../lab/core/dept';
import { bar, lines, lootLines, w } from './archiveLoot';

/** The races whose bar has moved already: the card is drawn again after a doubled prize or a purchase. */
const shown = new WeakSet<Finish>();

/** This many gifts are a pile, and folded. */
const PILE = 3;

export function row(c: RowCtx): HTMLElement | null {
  const n = c.note as Note | undefined;
  if (!n) return null;
  const go = !shown.has(c.finish);
  shown.add(c.finish);
  const { lv, have, cost } = n.now;
  const gifts = n.loot ? lootLines(n.loot, false) : [];
  const pile = gifts.length >= PILE;
  const el = document.createElement(pile ? 'details' : 'div');
  el.className = `lablv${n.up ? ' up' : ''}${go ? ' go' : ''}`;
  const head =
    `<b class="lvn">${num(lv)}</b><div class="lvhead"><span>${n.up ? w('up') : w('level', { n: num(lv) })}</span>` +
    `<em>${w('gain', { n: num(n.xp) })}</em></div>${bar(n.was, have / cost, go)}`;
  const held = n.held ? `<p>${w('waits', { n: num(n.held) })}</p>` : '';
  const list = gifts.length ? `<ul>${lines(gifts)}</ul>` : '';
  el.innerHTML = pile
    ? `<summary>${head}<p class="lvbest">${gifts[0].art}<span>${gifts[0].text}</span><em>${w('more', { n: num(gifts.length - 1) })}</em></p></summary>${held}${list}`
    : head + held + list;
  return el;
}
