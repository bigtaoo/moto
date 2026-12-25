// After `vite build`: fails if the JavaScript a player downloads grows past its budget, so a heavy
// dependency or an asset dump doesn't slip into the upload unnoticed.
//
// Until S03 this was one number, every .js file gzipped and summed. That could not tell a kilobyte on the
// way to the first race from one in a screen nobody opens until race 2, so a screen moved out of the first
// download didn't show at all, and one moved back in didn't either. Now there are three budgets:
//
//   first screen  the entry and everything it imports statically (index.html's module script and its
//                 modulepreloads, followed through their own imports): what stands between the tap and
//                 the title card. The heaviest language counts on top, because a player who isn't reading
//                 English waits for exactly one of those too (src/i18n/more.ts).
//   each lazy     every other chunk on its own: one screen's worth, loaded the first time it is opened.
//   lazy total    all of those together, so twenty small screens can't add up to a second engine.
//
// And the whole build, every file, against the upload limit.
//
// U02 (§3.3.150): and the first screen's stylesheets, the ones index.html links. The road signs drew every
// screen in CSS (docs/界面审计/落地方案.md §3); a sheet that grew past its budget would hold up the first
// paint the same way a script does.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const DIST = process.argv[2] ?? 'dist';
const FIRST_GZ_KB = 250;
const LAZY_EACH_GZ_KB = 12;
// §3.3.216: one chunk has a cap of its own, the rules of all the lab's departments (vite.config.ts `labRules`). They
// count in a race only when every one is in, so they were always fetched together, as fifteen requests of 1 to 5 kB:
// 31 kB in all, and one of the fifteen refused lost the player the rest. As one request it is the same download,
// and it is there or it is not. Nobody waits for it at a tap (the lobby opens without), nobody fetches it before
// race 3. The rest of the lab stays under the cap above, and all of it under the total below.
const OWN_CAP = { labRules: 40 };
// 40 until 12-10: waves 2 and 3 give most features a screen of their own (S11 settings and profile, S13 the
// pit and the rebuild, S14 the collection and the weekly tasks, S16 the shop), each loaded the first time it
// is opened. The cap on each chunk is what keeps any one of them small. 60 from 12-10, then 80 the same day
// when merging S14: keeping the first screen at 250 moved the board and the highlight into chunks of their
// own, and S15-S17 still add screens. 100 from T02 (12-13, §3.3.118), meant to hold for all of round two
// (docs/第二轮升级方案.md): to make 15 kB of room in the first screen T02 moved the music and the synth
// voices, the menu and 79 words only lazy screens read out of it, which took the total from 73.8 to 80.9,
// and the round's other cards add screens of their own. Twenty more is about eight more
// screens the size of the ones there are. Raise it again only with a card's reason written here.
// 400 from G01 (12-23): the crash lab (docs/养成系统方案.md §8.2, decided in its §10) is ten departments and five
// ways to race, each with its rules, its page and about sixty words in fifteen languages. The first screen and
// the cap on each chunk stay as they were: nobody downloads more before their first race, or at any one tap.
const LAZY_TOTAL_GZ_KB = 400;
const TOTAL_MB = 6;
const FIRST_CSS_GZ_KB = 20;

