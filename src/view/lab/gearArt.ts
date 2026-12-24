// G11: a piece of gear as it is drawn everywhere: its place's picture, on its quality's colour, with its set's mark in
// the corner and a pip for every step of quality, so the colour is never the only sign. Hand-written SVG on a
// 24 box, like src/view/icons.ts. The rally's drops (G12) draw theirs with `pieceTile` too; the words are the
// gear store's, so load them first (`loadWords('gear')`).

import '../../style.gear.css';
import type { Piece } from '../../lab/gear/piece';
import { type SetId, SETS, type Slot, SLOTS } from '../../lab/gear/table';

const SLOT_ART: Record<Slot, string> = {
  helmet: 'M3 15C2 7 7 3 12.5 3S22 7.5 22 13v2h-9.5l-2 4H5.5C4 19 3.2 17 3 15zM13 8.5V12h6c-.5-2.2-2.5-3.5-6-3.5z',
  pads: 'M7 2h3c.5 1.5 3.5 1.5 4 0h3l5 4-2.5 4.5L18 9.5V22H6V9.5l-1.5 1L2 6zM8.5 11v2.2h7V11zM8.5 15.5v2.2h7v-2.2z',
  gloves:
    'M7 22v-5L3.5 12.5c-1-1.5 1-3.2 2.3-2L7.5 12V5c0-2 2.7-2 2.7 0V3.7c0-2 2.8-2 2.8 0V5c0-1.9 2.7-1.9 2.7 0v2c0-1.7 2.6-1.7 2.6 0v7.5L17 18v4z',
  bumper: 'M2 7h20v5l-2 2h-3l-1 3H8l-1-3H4l-2-2zM5 9v2h3V9zM16 9v2h3V9zM6 18h3v3H6zM15 18h3v3h-3z',
  motor:
    'M8 3h7v3h-2v2h4l2 2h1V8h3v11h-3v-2h-1l-2.5 3H7l-2-3H4v2H1V9h3v2h1l2-3h3V6H8zM13 10l-4 5h3l-1 3.5 4.5-5h-3L14 10z',
  tyres:
    'M12 1.5a10.5 10.5 0 1 1 0 21a10.5 10.5 0 0 1 0-21zM12 6.5a5.5 5.5 0 1 0 0 11a5.5 5.5 0 0 0 0-11zM12 9.7a2.3 2.3 0 1 1 0 4.6a2.3 2.3 0 0 1 0-4.6z',
};

const SET_ART: Record<SetId, string> = {
  // a badge, a ladle, a mug, a cone, a crash-test target
  guard:
    'M12 1.5l9 3V11c0 6-4 9.5-9 11.5C7 20.5 3 17 3 11V4.5zM12 7l-1.3 3H7.5l2.5 2.2-.9 3.3 2.9-1.9 2.9 1.9-.9-3.3L16.5 10h-3.2z',
  kitchen: 'M16 2c3 0 5 2 5 4h-3c0-1-3-1-3 1v6h2c0 5-3 9-7.5 9S2 18 2 13h10V7c0-3 1.5-5 4-5z',
  office:
    'M3 6h14v2h2.5C21.5 8 22 9.5 22 11v2c0 2-1 3.5-3 3.5h-2.2C16 19 14.5 20 13 20H7c-2.5 0-4-2-4-4.5zM17 10.5V14h1.5c.7 0 1-.5 1-1.2v-1.3c0-.6-.3-1-1-1z',
  site: 'M10 2h4l1.3 5H8.7zM8 9.5h8l1.3 4.5H6.7zM6 16.5h12l.8 2.5H22v3H2v-3h3.2z',
  lab: 'M12 1.5a10.5 10.5 0 1 1 0 21a10.5 10.5 0 0 1 0-21zM12 4v8H4a8 8 0 0 0 8 8v-8h8a8 8 0 0 0-8-8z',
};

const svg = (d: string, cls: string): string =>
  `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="${d}"/></svg>`;

export const slotArt = (slot: Slot): string => svg(SLOT_ART[slot], 'gslot');
export const setArt = (set: SetId): string => svg(SET_ART[set], 'gset');

/** The square itself; `more` goes into its class. A null piece is the empty place. */
export function pieceTile(slot: number, p: Piece | null, more = ''): string {
  if (!p) return `<span class="gtile none ${more}">${slotArt(SLOTS[slot])}</span>`;
  return `<span class="gtile q${p.q} ${more}">${slotArt(SLOTS[slot])}${setArt(SETS[p.set])}<i class="gpips" style="--n:${p.q + 1}"></i></span>`;
}
