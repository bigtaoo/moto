// G02 (§3.3.176): three.js ships its shaders as they are written, comments and indents included, and every
// material's, used or not. None of it can be shaken out: they all hang off one object. This takes the comments,
// the indents and the blank lines out of the strings at build time, and empties the shaders of the materials
// below, which the game never makes, with the pieces nothing else includes. The dev server serves three.js
// untouched. slimThree.test.ts holds the game to the list.

import type { Plugin } from 'vite';

/** Materials the game doesn't make, by the name of their shader. A new one has to come off this list first. */
export const UNUSED: Record<string, string[]> = {
  meshphysical: ['MeshStandardMaterial', 'MeshPhysicalMaterial'],
  meshphong: ['MeshPhongMaterial'],
  meshmatcap: ['MeshMatcapMaterial'],
  meshnormal: ['MeshNormalMaterial'],
  linedashed: ['LineDashedMaterial'],
};

const LINE = /^(var|const) ([\w$]+) = ("(?:[^"\\]|\\.)*");$/gm;
const INCLUDE = /#include <(\w+)>/g;

/** A shader without what only a reader needs. Line breaks stay: `#` lines need them. */
export const squeeze = (glsl: string): string =>
  glsl
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/\/\/[^\n]*/g, '')
    .replace(/[ \t]*\n\s*/g, '\n')
    .trim();

/** build/three.module.js with its shader strings squeezed and the unused ones empty. */
export function slim(code: string): string {
  const text = new Map<string, string>();
  for (const [, , name, lit] of code.matchAll(LINE)) text.set(name, JSON.parse(lit) as string);
  // ShaderChunk's own names for them: `meshbasic_vert: vertex$f,`
  const at = code.indexOf('const ShaderChunk = {');
  const table = code.slice(at, code.indexOf('};', at));
  const chunk = new Map([...table.matchAll(/(\w+): ([\w$]+)/g)].map((m) => [m[1], m[2]]));
  if (at < 0 || chunk.size < 100) throw new Error('slimThree: three.js keeps its shaders some other way now');

  const need = new Set<string>();
  const visit = (name: string) => {
    if (need.has(name)) return;
    need.add(name);
    for (const [, inc] of (text.get(chunk.get(name) ?? '') ?? '').matchAll(INCLUDE)) visit(inc);
  };
  const reach = new Set<string>(); // what the unused materials include, whoever else does
  const walk = (name: string) => {
    if (reach.has(name)) return;
    reach.add(name);
    for (const [, inc] of (text.get(chunk.get(name) ?? '') ?? '').matchAll(INCLUDE)) walk(inc);
  };
  for (const u of Object.keys(UNUSED)) for (const end of ['_vert', '_frag']) walk(u + end);
  const root = (n: string) => /_(vert|frag)$/.test(n) && !Object.keys(UNUSED).some((u) => n.startsWith(`${u}_`));
  for (const n of chunk.keys()) if (root(n) || !reach.has(n)) visit(n);

  const empty = new Set([...chunk].filter(([n]) => !need.has(n)).map(([, v]) => v));
  return code.replace(LINE, (all, kind: string, name: string) => {
    const s = text.get(name) as string;
    if (empty.has(name)) return `${kind} ${name} = "";`;
    return s.includes('\n') ? `${kind} ${name} = ${JSON.stringify(squeeze(s))};` : all;
  });
}

export const slimThree = (): Plugin => ({
  name: 'slim-three',
  apply: 'build',
  transform: {
    filter: { id: /[\\/]three[\\/]build[\\/]three\.module\.js$/ },
    handler: (code) => ({ code: slim(code), map: null }),
  },
});
