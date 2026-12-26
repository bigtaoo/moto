// X05: paints 109..128, the level's last twenty. Out of src/wardrobe.ts because the first screen has no room for
// them: they come with whatever draws a look (src/view/wardrobeModels.ts). A save may own one, or wear one, before this
// is in: src/meta.ts knows how many there are, and `paintOf` (src/shop.ts) falls back on the first paint till then.

import { extend, levelPaints } from './wardrobe';

levelPaints(`
  f4f4f4ff52522b2b2b2 2b2b2e8c8c90ffd4002 fff2c4d92b2bffffff2 b06a3b4f8f7affdca82
  c9a7ff3fd0e0ffffff2 c8ccd6b026ff00e5ff2 3f8f4fff4f9affe28a2 1c2740ff9a1fd7f2052
  ff6a1a9e1030ffe0c22 f0e4cc3a2a20b88a552 0a4bd6ffcf000b0b0b2 fff8f2ffb7cfd4af373
  160a12b00020f2f2f22 0b5a6be0a92e9ff0e03 3a2e2aff5a1fffd27a3 00875a0b2e22b8ffe03
  2a1060ff5fc86fe0ff3 d81e05ffb300fff3b03 0c12187fd6ffffffff3 d4a0171a1a1affffff3
`);
extend();

/** The paints only the dummy's level gives, lowest level first (src/lab/archive/road.ts). */
export const LEVEL_PAINTS: readonly number[] = [
  21, 37, 70, 71, 38, 72, 39, 73, 40, 74, 41, 75, 42, 76, 43, 44, 77, 45, 78, 46, 79, 47, 80, 48, 22, 49, 50, 51, 52,
  53, 81, 54, 55, 56, 107, 94, 82, 108, 83, 84, 85, 86, 87, 88, 95, 89, 96, 90, 97, 91, 98, 92, 99, 93, 100, 57, 101,
  58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 102, 103, 104, 105, 106, 109, 110, 111, 112, 113, 114, 115, 116, 117,
  118, 119, 120, 121, 122, 123, 124, 125, 126, 127, 128,
];
