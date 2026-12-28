// Where Playwright's WebKit is on this computer. It is no dependency of the game's: neither the driver nor the browser
// is in package.json, and nothing here downloads them. `npx playwright@1.63.0 install webkit` does, once (about 65 MB
// to fetch, 170 on the disk, in Playwright's own folder); after it both are found where npm and Playwright keep them.
//
// PLAYWRIGHT=/path/to/node_modules/playwright-core picks the driver.

import { existsSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const CACHES = [
  process.env.npm_config_cache,
  process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'npm-cache'),
  join(homedir(), '.npm'),
];

function* drivers() {
  if (process.env.PLAYWRIGHT) return yield process.env.PLAYWRIGHT;
  for (const cache of CACHES) {
    const npx = cache && join(cache, '_npx');
    if (!npx || !existsSync(npx)) continue;
    for (const d of readdirSync(npx)) yield join(npx, d, 'node_modules', 'playwright-core');
  }
}

/** The driver whose WebKit is there, or null. */
export function find() {
  for (const at of drivers()) {
    if (!existsSync(at)) continue;
    const pw = require(at);
    if (existsSync(pw.webkit.executablePath())) return pw;
  }
  return null;
}

export const HOW =
  "Playwright's WebKit is not on this computer: `npx playwright@1.63.0 install webkit` fetches it, or PLAYWRIGHT= says where playwright-core is";
