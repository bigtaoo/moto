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

import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sleep } from '../smoke/browser.mjs';
import { Checks } from '../smoke/checks.mjs';
import { RUNS as SMOKE } from '../smoke/runs.mjs';
import { Firefox } from './browser.mjs';
import { OWN, PREFS } from './own.mjs';

const argv = process.argv.slice(2);
const flag = (name) => {
  const i = argv.indexOf(`--${name}`);
  return i < 0 ? '' : (argv[i + 1] ?? '');
};
const DIR = resolve(argv[0] && !argv[0].startsWith('--') ? argv[0] : 'dist');
const SHOTS = flag('shots') ? resolve(flag('shots')) : '';
const ALL = { ...OWN, ...SMOKE };

/** What Firefox logs once where Chrome says nothing, or says it in words the smoke test forgives itself: the relay's
 *  port that refuses, and the socket still open when that run puts its relay away. */
const SAYS = {
  offline: /can.t establish a connection to the server at ws:\/\/127\.0\.0\.1:/,
  online: /^uncaught: The connection to ws:\/\/127\.0\.0\.1:\S+ was interrupted/,
};

/** One run in this process, in one Firefox. */
async function one(name) {
  const shots = SHOTS && join(SHOTS, name);
  if (shots) mkdirSync(shots, { recursive: true });
  const b = new Firefox(DIR, 1280, 720, { prefs: PREFS[name] });
  const c = new Checks(b, shots);
  try {
    await b.start();
    await ALL[name](b, c);
    await sleep(200);
    let once = 0;
    b.forgive(0, (e) => SAYS[name]?.test(e) && !once++);
  } catch (e) {
    c.mark(`${name}: the run itself`, false, e instanceof Error ? e.message : String(e));
  }
  for (const w of new Set(b.warnings)) console.log(`warning ${w}`);
  for (const e of b.errors) console.log(`ERROR ${e}`);
  console.log(`${c.passed.length} checkpoints passed, ${c.failed.length} failed, ${b.errors.length} page errors`);
  await b.quit();
  return c.failed.length || b.errors.length ? 1 : 0;
}

/** Every run asked for, each in a process of its own, a few at a time; its words come out together. */
async function all(names, jobs) {
  const todo = [...names];
  const bad = [];
  let passed = 0;
  const worker = async () => {
    for (let name = todo.shift(); name; name = todo.shift()) {
      const t0 = Date.now();
      const args = [fileURLToPath(import.meta.url), DIR, '--one', name, ...(SHOTS ? ['--shots', SHOTS] : [])];
      const p = spawn(process.execPath, args, { stdio: ['ignore', 'pipe', 'inherit'] });
      let out = '';
      p.stdout.on('data', (d) => {
        out += d;
      });
      const code = await new Promise((r) => p.on('close', r));
      if (code) bad.push(name);
      passed += Number(/(\d+) checkpoints passed/.exec(out)?.[1] ?? 0);
      console.log(`\n-- ${name} (${((Date.now() - t0) / 1000).toFixed(0)} s)\n${out.trimEnd()}`);
    }
  };
  await Promise.all(Array.from({ length: jobs }, worker));
  console.log(
    `\n${names.length} runs, ${passed} checkpoints passed${bad.length ? `; not through: ${bad.join(' ')}` : ''}`,
  );
  return bad.length ? 1 : 0;
}

if (flag('one')) process.exit(await one(flag('one')));
const only = (flag('only') || 'own,smoke').split(',');
const names = only.flatMap((n) => (n === 'own' ? Object.keys(OWN) : n === 'smoke' ? Object.keys(SMOKE) : [n]));
const wrong = names.filter((n) => !ALL[n]);
if (wrong.length) {
  console.error(`no run called ${wrong.join(', ')} (own, smoke, ${Object.keys(ALL).join(', ')})`);
  process.exit(2);
}
process.exit(await all(names, Number(flag('jobs')) || 3));
