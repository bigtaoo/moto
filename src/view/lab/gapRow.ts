// G03: "short by so much" on the results card, when the next cup asks for a fifth more power than the player
// has or worse; a tap opens the cheapest ways up, each with the power it leads to (src/lab/core/gap.ts).

import { event } from '../../funnel';
import { money, num } from '../../i18n';
import { coreWord } from '../../i18n/lab';
import type { Finish, RowCtx } from '../../lab/core/dept';
import { gapOf, type Way } from '../../lab/core/gap';
import { lab } from '../../lab/core/run';
import type { Purse } from '../../lab/core/wallet';
import type { Save } from '../../meta';
import { icon } from '../icons';

/** The races the gap has been reported for: the card is drawn again after a doubled prize or a purchase. */
const told = new WeakSet<Finish>();

/** A price, in words short enough for a line. */
export function price(p: Purse): string {
  const cards = Object.values(p.cards ?? {}).reduce((n: number, k) => n + (k ?? 0), 0);
  return [
    p.cash ? money(p.cash) : '',
    p.data ? `${coreWord('data')} ${num(p.data)}` : '',
    cards ? `${coreWord('cards')} ${num(cards)}` : '',
  ]
    .filter(Boolean)
    .join(' + ');
}

const way = (w: Way, power: number): string =>
  `<li class="${w.short ? '' : 'can'}"><span>${w.step.name()}</span><b>${num(power)} → ${num(w.after)}</b><em>${price(w.step.cost)}</em></li>`;

export function row(c: RowCtx): HTMLElement | null {
  const g = gapOf(lab, c.save as Save, c.finish.kind, c.finish.now);
  if (!g) return null;
  if (!told.has(c.finish)) {
    told.add(c.finish);
    event('gap_shown', {
      power: g.power,
      asked: g.asked,
      can: g.ways.filter((w) => !w.short).length,
      ways: g.ways.map((w) => `${w.id}.${w.step.key}`).join(' '),
    });
  }
  if (!g.ways.length) return null;
  const el = document.createElement('details');
  el.className = 'labgap';
  el.innerHTML =
    `<summary>${icon('up')}<span>${coreWord('power')} <b>${num(g.power)}</b> / ${num(g.asked)}</span>` +
    `<em>${coreWord('gapShort', { n: num(g.asked - g.power) })}</em></summary>` +
    `<p>${coreWord('gapWays')}</p><ul>${g.ways.map((w) => way(w, g.power)).join('')}</ul>`;
  return el;
}
