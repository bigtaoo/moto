// §3.3.266: what a build's own code makes of the power in each save: the number, and what every department adds.
//
//   node scripts/upgrade/power.mjs <old sources> <new sources> <file.json>
//
// The file holds `{ name: save }`. One line a save: the archive's level, the power, and the departments that add
// more or less than they did. `by` is what the power falls by with that department's numbers left out, which both
// versions can be asked (src/lab/core/share.ts is only in the new one). The sources go through vite, as in the game:
// the departments' rules come out of `import.meta.glob`, and without it the lab silently has none.

import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { createServer } from 'vite';

/** `{ name: { cls, level, power, by, asked } }`, as the sources in `root` count it. */
export async function powers(root, saves) {
  const vite = await createServer({
    root: resolve(root),
    configFile: false,
    logLevel: 'error',
    appType: 'custom',
    optimizeDeps: { noDiscovery: true },
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  });
  try {
    const from = (path) => vite.ssrLoadModule(`/src/${path}`);
    const { parseSave } = await from('meta.ts');
    const { lab } = await from('lab/core/run.ts');
    const { power, powerOf, asked } = await from('lab/core/power.ts');
    const { total } = await from('lab/core/build.ts');
    const { classOf } = await from('lab/core/price.ts');
    const { levelOf } = await from('lab/archive/levels.ts');
    await lab.preload();
    if (!lab.whole) throw new Error(`${root}: not every department's rules are in`);
    const one = (raw) => {
      const now = raw.at ? raw.at + 60_000 : Date.now();
      const save = parseSave(JSON.stringify(raw));
      const adds = lab.adds(save, now);
      const [all, cls] = [power(lab, save, now), classOf(save)];
      const without = (id) => powerOf(total(adds.filter((x) => x.id !== id).map((x) => x.add)), cls);
      const by = adds.map(({ id }) => [id, all - without(id)]).filter(([, n]) => n);
      return {
        cls,
        level: levelOf(save),
        power: all,
        by: Object.fromEntries(by),
        asked: asked(lab, save),
      };
    };
    return Object.fromEntries(Object.entries(saves).map(([name, raw]) => [name, one(raw)]));
  } finally {
    await vite.close();
  }
}

/** One save's line: what it was, what it is, and which departments moved it. */
export function shown(name, was, now) {
  const ids = [...new Set([...Object.keys(was.by), ...Object.keys(now.by)])].filter((id) => was.by[id] !== now.by[id]);
  const moved = ids.map((id) => `${id} ${was.by[id] ?? 0} to ${now.by[id] ?? 0}`).join(', ');
  const share = `${(((now.power - was.power) / was.power) * 100).toFixed(1)}%`;
  const next = was.asked === now.asked ? now.asked : `${was.asked} to ${now.asked}`;
  return `${name}: class ${now.cls}, archive level ${was.level} to ${now.level}, power ${was.power} to ${now.power} (${share}; the next race asks ${next}); ${moved}`;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [old, now, file] = process.argv.slice(2);
  const saves = JSON.parse(readFileSync(file, 'utf8'));
  const [a, b] = [await powers(old, saves), await powers(now, saves)];
  for (const name of Object.keys(saves)) console.log(shown(name, a[name], b[name]));
}
