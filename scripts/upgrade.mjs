// §3.3.257: from the version that is live to the one that comes after it, on this machine and nowhere else. Real
// builds of both in headless Chrome over one browser storage, and the two collectors over real sockets.
//
// There are two old versions (scripts/upgrade/versions.mjs): the portal's r65 (ef520a3), with no test lab, and the
// web page's (39cd92a7), whose players bring one (§3.3.266). Which one <dir> holds is seen from its sources.
//
//   node scripts/upgrade.mjs prep ef520a3 <dir>      the old version: its sources out of git, built (once; minutes)
//   node scripts/upgrade.mjs run <dir> dist          every check below, on the saves that version wrote
//                                                    (src/saveVersions.r65.json, src/saveVersions.web.json)
//   node scripts/upgrade.mjs run <dir> dist --only saves,saves2,back,tabs,servers     a part of them
//   node scripts/upgrade.mjs make <dir> dist <file>  play those saves again in the old version and write them
//
//   saves, saves2   each save opened by the new version: every field, the doors, the lab's back pay, the backup slot
//   back      a save the new version wrote, played on by the old one, and opened by the new one again
//   tabs      both versions open at once on one save
//   lab, lab2, power     of the web page's saves: the lab field by field, nothing given twice, the power before and
//             after. `back` and `tabs` compare the lab too, and say what an old tab beside a new one costs
//   servers   the old client to the new collector, the new client to the old one (the one in <dir>, or --server)
//
// The parts run four at a time, each in a browser of its own. CHROME=/path/to/chrome picks the browser.

import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { broken, forward, same, sideBySide, thereAndBack } from './upgrade/cross.mjs';
import { code, forget, ghost, newClient, oldClient } from './upgrade/exchange.mjs';
import { powers, shown } from './upgrade/power.mjs';
import { make } from './upgrade/saves.mjs';
import { collector, dailyRun } from './upgrade/server.mjs';
import { both } from './upgrade/tab.mjs';
import { R65, versionIn } from './upgrade/versions.mjs';
import * as web from './upgrade/web.mjs';
import { make as makeWeb } from './upgrade/webSaves.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const argv = process.argv.slice(2);
const flag = (name) => (argv.includes(`--${name}`) ? argv[argv.indexOf(`--${name}`) + 1] : '');
const [what, a, b, file] = argv;
const FROM = what === 'run' || what === 'make' ? versionIn(a) : R65;
const SAVES = what === 'run' ? JSON.parse(readFileSync(join(ROOT, 'src', FROM.saves), 'utf8')) : {};

/** The page's clock is moved to just after a save was written: its day's counts and its streak are today's. */
const on = (store) => {
  const main = Object.keys(store).find((k) => /save$|^dummy-brawl-v1$/.test(k));
  return { shift: JSON.parse(store[main]).at + 60_000 - Date.now(), bridge: main !== 'dummy-brawl-v1', from: FROM };
};

/** The same save as the game keeps it where there is no portal: the browser's own keys, and no Bridge. */
const alone = (store) => ({
  'dummy-brawl-v1': store['pg:save'],
  ...(store['pg:save_bak'] ? { 'dummy-brawl-v1-bak': store['pg:save_bak'] } : {}),
});

const R65_PARTS = {
  async saves(r) {
    const tab = await r.tab();
    for (const name of ['rookie', 'middle', 'late']) await forward(tab, name, SAVES[name], on(SAVES[name]));
    return [tab];
  },
  async saves2(r) {
    const tab = await r.tab();
    for (const name of ['reborn', 'paid']) await forward(tab, name, SAVES[name], on(SAVES[name]));
    await broken(tab, 'late', SAVES.late, on(SAVES.late));
    const own = alone(SAVES.middle);
    await forward(tab, 'middle, no portal', own, on(own));
    return [tab];
  },
  async back(r) {
    const tab = await r.tab();
    for (const name of ['late', 'paid']) await thereAndBack(tab, name, SAVES[name], on(SAVES[name]));
    return [tab];
  },
  async tabs(r) {
    const [one, two] = [await r.tab(), await r.tab()];
    for (const first of ['old', 'new']) await sideBySide(one, two, 'middle', SAVES.middle, first, on(SAVES.middle));
    return [one, two];
  },
  servers,
};

