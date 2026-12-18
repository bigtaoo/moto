// Screenshots for a UI audit: every screen a player sees, in German and Chinese, at two desktop sizes and
// the Galaxy A16's two page sizes. The built game runs in the smoke test's headless Chrome (scripts/smoke/),
// on its fake clock, with the stand-in platform of `?fakeads` (rewarded-ad buttons and a store, as on a host
// that has both) and a relay of our own (the online door and its lobby).
//
//   node scripts/ui_audit_shots.mjs dist <outdir>                       (after `npx vite build`)
//   node scripts/ui_audit_shots.mjs dist <outdir> --lang de --view 384x636
//
// One PNG per screen, page size and language: <lang>_<WxH>_<nn>_<screen>.png (scripts/ui_audit/session.mjs
// has the list). A screen that cannot be reached is skipped and listed with its reason at the end; nothing
// is drawn by hand. The event race needs an event on today (UTC): they run from Wednesday-Friday to Sunday.
// scripts/ui_audit/sheet.py lays the PNGs out as contact sheets. The walk itself is scripts/ui_audit/flow.mjs,
// which scripts/ui_audit/measure.mjs rides too.

import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { auditArgs, runAudit } from './ui_audit/flow.mjs';
import { Session } from './ui_audit/session.mjs';

const { dist, out, langs, sizes } = auditArgs(
  process.argv.slice(2),
  'usage: node scripts/ui_audit_shots.mjs <dist> <outdir> [--lang de,zh] [--view 1280x720,...]',
);
const OUT = resolve(out);
mkdirSync(OUT, { recursive: true });
const sessions = await runAudit(resolve(dist), langs, sizes, (b, c, lang, view) => new Session(b, c, OUT, lang, view));
const shots = sessions.reduce((n, s) => n + s.done.size, 0);
console.log(`\n${shots} screenshots in ${OUT}`);
