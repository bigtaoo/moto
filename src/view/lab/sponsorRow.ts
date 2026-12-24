// G08: the contracts on the results card: the ones this race finished, paid already, or how far the nearest one is.
// Nothing to press and nothing to wait for.

import { money, num } from '../../i18n';
import type { Finish, RowCtx } from '../../lab/core/dept';
import type { Done, Note } from '../../lab/sponsor/rules';
import { goalOf } from '../../lab/sponsor/terms';
import { icon } from '../icons';
import { lookName, swatch } from '../lookArt';
import { goalText, mark, paidText, spbar, w } from './sponsorArt';
import { NAMES } from './sponsorNames';

/** The races whose stamp has come down already: the card is drawn again after a doubled prize or a purchase. */
const shown = new WeakSet<Finish>();

const finished = (d: Done): string =>
  `<div class="spline done">${mark(d.deal.s)}<b>${goalText(d.deal)}</b><em>+${money(d.paid.cash)}</em>` +
  `<small>${[...paidText(d.paid), ...(d.up ? [`${icon('up')} ${w('repUp', { name: NAMES[d.deal.s], n: d.lv })}`] : [])]
    .map((x) => `<span>${x}</span>`)
    .join('')}</small></div>`;

export function row(c: RowCtx): HTMLElement | null {
  const n = c.note as Note | undefined;
  if (!n || !(n.done.length || n.best || n.looks.length)) return null;
  const go = !shown.has(c.finish);
  shown.add(c.finish);
  const el = document.createElement('div');
  const b = n.best;
  el.className = `sprow${n.done.length ? ' done' : ''}${go ? ' go' : ''}`;
  el.innerHTML =
    (n.done.length ? `<div class="sphead">${icon('star')} ${w('done')}</div>${n.done.map(finished).join('')}` : '') +
    (b && !n.done.length
      ? `<div class="spline">${mark(b.s)}<b>${goalText(b)}</b><em>${num(b.p)} / ${num(goalOf(b))}</em>${spbar(b.p, goalOf(b))}</div>`
      : '') +
    // no thumbnail of a hat here: it opens a second WebGL context
    n.looks
      .map(
        (l) =>
          `<div class="splook">${l.k === 'paint' ? swatch(l.i) : icon('star')}<span>${lookName(l.k, l.i)}</span></div>`,
      )
      .join('');
  return el;
}
