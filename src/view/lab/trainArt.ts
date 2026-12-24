// G16: the nodes' pictures, hand-written SVG on a 24 box like src/view/icons.ts.

import type { Kind, TreeId } from '../../lab/train/tree';

const ART: Record<Kind, string> = {
  // a dial with its needle
  top: 'M12 4a10 10 0 0 1 10 10c0 2-.5 3.5-1.3 5H3.3A10 10 0 0 1 12 4zM17.5 8l-7 4.8a2 2 0 1 0 2.2 2.2z',
  accel: 'M3 4l8 8-8 8zM12 4l9 8-9 8z',
  steer: 'M7 5v4h10V5l6 7-6 7v-4H7v4l-6-7z',
  // a gap between two walls
  near: 'M2 2h6v20H2zM16 2h6v20h-6zM11 3h2v4h-2zM11 10h2v4h-2zM11 17h2v4h-2z',
  // a fist
  attack:
    'M4 8c0-2.4 3.5-2.4 3.5 0V6.5c0-2.5 3.7-2.5 3.7 0 0-2.5 3.7-2.5 3.7 0V8c0-2.2 3.6-2.2 3.6.3V13c0 3-1.5 4.8-3 6v3H8v-3c-2.5-1.5-4-3.5-4-6z',
  push: 'M2 9h8V4l7.5 8-7.5 8v-5H2zM19.5 3h3v18h-3z',
  // two links
  chain:
    'M7.5 6.5a5.5 5.5 0 1 1 0 11 5.5 5.5 0 1 1 0-11zM7.5 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 1 0 0-5zM16.5 6.5a5.5 5.5 0 1 1 0 11 5.5 5.5 0 1 1 0-11zM16.5 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 1 0 0-5z',
  ko: 'M12 1l2.6 6.4L21 5l-2.4 6.4L23 14l-6 1.5L16 22l-4-4.5L8 22l-1-6.5L1 14l4.4-2.6L3 5l6.4 2.4z',
  // a ball with its three holes
  bowl: 'M12 2a10 10 0 1 1 0 20 10 10 0 1 1 0-20zM10 5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 1 0 0-3zM15 6a1.5 1.5 0 1 0 0 3 1.5 1.5 0 1 0 0-3zM11.5 10a1.5 1.5 0 1 0 0 3 1.5 1.5 0 1 0 0-3z',
  // somebody upside down
  fall: 'M6 15.5a3.2 3.2 0 1 1 0 6.4 3.2 3.2 0 1 1 0-6.4zM8 13.5l5-4.5-5.5-3L9 3l9.5 5-4.3 4.2L21 18l-2 2.5-7-5-2 2z',
  crash: 'M3 13h4.5v8H3zM9.8 8h4.5v13H9.8zM16.5 3H21v18h-4.5z',
  stunt: 'M12 2l3 6.6 7 .8-5.2 4.8 1.4 7-6.2-3.6-6.2 3.6 1.4-7L2 9.4l7-.8z',
  // up off the ground and on
  bounce: 'M2 19.5h20V22H2zM3.5 17C3.5 9.5 8 6 13 6V2l8.5 6.5L13 15v-4.5c-3 0-5 2-5.5 6.5z',
  // a car and the spark it left
  paint:
    'M1 18v-6l3-1.5L6.5 6h7L16 10.5V18h-2a2.4 2.4 0 0 1-4.6 0H7.6A2.4 2.4 0 0 1 3 18zM7.8 8l-1.3 2.5h5.5V8zM19.5 2l.8 3.2 3.2-.7-2 2.5 2 2.5-3.2-.7-.8 3.2-1.5-5z',
  // a rocket
  jack: 'M12 1c4 3 5 7 5 11l3 4v4l-5-2H9l-5 2v-4l3-4c0-4 1-8 5-11zM12 7a2 2 0 1 0 0 4 2 2 0 1 0 0-4zM10 19.5h4L12 23z',
  flat: 'M1 5l6 7-6 7zM9 5l6 7-6 7zM17 5l6 7-6 7z',
  combo: 'M2 20L7.5 3H12L6.5 20zM9.5 20L15 3h4.5L14 20zM17 20l2.6-8H23l-2.5 8z',
  // a broom
  sweep: 'M10.5 1h3v9.5h-3zM6 12h12l3 10H3zM8.5 14.5L7 19.5h2l1-5zM14 14.5l1 5h2l-1.5-5z',
  // an iron weight
  heavy: 'M12 2a4 4 0 0 1 3.5 6H19l3 14H2L5 8h3.5A4 4 0 0 1 12 2zM12 4.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 1 0 0-3z',
  // a pin
  pins: 'M12 1c2.6 0 3.6 2 3.1 4.5-.4 2 0 3 1 5 2 4 1.4 8-.6 12.5h-7c-2-4.5-2.6-8.5-.6-12.5 1-2 1.4-3 1-5C8.4 3 9.4 1 12 1zM9.2 8l-.6 1.6h6.8L14.8 8z',
  // a plaster on it
  cover: 'M3 3h18v18H3zM10 6v4H6v4h4v4h4v-4h4v-4h-4V6z',
  // the X on a bowling card
  strike: 'M2 2h20v20H2zM6.5 5L5 6.5l5.5 5.5L5 17.5 6.5 19l5.5-5.5 5.5 5.5 1.5-1.5-5.5-5.5L19 6.5 17.5 5 12 10.5z',
};
const TREE_ART: Record<TreeId, Kind> = { ride: 'top', fight: 'attack', stunt: 'fall' };

/** A node's picture, in the text's colour. */
export const nodeArt = (k: Kind): string =>
  `<svg class="trart" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="${ART[k]}"/></svg>`;
export const treeArt = (id: TreeId): string => nodeArt(TREE_ART[id]);
