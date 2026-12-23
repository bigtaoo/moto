// G01: the ledger (src/lab/core/wallet.ts) is the only way money and materials move in the lab. This reads
// every file under src/lab and src/view/lab, today's and those the departments' cards will add. The types
// say the same (`LabSave`, src/lab/core/dept.ts); this catches what they cannot, a parameter typed `Save`.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** Cash written past the ledger: `save.cash`, `s.cash`, `host.save.cash`; and whole saves written over. */
const CASH = [
  /\b(?:save|s)\s*(?:\.\s*cash|\[\s*['"]cash['"]\s*\])\s*(?:[-+*/%]?=(?![=>])|\+\+|--)/,
  /(?:\+\+|--)\s*(?:[\w.]+\.)?(?:save|s)\.cash\b/,
  /\bObject\s*\.\s*assign\(\s*(?:[\w.]+\.)?(?:save|s)\s*,/,
];
/** The materials' record in a form that can be written to. */
const CORE = [/\bcoreForWallet\b/, /\.lab\s*(?:\.\s*core|\[\s*['"]core['"]\s*\])/, /\bas\s+Core\b/];

/** The code without its comments: they may talk about what the code may not do. */
const code = (text: string): string => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"])\/\/.*$/gm, '$1');
const writes = (text: string, res: readonly RegExp[]): boolean => res.some((r) => r.test(code(text)));

const src = join(__dirname, '..');
const files = ['lab', 'view/lab'].flatMap((dir) =>
  readdirSync(join(src, dir), { recursive: true, encoding: 'utf8' })
    .map((f) => `${dir}/${f.replace(/\\/g, '/')}`)
    .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts')),
);
const text = (f: string): string => readFileSync(join(src, f), 'utf8');

describe('the ledger is the only way in', () => {
  it('reads both trees, department directories and all', () => {
    expect(files).toEqual(
      expect.arrayContaining(['lab/core/wallet.ts', 'lab/box/index.ts', 'lab/hunt/index.ts', 'view/lab/rows.ts']),
    );
  });

  it('for cash', () => {
    expect(files.filter((f) => writes(text(f), CASH))).toEqual(['lab/core/wallet.ts']);
  });

  it('for the materials', () => {
    expect(files.filter((f) => writes(text(f), CORE)).sort()).toEqual(['lab/core/state.ts', 'lab/core/wallet.ts']);
  });

  it('knows a write when it sees one', () => {
    for (const bad of [
      'save.cash += 5;',
      's.cash -= cost;',
      'host.save.cash = 0;',
      'c.save.cash++;',
      '--save.cash;',
      "save['cash'] = 1;",
      'Object.assign(save, { cash: 1 });',
    ])
      expect(writes(bad, CASH), bad).toBe(true);
    for (const fine of [
      'if (save.cash === 5) x();',
      'const c = save.cash;',
      'sum.cash += a.cash;',
      '// save.cash += 1',
    ])
      expect(writes(fine, CASH), fine).toBe(false);
    for (const bad of [
      'coreForWallet(save).data = 5;',
      'save.lab.core = {};',
      "save.lab['core'].data++",
      '(x as Core)',
    ])
      expect(writes(bad, CORE), bad).toBe(true);
    for (const fine of ['coreOf(save).data', "part(save, 'box').n = 1", 'const a = x as CoreView;'])
      expect(writes(fine, CORE), fine).toBe(false);
  });
});
