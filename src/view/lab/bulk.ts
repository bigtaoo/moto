// P12: the buttons for several levels at once: five, and as many as there is money (cards, data) for. They stand by
// the button for one, and only when two or more can be paid for. Each has its count and the whole price on it, and
// asks once more (./sure.ts), with both still there.

import '../../style.bulk.css';
import { money, num } from '../../i18n';
import { coreWord } from '../../i18n/lab';
import { BULK, type Bulk } from '../../lab/core/bulk';
import { deptIcon } from './deptIcons';
import { sure } from './sure';

function priceOf({ cash, data, cards }: Bulk['cost']): string {
  const n = Object.values(cards ?? {}).reduce((a: number, b) => a + (b ?? 0), 0);
  return [
    money(cash ?? 0),
    data ? `${deptIcon('research')} ${num(data)}` : '',
    n ? `${coreWord('cards')} ${num(n)}` : '',
  ]
    .filter(Boolean)
    .map((s) => `<i>${s}</i>`)
    .join('');
}

const button = (b: Bulk, says: string): string =>
  `<button class="x2" data-n="${b.n}"><span>${says}</span><small>${priceOf(b.cost)}</small></button>`;

/** `ahead`: the next levels that can be paid for, so many at most (src/lab/core/bulk.ts). */
export function bulkHtml(ahead: (most?: number) => Bulk): string {
  const all = ahead();
  if (all.n < 2) return '';
  const few = all.n > BULK ? button(ahead(BULK), `+${BULK}`) : '';
  return `<div class="labbulk">${few}${button(all, coreWord('most', { n: num(all.n) }))}</div>`;
}

/** How many to buy, once a button for several has been tapped twice; 0 till then. */
export function bulkOf(b: HTMLElement): number {
  const n = Number(b.dataset.n);
  const price = b.querySelector('small')?.outerHTML;
  return sure(b, price, undefined, coreWord('sureMany', { n: num(n) })) ? n : 0;
}
