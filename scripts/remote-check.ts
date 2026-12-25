// P13: look over the remote switches (server/README.md "The switches") before they go on the box, or as they
// are now:
//   npx tsx scripts/remote-check.ts config.json
//   npx tsx scripts/remote-check.ts https://dx.gamestao.com/config
// It reads them with the game's own reader (src/remoteLoad.ts), which drops the whole file for one wrong value,
// and names every placement, product and department the game doesn't have: those the game passes over without a
// word, so a slip in a name would look like a switch that does nothing.

import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import config from '../public/playgama-bridge-config.json';
import { SHELLS } from '../src/lab/core/registry';
import { PRODUCTS } from '../src/platformPay';
import { parseRemote } from '../src/remoteLoad';

const ids = (list: readonly { id: string }[]): string[] => list.map((x) => x.id);

/** What can be switched, out of the tables the game itself uses (src/bridgeConfig.test.ts keeps the first two
 *  equal to the code). The lab's core and its lobby are not departments but what the departments stand in. */
export const NAMES = {
  ads: [...ids(config.advertisement.rewarded.placements), ...ids(config.advertisement.interstitial.placements)],
  products: [...PRODUCTS] as string[],
  depts: ids(SHELLS).filter((id) => id !== 'core' && id !== 'lobby'),
};

/** What is wrong with the file's text, a line each; nothing when it does what it says. */
export function problems(text: string): string[] {
  let v: unknown;
  try {
    v = JSON.parse(text.replace(/^\uFEFF/, ''));
    parseRemote(v);
  } catch (e) {
    return [`the game would drop the whole file: ${e instanceof Error ? e.message : String(e)}`];
  }
  const o = v as Record<string, Record<string, unknown> | undefined>;
  const out = Object.keys(o)
    .filter((k) => k !== 'events' && !(k in NAMES))
    .map((k) => `"${k}" is not a kind of switch: passed over`);
  for (const [kind, known] of Object.entries(NAMES))
    for (const id of Object.keys(o[kind] ?? {}))
      if (!known.includes(id)) out.push(`${kind}: no "${id}" in the game: passed over. There are: ${known.join(', ')}`);
  return out;
}

async function main(at: string): Promise<void> {
  const text = /^https?:/.test(at) ? await (await fetch(at)).text() : readFileSync(at, 'utf8');
  const bad = problems(text);
  for (const line of bad) console.log(line);
  if (bad.length) process.exitCode = 1;
  else console.log(`in order:\n${text.trim()}`);
}

if (process.argv[2] && import.meta.url === pathToFileURL(process.argv[1]).href) void main(process.argv[2]);
