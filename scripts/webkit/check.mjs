// §3.3.265: the built game in the engine Safari is made with (./browser.mjs says how near to Safari that is). The smoke
// test's fourteen runs as they are, and:
//
//   live, framed, depts, dropped, refused, stalled, full, denied, thrown
//              as in Firefox (scripts/firefox/check.mjs)
//   silent     a browser with no Web Audio at all, which this one is
//   golden     the bot's race of src/sim/world.test.ts comes out the same, to the bit
//   upright, sideways
//              a phone with a notch and a home bar: every button of the main screens clear of both, and tapped
//
//   npm run build
//   node scripts/webkit/check.mjs dist                       (npm run smoke:webkit, after a build)
//   node scripts/webkit/check.mjs dist --only upright,live   (some of them; `own` and `smoke` are the two halves)
//   node scripts/webkit/check.mjs dist --shots shots         (and pictures, one directory a run)
//
// The two tabs of `npm run check:tabs` in it: node scripts/twoTabs.mjs dist --webkit. The browser: ./find.mjs.

import { fileURLToPath } from 'node:url';
import { main } from '../firefox/runner.mjs';
import { WebKit } from './browser.mjs';
import { LIKE, OWN } from './own.mjs';

/** What WebKit logs once where Chrome says nothing, or says it in words the smoke test forgives itself. */
const SAYS = {
  offline: /^log: WebSocket connection to 'ws:\/\/127\.0\.0\.1:/,
};

process.exit(
  await main({
    file: fileURLToPath(import.meta.url),
    own: OWN,
    says: SAYS,
    make: (dir, name, shots) => {
      const { w = 1280, h = 720, ...like } = LIKE[name] ?? {};
      const b = new WebKit(dir, w, h, like);
      b.still = !!shots;
      return b;
    },
  }),
);
