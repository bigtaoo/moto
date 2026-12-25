// The web build on our own domain, made installable (P06): copies dist to dist-web and adds there the
// manifest, the icons, the service worker and the script in the page that registers it.
//
//   node scripts/webApp.mjs <dist> <dist-web> [--off]
//
// dist itself is left as it is. The packages for Playgama and CrazyGames are made from dist, and a portal's
// frame is no place for a worker of ours; scripts/no_worker.py stops either package that has one in it.
//
// TO SWITCH THE WORKER OFF: set WORKER to false and deploy, once. Every browser that has one drops it and its
// copies the next time the game is opened. Leaving sw.js out (or going back to a commit from before P06) does
// not do that: to a browser a 404 there means "no news", and the old worker stays.
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { icon, SKY } from './webapp/icons.mjs';

const WORKER = true;

const HERE = join(dirname(fileURLToPath(import.meta.url)), 'webapp');
const [dist, out] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const on = WORKER && !process.argv.includes('--off');

const stop = (why) => {
  console.error(`webApp: ${why}`);
  process.exit(1);
};
if (!dist || !out) stop('usage: node scripts/webApp.mjs <dist> <dist-web> [--off]');
if (!existsSync(join(dist, 'index.html'))) stop(`${dist}/index.html missing: run the build first`);
// the folder is emptied first: only ever one of our own
if (!basename(resolve(out)).startsWith('dist-web')) stop(`${out}: the folder's name has to start with dist-web`);

const part = (name) => readFileSync(join(HERE, name), 'utf8').replaceAll('\r\n', '\n');
/** A script without its comment lines, for the page and the worker. */
const bare = (name) =>
  part(name)
    .split('\n')
    .filter((l) => l.trim() && !/^\s*(\/\/|\/\*.*\*\/$)/.test(l))
    .join('\n');
/** Replace `from`, which has to be there exactly once: index.html moves on without this file. */
function put(text, from, to) {
  if (text.split(from).length !== 2) stop(`index.html: expected exactly one ${from}`);
  return text.replace(from, () => to);
}
const hex = (c) => `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;

rmSync(out, { recursive: true, force: true });
cpSync(dist, out, { recursive: true });

// --- the manifest and the icons
mkdirSync(join(out, 'icons'));
const drawn = { 'icon-192.png': [192, 1, null], 'icon-512.png': [512, 1, null] };
// a launcher cuts a maskable icon to its own shape: what matters stays inside the middle 80 %
drawn['mask-512.png'] = [512, 0.72, SKY];
drawn['apple-180.png'] = [180, 0.8, SKY];
for (const [name, args] of Object.entries(drawn)) writeFileSync(join(out, 'icons', name), icon(...args));
const png = (name, size, purpose) => ({ src: `./icons/${name}`, sizes: `${size}x${size}`, type: 'image/png', purpose });
const manifest = {
  id: './',
  name: 'Dummy Brawl',
  short_name: 'Dummy Brawl',
  start_url: './',
  scope: './',
  display: 'standalone',
  background_color: hex(SKY),
  theme_color: hex(SKY),
  categories: ['games'],
  icons: [png('icon-192.png', 192, 'any'), png('icon-512.png', 512, 'any'), png('mask-512.png', 512, 'maskable')],
};
writeFileSync(join(out, 'manifest.webmanifest'), `${JSON.stringify(manifest, null, 2)}\n`);

// --- the page
const BRIDGE = '<script defer src="https://bridge.playgama.com/v2/stable/playgama-bridge.js"></script>';
let page = readFileSync(join(out, 'index.html'), 'utf8');
page = put(page, BRIDGE, BRIDGE.replace('<script defer', '<script defer onerror="window.__noBridge?.()"'));
page = put(
  page,
  '<meta charset="utf-8" />',
  [
    '<meta charset="utf-8" />',
    '<link rel="manifest" href="./manifest.webmanifest" />',
    `<meta name="theme-color" content="${hex(SKY)}" />`,
    '<link rel="apple-touch-icon" href="./icons/apple-180.png" />',
    `<script>\n${bare(on ? 'page.js' : 'pageOff.js')}\n</script>`,
  ].join('\n    '),
);
writeFileSync(join(out, 'index.html'), page);

// --- the worker
if (!on) {
  writeFileSync(join(out, 'sw.js'), bare('off.js'));
  console.log(`${out}/: the worker is switched OFF; browsers that have one drop it when the game is next opened`);
  process.exit(0);
}
const ASSETS = 'assets/';
/** What keeps its name from build to build: a folder of them ends in a slash. */
const NAMED = ['audio/', 'playgama-bridge-config.json'];
const HASHED = /-[\w-]{8}\.[a-z0-9]+$/;
const files = {};
let bytes = 0;
for (const e of readdirSync(dist, { recursive: true, withFileTypes: true })) {
  if (!e.isFile()) continue;
  const path = join(e.parentPath, e.name);
  const name = path.slice(join(dist, '/').length).replaceAll('\\', '/');
  if (name === 'index.html' || name.endsWith('.txt')) continue;
  if (name.startsWith(ASSETS)) {
    if (!HASHED.test(name)) stop(`${name}: no hash in its name, so a copy of it could be out of date`);
  } else if (!NAMED.some((n) => name === n || (n.endsWith('/') && name.startsWith(n))))
    stop(`${name}: a new kind of file; say in NAMED whether the worker keeps it`);
  const body = readFileSync(path);
  bytes += body.length;
  files[name] = `sha256-${createHash('sha256').update(body).digest('base64')}`;
}
const names = Object.keys(files).sort();
const build = { files: Object.fromEntries(names.map((n) => [n, files[n]])), page, assets: ASSETS, named: NAMED };
// the same build gives the same worker, byte for byte, and a browser that has it does nothing
const version = createHash('sha256').update(JSON.stringify(build)).digest('hex').slice(0, 12);
writeFileSync(
  join(out, 'sw.js'),
  bare('sw.js').replace('= BUILD;', () => `= ${JSON.stringify({ version, ...build })};`),
);
console.log(`${out}/: build ${version}, the worker keeps ${names.length} files, ${(bytes / 2 ** 20).toFixed(2)} MB`);
