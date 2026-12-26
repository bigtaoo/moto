// X06: a tap on a tile, to look at another one, on the pages with a bench over a shelf of tiles (the mod bay, the
// crew). Of the shelf only the frame round a tile moves: it is not written out and compared as a whole for that.

import { after } from '../inTurn';

/** Put the frame of the one looked at on the tile (or the post) of `id`, which it has in `data-id` or `key`. What stands is then what ../patch.ts would
 *  have made of it, so the next draw finds nothing amiss. */
export function mark(shelf: HTMLElement, id: string, key = 'id'): void {
  for (const b of shelf.querySelectorAll<HTMLElement>(`[data-${key}]`)) {
    const on = b.dataset[key] === id;
    if (b.classList.contains('on') === on) continue;
    b.classList.toggle('on', on);
    if (b.hasAttribute('aria-pressed')) b.setAttribute('aria-pressed', String(on));
  }
}

/** The bench is over the tiles on a phone: bring it back into view, once the next frame is there. To scroll is to lay the page
 *  out, and the tap has just changed it. */
export function toBench(bench: HTMLElement, block: 'start' | 'nearest' = 'start'): void {
  after(() => bench.scrollIntoView({ block }));
}
