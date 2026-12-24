// A page's stylesheet stays on the page once it has been opened, so two departments that name a thing alike dress each
// other's: the training ground's line of points was squashed to a bar by the trophy room's (R11).
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const DEPTS =
  'archive box crew gear hunt huntbar lab league licence lobby market mods rally research ride sponsor tower train trophy'.split(
    ' ',
  );
/** Everybody's: the frame a page stands in, and the attribute for less movement. */
const SHARED = new Set(['overlay', 'card', 'pbody', 'cuphead', 'primary', 'calm', 'morebody', 'morepage']);

/** The classes a rule of this file starts from, and so sets the look of wherever they turn up. */
function starts(file: string): string[] {
  const css = readFileSync(`src/${file}`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const names = [...css.matchAll(/([^{}]+)\{/g)].flatMap(([, sel]) =>
    sel.split(',').map((s) => /^\.([a-z][\w-]*)/.exec(s.trim())?.[1] ?? ''),
  );
  return [...new Set(names)].filter((n) => n && !SHARED.has(n));
}

describe('department stylesheets', () => {
  it('no class of a department is dressed by another stylesheet too', () => {
    const files = readdirSync('src').filter((f) => /^style\..*css$|^style\.css$/.test(f));
    const by = new Map<string, string[]>();
    for (const f of files) for (const n of starts(f)) by.set(n, [...(by.get(n) ?? []), f]);
    const twice = [...by].filter(([, fs]) => fs.length > 1 && fs.some((f) => DEPTS.includes(f.split('.')[1])));
    expect(twice).toEqual([]);
  });
});
