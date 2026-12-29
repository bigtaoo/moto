// §3.3.269: the whole server on this machine, under many people, bad input, a broken disk and restarts. Not in CI.
//
//   npx tsx scripts/serverDrill.mjs [--only load,bad,disk,restart] [--long 10] [--json file]
//        --long   minutes of rooms opened, raced and left, to see whether anything stays behind
//
// It starts servers of its own on free ports of 127.0.0.1, each writing to a folder of its own under the temp folder,
// and asks nothing of any other machine. Many addresses are played by the header the tunnel writes (cf-connecting-ip).
// Exit 0 only when everything checked holds.
import { writeFileSync } from 'node:fs';
import { Findings } from './serverdrill/net.mjs';

const args = process.argv.slice(2);
const flag = (k) => (args.includes(`--${k}`) ? (args[args.indexOf(`--${k}`) + 1] ?? '') : '');
const PARTS = {
  load: async () => (await import('./serverdrill/load.mjs')).load,
  bad: async () => (await import('./serverdrill/bad.mjs')).bad,
  disk: async () => (await import('./serverdrill/disk.mjs')).disk,
  restart: async () => (await import('./serverdrill/restart.mjs')).restart,
};
const only = flag('only') ? flag('only').split(',') : Object.keys(PARTS);
const long = Number(flag('long')) || 0;

const from = Date.now();
const all = [];
async function run(part) {
  const f = new Findings(part);
  const t = Date.now();
  try {
    await (await PARTS[part]())(f, { long });
  } catch (e) {
    f.check('the drill itself ran through', false, e.stack);
  }
  all.push(...f.list);
  console.log(`\n${part} (${((Date.now() - t) / 1000).toFixed(0)} s)`);
  for (const { ok, what, said } of f.list)
    console.log(`  ${ok === null ? '·' : ok ? 'ok ' : 'NO '} ${what}${said ? `: ${said}` : ''}`);
}

// The load alone, for its times; the rest side by side, each on a server of its own.
if (only.includes('load')) await run('load');
await Promise.all(only.filter((p) => p !== 'load').map(run));

const bad = all.filter((x) => x.ok === false).length;
console.log(`\n${all.filter((x) => x.ok).length} hold, ${bad} do not, ${((Date.now() - from) / 1000).toFixed(0)} s`);
if (flag('json')) writeFileSync(flag('json'), JSON.stringify(all, null, 1));
process.exit(bad ? 1 : 0);