/** §3.3.266: the same for saves with the lab in them, and the lab itself on top. */
const WEB_PARTS = {
  async saves(r) {
    const tab = await r.tab();
    for (const name of ['opening', 'middle', 'upper']) await forward(tab, name, SAVES[name], on(SAVES[name]));
    return [tab];
  },
  async saves2(r) {
    const tab = await r.tab();
    for (const name of ['legend', 'paid']) await forward(tab, name, SAVES[name], on(SAVES[name]));
    const came = await broken(tab, 'upper', SAVES.upper, on(SAVES.upper));
    const bak = JSON.parse(SAVES.upper['pg:save_bak']);
    same(tab.c, "upper, a broken slot: the lab is the backup's", bak.lab, came.lab, /^owned(\..*)?$/);
    const own = alone(SAVES.middle);
    await forward(tab, 'middle, no portal', own, on(own));
    return [tab];
  },
  async lab(r) {
    const tab = await r.tab();
    for (const name of ['opening', 'upper']) await web.lab(tab, name, SAVES[name], on(SAVES[name]));
    return [tab];
  },
  async lab2(r) {
    const tab = await r.tab();
    for (const name of ['middle', 'legend']) await web.lab(tab, name, SAVES[name], on(SAVES[name]));
    return [tab];
  },
  async back(r) {
    const tab = await r.tab();
    for (const name of ['upper', 'legend']) await web.thereAndBack(tab, name, SAVES[name], on(SAVES[name]));
    return [tab];
  },
  async tabs(r) {
    const [one, two] = [await r.tab(), await r.tab()];
    for (const first of ['old', 'new']) await web.sideBySide(one, two, 'upper', SAVES.upper, first, on(SAVES.upper));
    return [one, two];
  },
  servers,
  /** Told, not judged: the numbers of the growth are what they are. */
  async power() {
    const saves = Object.fromEntries(Object.entries(SAVES).map(([k, s]) => [k, JSON.parse(s['pg:save'])]));
    const [was, now] = [await powers(a, saves), await powers(ROOT, saves)];
    for (const name of Object.keys(saves)) console.log(`   ${shown(name, was[name], now[name])}`);
    return [];
  },
};
const PARTS = FROM.lab ? WEB_PARTS : R65_PARTS;

async function servers(r) {
  const old = resolve(flag('server') || a);
  const [mine, mine2, live] = await Promise.all([collector(ROOT), collector(ROOT), collector(old)]);
  try {
    const tab = await r.tab();
    const how = on(SAVES.middle);
    const seen = await oldClient(tab, mine, SAVES.middle, how);
    await newClient(tab, live, SAVES.middle, false, how);
    await newClient(tab, mine2, SAVES.middle, true, how);
    await forget(tab, live, SAVES.middle, false, how);
    await forget(tab, mine2, SAVES.middle, true, how);
    const [was, is] = [await dailyRun(old), await dailyRun(ROOT)];
    await ghost(tab.c, "the old one's daily run to the old server", was, live, true);
    await ghost(tab.c, "the old one's daily run to the new server", was, mine, false);
    await ghost(tab.c, "the new one's daily run to the new server", is, mine2, true);
    await ghost(tab.c, "the new one's daily run to the old server", is, live, false);
    if (seen.code) await code(tab, 'new', seen.code, SAVES.middle, how);
    return [tab];
  } finally {
    await Promise.all([mine, mine2, live].map((s) => s.quit()));
  }
}

function prep(commit, dir) {
  if (existsSync(join(dir, 'dist', 'index.html'))) return console.log(`${dir} is built already`);
  mkdirSync(dir, { recursive: true });
  const tar = execFileSync('git', ['archive', '--format=tar', commit], { cwd: ROOT, maxBuffer: 1 << 30 });
  execFileSync('tar', ['-xf', '-'], { cwd: dir, input: tar });
  const lock = (d) => readFileSync(join(d, 'package-lock.json'), 'utf8').replace(/\r\n/g, '\n');
  const npm = (...args) => execFileSync(`npm ${args.join(' ')}`, { cwd: dir, stdio: 'inherit', shell: true });
  if (lock(dir) === lock(ROOT)) cpSync(join(ROOT, 'node_modules'), join(dir, 'node_modules'), { recursive: true });
  else npm('ci');
  npm('exec', 'vite', 'build');
}

/** One browser for one part. Resolves to what failed. */
async function part(name) {
  const from = Date.now();
  const r = await both(join(a, 'dist'), b);
  try {
    const tabs = await PARTS[name](r);
    // what the browser says of the collectors of our own is theirs to check (the old one has no `/config`)
    const outside = [...new Set(tabs.flatMap((t) => t.other))].filter((x) => !x.includes('http://127.0.0.1:'));
    const failed = tabs.flatMap((t) => t.c.failed);
    if (outside.length) failed.push(`${name}: asked for something off this machine: ${outside.join(' ')}`);
    console.log(`-- ${name}: ${failed.length ? 'FAILED' : 'passed'}, ${Math.round((Date.now() - from) / 1000)} s`);
    return failed;
  } finally {
    await r.quit();
  }
}

if (what === 'prep') prep(a, resolve(b));
else if (what === 'make') {
  const r = await both(join(a, 'dist'), b);
  try {
    const tab = await r.tab();
    const saves = FROM.lab ? await makeWeb(tab, resolve(a)) : await make(tab);
    if (tab.c.failed.length) throw new Error(`not written: ${tab.c.failed.join('; ')}`);
    writeFileSync(file, `${JSON.stringify(saves, null, 1)}\n`);
  } finally {
    await r.quit();
  }
} else if (what === 'run') {
  const todo = flag('only')
    ? flag('only').split(',')
    : ['servers', 'saves', 'saves2', 'lab', 'lab2', 'back', 'tabs', 'power'].filter((k) => PARTS[k]);
  const failed = [];
  const line = async () => {
    for (let name = todo.shift(); name; name = todo.shift())
      failed.push(...(await part(name).catch((e) => [`${name}: ${e.stack}`])));
  };
  await Promise.all([line(), line(), line(), line()]);
  console.log(failed.length ? `\nFAILED\n${failed.join('\n')}` : '\nevery upgrade check passed');
  // the browsers and the collectors are down by now; a socket of theirs still closing would hold this up for a minute
  process.exit(failed.length ? 1 : 0);
} else {
  console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n\n')[0]);
  process.exitCode = 1;
}