// A chunk named after one of the language codes src/i18n/more.ts loads is one language's words. A player
// downloads exactly one of them, so only the heaviest counts against the budget, not all fifteen. The codes
// are read from more.ts itself, so a new lazy chunk with a two-letter name is not taken for a language.
const CODES = [
  ...readFileSync(new URL('../src/i18n/more.ts', import.meta.url), 'utf8').matchAll(
    /^\s*([a-z]{2}): \(\) => import\(/gm,
  ),
].map((m) => m[1]);
if (!CODES.length) throw new Error('read no language codes out of src/i18n/more.ts');
const LANG = new RegExp(`^(?:${CODES.join('|')})-[A-Za-z0-9_-]+\\.js$`);
// The rivals' lines (src/i18n/talk.<code>.ts, §3.3.108) are the same: one per language, a player loads
// the one they read. They count once, at the heaviest, against the lazy total.
// T17 (§3.3.142): English is one of them. talk.en was counted as a chunk of its own on top of the heaviest
// language, as if a player fetched both; an English reader fetches only talk.en, everyone else only theirs.
const EVERY = [...CODES, 'en'];
const TALK = new RegExp(`^talk\\.(?:${EVERY.join('|')})-[A-Za-z0-9_-]+\\.js$`);
// S13: the late screens' words (src/i18n/late.ts) are one more chunk per language, `xx.late-hash.js`. A
// player fetches one of those too, so together they count as one lazy chunk: the heaviest. T17: English
// moved out of src/i18n/late.ts into a chunk of its own (`en.late`), the same as the others.
const LATE = new RegExp(`^(?:${EVERY.join('|')})\\.late-[A-Za-z0-9_-]+\\.js$`);
// G01: and the crash lab's (src/i18n/lab.ts), `xx.lab-hash.js` (§3.3.216; a chunk a department before): the same.
const LAB = new RegExp(`^(?:${EVERY.join('|')})\\.lab-[A-Za-z0-9_-]+\\.js$`);
// P11: and the About page's (src/i18n/about.ts), `xx.about-hash.js`: the same.
const ABOUT = new RegExp(`^(?:${EVERY.join('|')})\\.about-[A-Za-z0-9_-]+\\.js$`);
// a static import or re-export of a sibling chunk: `from"./x.js"` or `import"./x.js"`. A dynamic
// `import("./x.js")` has a parenthesis between the two and is not matched, which is the point.
const STATIC = /(?:\bfrom|\bimport)\s*["']\.\/([^"']+\.js)["']/g;

const files = new Map(); // path under dist -> bytes
function walk(dir, rel) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const r = rel ? `${rel}/${name}` : name;
    if (statSync(p).isDirectory()) walk(p, r);
    else files.set(r, readFileSync(p));
  }
}
walk(DIST, '');

const gz = new Map();
for (const [r, buf] of files) if (r.endsWith('.js')) gz.set(r, gzipSync(buf).length);

// the entry and its preloads, from the page itself
const html = files.get('index.html')?.toString() ?? '';
const roots = [
  ...html.matchAll(/<(?:script[^>]*type="module"[^>]*src|link[^>]*rel="modulepreload"[^>]*href)="\.?\/?([^"]+\.js)"/g),
].map((m) => m[1]);
if (!roots.length) {
  console.error(`bundle: no module script in ${DIST}/index.html`);
  process.exit(1);
}
const first = new Set();
const queue = [...roots];
while (queue.length) {
  const r = queue.pop();
  if (first.has(r) || !gz.has(r)) continue;
  first.add(r);
  const dir = r.includes('/') ? r.slice(0, r.lastIndexOf('/') + 1) : '';
  for (const m of files.get(r).toString().matchAll(STATIC)) queue.push(dir + m[1]);
}

let firstGz = 0;
let lang = 0;
let lazyTotal = 0;
let talk = 0;
let late = 0;
let lab = 0;
let about = 0;
const lazy = [];
for (const [r, n] of gz) {
  const name = r.slice(r.lastIndexOf('/') + 1);
  if (first.has(r)) firstGz += n;
  else if (LANG.test(name)) lang = Math.max(lang, n);
  else if (TALK.test(name)) talk = Math.max(talk, n);
  else if (LATE.test(name)) late = Math.max(late, n);
  else if (LAB.test(name)) lab = Math.max(lab, n);
  else if (ABOUT.test(name)) about = Math.max(about, n);
  else {
    lazy.push([name, n]);
    lazyTotal += n;
  }
}
if (talk) {
  lazy.push(['talk (heaviest language)', talk]);
  lazyTotal += talk;
}
if (late) {
  lazy.push(['late words (heaviest language)-xxxxxxxx.js', late]);
  lazyTotal += late;
}
if (lab) {
  lazy.push(['lab words (heaviest language)-xxxxxxxx.js', lab]);
  lazyTotal += lab;
}
if (about) {
  lazy.push(['about words (heaviest language)-xxxxxxxx.js', about]);
  lazyTotal += about;
}
let total = 0;
for (const buf of files.values()) total += buf.length;
const sheets = [...html.matchAll(/<link[^>]*rel="stylesheet"[^>]*href="\.?\/?([^"]+\.css)"/g)].map((m) => m[1]);
let cssGz = 0;
for (const r of sheets) if (files.has(r)) cssGz += gzipSync(files.get(r)).length;

