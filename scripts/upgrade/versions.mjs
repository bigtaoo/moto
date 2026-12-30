// §3.3.266: the two versions a player can come from. The portal's has no test lab and a save of version 6; the web
// page has had the lab since 12-24, and its saves are already of the version the new one writes. What may differ
// after the change is each one's own: nothing the one is allowed goes for the other.

import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { STEP } from './diff.mjs';

/** The portal's r65 (ef520a3). */
export const R65 = {
  name: 'r65',
  lab: false,
  /** Its saves, as it wrote them. */
  saves: 'saveVersions.r65.json',
  /** src/opens.ts OPEN_AT there: a save past one of these keeps the door open in the new one. */
  open: {
    daily: 2,
    rides: 3,
    shift: 4,
    launch: 5,
    free: 6,
    week: 7,
    looks: 8,
    pit: 9,
    book: 10,
    track: 11,
    events: 12,
  },
  // the step to version 7, and the number of an order that was owed (`mon.paid`)
  may: [STEP, /^mon\.paid$/],
};

/** The new version's own table. */
export const NOW_OPEN = {
  daily: 1,
  rides: 3,
  shift: 7,
  looks: 9,
  pit: 10,
  launch: 11,
  week: 12,
  free: 16,
  book: 5, // §3.3.273: race 5 was left with nothing new once the first star moved up to race 2
  track: 20,
  events: 22,
};

/** The web page's (39cd92a7): the lab as it was before the third round. No step there, so the whole lab is compared. */
export const WEB = {
  name: 'the web version',
  lab: true,
  saves: 'saveVersions.web.json',
  open: { ...NOW_OPEN, book: 18 },
  // what the new version writes down besides: orders by number, and the looks an older version would forget
  may: [/^mon\.paid$/, /^lab\.owned(\..*)?$/],
};

/** Which of them the sources in `dir` are. */
export const versionIn = (dir) => (existsSync(join(dir, 'src', 'lab')) ? WEB : R65);
