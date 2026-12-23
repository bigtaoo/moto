// The layers (S02): the game flow (src/*.ts) never reaches into the view (src/view/) or the app layer
// (src/app/) at run time, and the view never reaches into the app layer. src/app/ wires the flow to the
// view; main.ts makes the parts and hands them over. A type-only import couples nothing and is allowed.
// The sim's own rule (no view, no DOM) is src/sim/determinism.test.ts's.
//
// T03: the app layer is scanned too (it never reaches back into main.ts), and the view never writes the
// save itself: what a screen changes is kept by a flow-layer function (book.ts takePage, rebirth.ts
// rebuildNow, settingsMore.ts), so every write sits where the tests can reach it.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** Flow-layer files that may import the view anyway: the entry, which wires everything. */
const WIRES = ['main.ts'];

interface Imp {
  path: string;
  typeOnly: boolean;
}

/** Every static import and re-export, and every dynamic import, of a source file. */
export function importsOf(text: string): Imp[] {
  const out: Imp[] = [];
  for (const m of text.matchAll(/^[ \t]*(?:import|export)\b([^;'"]*?)\bfrom\s*['"]([^'"]+)['"]/gm)) {
    out.push({ path: m[2], typeOnly: /^\s+type\b/.test(m[1]) });
  }
  for (const m of text.matchAll(/^[ \t]*import\s*['"]([^'"]+)['"]/gm)) out.push({ path: m[1], typeOnly: false });
  for (const m of text.matchAll(/\bimport\(\s*['"]([^'"]+)['"]\s*\)/g)) out.push({ path: m[1], typeOnly: false });
  return out;
}

/** The calls that write the save: only the flow and the app layer make them. */
export const SAVE_WRITE = /\b(?:storeSave|store\.(?:write|slot|hold))\s*\(/;

const read = (dir: string, deep = false) =>
  readdirSync(join(__dirname, dir), { recursive: deep, encoding: 'utf8' })
    .map((f) => f.replace(/\\/g, '/'))
    .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'))
    .map((f) => {
      const text = readFileSync(join(__dirname, dir, f), 'utf8');
      return { rel: dir === '.' ? f : `${dir}/${f}`, imps: importsOf(text), text };
    });

const flow = read('.');
const view = read('view');
const app = read('app');
// G01: the crash lab is flow (src/lab/) with screens of its own (src/view/lab/)
const lab = read('lab', true);
const labView = read('view/lab', true);
/** A department's shell may name its page's and its row's chunks: `() => import('../../view/lab/box')`. */
const SHELL = /^lab\/\w+\/index\.ts$/;
const runs = (f: (typeof lab)[number]) => f.imps.filter((i) => !i.typeOnly).map((i) => i.path);

describe('layers', () => {
  it('scans the flow and the view', () => {
    expect(flow.map((f) => f.rel)).toEqual(
      expect.arrayContaining(['gameFlow.ts', 'loop.ts', 'shopping.ts', 'telemetry.ts', 'main.ts']),
    );
    expect(view.map((f) => f.rel)).toEqual(expect.arrayContaining(['view/hud.ts', 'view/react.ts', 'view/wiring.ts']));
    expect(app.map((f) => f.rel)).toEqual(
      expect.arrayContaining(['app/boot.ts', 'app/director.ts', 'app/race.ts', 'app/overScreens.ts']),
    );
  });

  it('keeps the app layer from reaching back into the entry', () => {
    const leaks = app.flatMap((f) =>
      f.imps.filter((i) => !i.typeOnly && /^\.\.\/main(\.ts)?$/.test(i.path)).map((i) => `${f.rel}: ${i.path}`),
    );
    expect(leaks).toEqual([]);
  });

  it('leaves writing the save to the flow and the app layer, never a screen', () => {
    const writers = view.filter((f) => SAVE_WRITE.test(f.text)).map((f) => f.rel);
    expect(writers).toEqual([]);
  });

  it('knows a save write when it sees one', () => {
    expect(SAVE_WRITE.test('storeSave(save);')).toBe(true);
    expect(SAVE_WRITE.test('  storeSave (changeMore.wipe(save));')).toBe(true);
    expect(SAVE_WRITE.test('store.write(json, now);')).toBe(true);
    expect(SAVE_WRITE.test('void store.hold(true)')).toBe(true);
    expect(SAVE_WRITE.test('void store.settled().then(reload)')).toBe(false);
    expect(SAVE_WRITE.test("import { storeSave, type Save } from '../meta';")).toBe(false);
  });

  it('keeps the flow out of the view and the app layer', () => {
    const leaks = flow
      .filter((f) => !WIRES.includes(f.rel))
      .flatMap((f) =>
        f.imps.filter((i) => !i.typeOnly && /^\.\/(view|app)\//.test(i.path)).map((i) => `${f.rel}: ${i.path}`),
      );
    expect(leaks).toEqual([]);
  });

  it('keeps the view out of the app layer', () => {
    const leaks = view.flatMap((f) =>
      f.imps.filter((i) => !i.typeOnly && /^\.\.\/app\//.test(i.path)).map((i) => `${f.rel}: ${i.path}`),
    );
    expect(leaks).toEqual([]);
  });

  it('holds the crash lab to the same: out of the view and the app, but for the chunks its shells name', () => {
    expect(lab.map((f) => f.rel)).toEqual(expect.arrayContaining(['lab/core/run.ts', 'lab/box/index.ts']));
    const leaks = lab.flatMap((f) =>
      runs(f)
        .filter((p) => /(^|\/)(view|app|main)(\/|$)/.test(p))
        .filter((p) => !(SHELL.test(f.rel) && p.startsWith('../../view/lab/')))
        .map((p) => `${f.rel}: ${p}`),
    );
    expect(leaks).toEqual([]);
    const up = labView.flatMap((f) =>
      runs(f)
        .filter((p) => /(^|\/)app\//.test(p))
        .map((p) => `${f.rel}: ${p}`),
    );
    expect(up).toEqual([]);
    expect(labView.filter((f) => SAVE_WRITE.test(f.text)).map((f) => f.rel)).toEqual([]);
  });

  it('keeps a shell light: it fetches, and imports nothing itself (all of them are one chunk)', () => {
    const shells = lab.filter((f) => SHELL.test(f.rel));
    expect(shells.length).toBe(17);
    // `importsOf` lists a dynamic import too; what is left when those are taken out is static
    const heavy = shells.flatMap((f) =>
      importsOf(f.text.replace(/\bimport\([^)]*\)/g, ''))
        .filter((i) => !i.typeOnly)
        .map((i) => `${f.rel}: ${i.path}`),
    );
    expect(heavy).toEqual([]);
  });

  it('keeps every wiring exception in use', () => {
    for (const w of WIRES)
      expect(flow.find((f) => f.rel === w)?.imps.some((i) => i.path.startsWith('./view/'))).toBe(true);
  });

  it('reads imports, type-only ones apart', () => {
    const src =
      "import './style.css';\nimport type { A } from './view/a';\nimport {\n  b,\n  type C,\n} from './view/b';\nexport { d } from './d';\nconst e = await import('./view/e');\n// import { f } from './view/f';\n";
    expect(importsOf(src)).toEqual([
      { path: './view/a', typeOnly: true },
      { path: './view/b', typeOnly: false },
      { path: './d', typeOnly: false },
      { path: './style.css', typeOnly: false },
      { path: './view/e', typeOnly: false },
    ]);
  });
});
