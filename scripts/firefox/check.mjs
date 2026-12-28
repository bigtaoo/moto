// F01 (§3.3.253): the built game in a real Firefox. Two kinds of run, each in a Firefox of its own:
//
//   the smoke test's fourteen, as they are (scripts/smoke/runs.mjs), and what Chrome cannot answer for:
//
//   live       a new player on the page's own clock, by keys and real clicks: a race to its card, and a reload
//   framed     the same in another site's frame, as on a portal: the keyboard after a click, the storage kept apart
//   sound      every mp3 decoded, and the sound running after a click and not before
//   depts      the lobby and every department's page, twenty hours in
//   dropped, refused, stalled
//              the crash lab's rules and a department's page dropped, answered 503, never answered: "try again" and the
//              door ask for them anew, and get them
//   full       a storage that is really full: the note, and the save once there is room
//   denied     a Firefox that lets pages keep nothing: the game plays, and says it will not be kept
//   thrown     errors really thrown in the game: what the collector is told of them
//
// It fails if a run does, or if the page logs an error the run did not cause on purpose. Warnings are printed.
//
//   npm run build
//   node scripts/firefox/check.mjs dist                       (npm run smoke:firefox, after a build)
//   node scripts/firefox/check.mjs dist --only live,sound     (some of them; `own` and `smoke` are the two halves)
//   node scripts/firefox/check.mjs dist --shots shots         (and pictures, one directory a run)
//   node scripts/firefox/check.mjs dist --jobs 1              (one Firefox at a time; three by default)
//
// FIREFOX=/path/to/firefox picks the browser.

import { fileURLToPath } from 'node:url';
import { Firefox } from './browser.mjs';
import { OWN, PREFS } from './own.mjs';
import { main } from './runner.mjs';

/** What Firefox logs once where Chrome says nothing, or says it in words the smoke test forgives itself: the relay's
 *  port that refuses, and the socket still open when that run puts its relay away. */
const SAYS = {
  offline: /can.t establish a connection to the server at ws:\/\/127\.0\.0\.1:/,
  online: /^uncaught: The connection to ws:\/\/127\.0\.0\.1:\S+ was interrupted/,
};

process.exit(
  await main({
    file: fileURLToPath(import.meta.url),
    own: OWN,
    says: SAYS,
    make: (dir, name) => new Firefox(dir, 1280, 720, { prefs: PREFS[name] }),
  }),
);
