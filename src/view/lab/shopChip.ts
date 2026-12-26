// P08: the way to the store beside a button the cash does not reach: a bag, no words, next to "$N more". It is a
// button of its own and never lies on the dead one. Only for cash: what a page wants in parts, data or samples the
// store does not sell. Nowhere while the platform sells nothing (src/storeShelf.ts).

import { t } from '../../i18n';
import type { Host } from '../../lab/core/dept';
import { load } from '../../lazy';
import * as platform from '../../platform';
import { selling } from '../../storeShelf';
import { icon } from '../icons';
import { storeSeen } from '../storeSeen';

/** The bag, as HTML, when the player is `short` of cash; else nothing. */
export function shopChip(short: boolean): string {
  if (!short || !platform.payOn() || !selling()) return '';
  storeSeen('short');
  return `<button class="labshop" aria-label="${t('store')}">${icon('bag')}</button>`;
}

/** The store over the page it was asked from; `draw` redraws that page once the cash has changed. */
export function openShop(host: Host, draw: () => void): void {
  void load('store', () => import('../storePage')).then((m) =>
    m?.openStore(
      host.app,
      host.save,
      () => {
        host.changed();
        draw();
      },
      'short',
    ),
  );
}
