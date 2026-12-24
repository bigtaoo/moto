// G13: the crew on the results card: a contract put on the table, a score settled, Mate signing on, the cup's
// cards. Nothing to press: the signing is on the department's page.

import { num } from '../../i18n';
import type { Finish, RowCtx } from '../../lab/core/dept';
import { waits } from '../../lab/crew/record';
import { nameOf, type Note } from '../../lab/crew/rules';
import { SETTLED } from '../../lab/crew/table';
import { portrait, w } from './crewArt';

/** The races whose news has dropped in already: the card is drawn again after a doubled prize. */
const shown = new WeakSet<Finish>();

export function row(c: RowCtx): HTMLElement | null {
  const n = c.note as Note | undefined;
  if (!n || !(n.settled || n.joined || n.cards.length)) return null;
  const go = !shown.has(c.finish);
  shown.add(c.finish);
  const out: string[] = [];
  let big = n.joined;
  if (n.settled) {
    const { id } = n.settled;
    const name = nameOf(id);
    // said once, by the race that settled the last one
    const now = n.settled.n === SETTLED && waits(c.save, id);
    if (now) big = true;
    if (now || n.settled.n <= SETTLED)
      out.push(
        `<div class="crnews${now ? ' big' : ''}">${portrait(id, false)}<b>${now ? w('rowContract', { name }) : w('rowSettled', { name, n: num(n.settled.n), m: num(SETTLED) })}</b></div>`,
      );
  }
  if (n.joined)
    out.push(`<div class="crnews big">${portrait(0, true)}<b>${w('joined', { name: nameOf(0) })}</b></div>`);
  if (n.cards.length)
    out.push(
      `<div class="crgot"><b>${w('rowCards')}</b>${n.cards.map(([id, k]) => `<span>${portrait(id, true)}${nameOf(id)} +${num(k)}</span>`).join('')}</div>`,
    );
  if (!out.length) return null;
  const el = document.createElement('div');
  el.className = `crrow${big ? ' big' : ''}${go ? ' go' : ''}`;
  el.innerHTML = out.join('');
  return el;
}