const kb = (n) => (n / 1024).toFixed(1);
const firstKb = (firstGz + lang) / 1024;
const heaviest = lazy.sort((a, b) => b[1] - a[1])[0];
console.log(
  `bundle (gzip): first screen ${kb(firstGz)} kB + ${kb(lang)} kB heaviest language = ${firstKb.toFixed(1)} kB (budget ${FIRST_GZ_KB}), ${first.size} chunks`,
);
console.log(
  `  lazy: ${lazy.length} chunks, ${kb(lazyTotal)} kB (budget ${LAZY_TOTAL_GZ_KB}); heaviest ${heaviest ? `${heaviest[0]} ${kb(heaviest[1])}` : 'none'} kB (budget ${LAZY_EACH_GZ_KB} each)`,
);
console.log(`  ${lazy.map(([n, s]) => `${n.replace(/-[A-Za-z0-9_-]{8}\.js$/, '')} ${kb(s)}`).join(', ')}`);
console.log(`  first-screen CSS ${kb(cssGz)} kB in ${sheets.length} sheet(s) (budget ${FIRST_CSS_GZ_KB})`);
console.log(`  whole build ${(total / 2 ** 20).toFixed(2)} MB (budget ${TOTAL_MB})`);
const over = [];
if (firstKb > FIRST_GZ_KB) over.push(`first screen ${firstKb.toFixed(1)} kB > ${FIRST_GZ_KB}`);
for (const [n, s] of lazy) {
  const cap = OWN_CAP[/^(\w+)-[\w-]{8}\.js$/.exec(n)?.[1]] ?? LAZY_EACH_GZ_KB;
  if (s / 1024 > cap) over.push(`${n} ${kb(s)} kB > ${cap}`);
}
if (lazyTotal / 1024 > LAZY_TOTAL_GZ_KB) over.push(`lazy total ${kb(lazyTotal)} kB > ${LAZY_TOTAL_GZ_KB}`);
if (!sheets.length) over.push(`no stylesheet linked from ${DIST}/index.html`);
if (cssGz / 1024 > FIRST_CSS_GZ_KB) over.push(`first-screen CSS ${kb(cssGz)} kB > ${FIRST_CSS_GZ_KB}`);
if (total / 2 ** 20 > TOTAL_MB) over.push(`whole build ${(total / 2 ** 20).toFixed(2)} MB > ${TOTAL_MB}`);
// §3.3.211: the lab's core chunk imports none of the departments' (one chunk since §3.3.216, `labRules`; anything
// else named after the lab that reads the core would be as much of a ring). Every department imports the core, so an import
// back is a ring, and whichever chunk of a ring is asked for first reads the others before they have run: the core
// read the crew's table that way and threw, and the garage and every page of the lab stayed shut. No unit test sees
// it, there being no chunks in one. A table the core reads goes in its chunk (vite.config.ts `lab`).
// §3.3.216: and so for any ring the core or the rules are part of, however many chunks it goes round through.
const reads = new Map();
for (const [r, buf] of files)
  if (r.endsWith('.js'))
    reads.set(
      r.slice(r.lastIndexOf('/') + 1),
      [...buf.toString().matchAll(STATIC)].map((m) => m[1]),
    );
const cores = [...reads.keys()].filter((n) => /^lab(?:Rules)?-[\w-]{8}\.js$/.test(n));
if (cores.length !== 2) over.push(`expected the lab's two core chunks, found ${cores.join(', ') || 'none'}`);
for (const n of cores) {
  if (n.startsWith('lab-'))
    for (const x of reads.get(n)) if (/^lab(?!Words)[.A-Z]/.test(x)) over.push(`the lab's core chunk imports ${x}`);
  const from = new Map(reads.get(n).map((x) => [x, n]));
  for (const x of from.keys()) for (const y of reads.get(x) ?? []) if (!from.has(y)) from.set(y, x);
  if (from.has(n)) {
    const way = [n];
    do way.unshift(from.get(way[0]));
    while (way[0] !== n);
    over.push(`a ring of chunks: ${way.join(' > ')}`);
  }
}
if (over.length) {
  console.error(`bundle fails: ${over.join('; ')}`);
  process.exit(1);
}
