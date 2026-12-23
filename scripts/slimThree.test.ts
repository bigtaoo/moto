import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { slim, squeeze, UNUSED } from './slimThree.ts';

// asked for the way node finds it: a git worktree has no node_modules of its own
const build = dirname(createRequire(__filename).resolve('three'));
const three = readFileSync(join(build, 'three.module.js'), 'utf8');
const strings = (code: string) =>
  new Map([...code.matchAll(/^(?:var|const) ([\w$]+) = ("(?:[^"\\]|\\.)*");$/gm)].map((m) => [m[1], JSON.parse(m[2])]));

describe('three.js, slimmed for the build (§3.3.176)', () => {
  it('drops what only a reader needs, and keeps every line a line', () => {
    expect(squeeze('#ifdef A\n\t// why\n\tfloat x = 1.0; // one\n\n\t/* two\n lines */\n#endif\n')).toBe(
      '#ifdef A\nfloat x = 1.0;\n#endif',
    );
  });

  it('empties the unused materials and nothing a used one includes', () => {
    const before = strings(three);
    const after = strings(slim(three));
    const table = new Map([...three.matchAll(/^\t(\w+): ([\w$]+),?$/gm)].map((m) => [m[1], m[2]]));
    const seen = new Set<string>();
    const look = (name: string) => {
      if (seen.has(name)) return;
      seen.add(name);
      const v = table.get(name) as string;
      expect(after.get(v), name).toBe(before.get(v).includes('\n') ? squeeze(before.get(v)) : before.get(v));
      for (const m of before.get(v).matchAll(/#include <(\w+)>/g)) look(m[1]);
    };
    // what this game draws with, and what three.js draws with by itself (background, shadows, environment)
    for (const m of ['meshbasic', 'meshlambert', 'meshtoon', 'depth', 'background', 'backgroundCube', 'cube', 'sprite'])
      for (const end of ['_vert', '_frag']) look(m + end);
    expect(seen.size).toBeGreaterThan(60);
    for (const u of Object.keys(UNUSED)) expect(after.get(table.get(`${u}_frag`) as string), u).toBe('');
    expect(slim(three).length).toBeLessThan(three.length - 40_000);
  });

  it('is told when the game starts to use one of them', () => {
    const src = join(__dirname, '../src');
    const names = new RegExp(`\\b(?:${Object.values(UNUSED).flat().join('|')})\\b`);
    const users = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter(
      (f) => f.endsWith('.ts') && names.test(readFileSync(join(src, f), 'utf8')),
    );
    expect(users, 'take it off UNUSED in scripts/slimThree.ts, or it draws nothing in the build').toEqual([]);
  });
});
