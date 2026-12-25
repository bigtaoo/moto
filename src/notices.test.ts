// P11: the About page's list of other people's work against what the game is really made with. A package added
// to `dependencies`, a font put in src/assets or a script asked for in index.html fails here until it has its
// line in src/notices.ts and its text in NOTICE; so does a line for something that is gone.
import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { NOTICES } from './notices';

const read = (p: string) => readFileSync(p, 'utf8').replace(/\r/g, '');
const flat = (s: string) =>
  s
    .replace(/^\uFEFF/, '')
    .replace(/\s+/g, ' ')
    .trim();
const notice = read('NOTICE');
const named = (k: 'npm' | 'font' | 'script') => NOTICES.flatMap((n) => n[k] ?? []).sort();

describe("the notices for other people's work", () => {
  const pkg = JSON.parse(read('package.json')) as { dependencies: Record<string, string> };

  it('are one for each package the game ships with, no more', () => {
    expect(named('npm')).toEqual(Object.keys(pkg.dependencies).sort());
  });

  it('are one for each font and each script from outside', () => {
    const fonts = readdirSync('src/assets', { recursive: true }).map(String);
    expect(named('font')).toEqual(fonts.filter((f) => /\.(woff2?|ttf|otf)$/.test(f)).sort());
    const scripts = [...read('index.html').matchAll(/<(?:script|link)[^>]+(?:src|href)="(https?:[^"]+)"/g)];
    expect(named('script')).toEqual(scripts.map((m) => m[1]).sort());
  });

  it('each say where the thing comes from, once', () => {
    for (const n of NOTICES) expect([n.npm, n.font, n.script].filter(Boolean), n.name).toHaveLength(1);
  });

  for (const n of NOTICES.filter((x) => x.npm)) {
    it(`${n.name}: the licence is the package's own, and NOTICE has its whole text`, () => {
      const dir = `node_modules/${n.npm}`;
      expect((JSON.parse(read(`${dir}/package.json`)) as { license: string }).license).toBe(n.licence);
      const file = readdirSync(dir).find((f) => /^licen[cs]e/i.test(f)) ?? '';
      const text = flat(read(`${dir}/${file}`));
      expect(text).toContain(n.by);
      expect(flat(notice)).toContain(text);
    });
  }

  for (const n of NOTICES.filter((x) => x.font)) {
    it(`${n.name}: NOTICE has the whole licence that lies beside the font`, () => {
      const beside = `src/assets/${n.font?.replace(/\.\w+$/, '')}.LICENSE.txt`;
      expect(existsSync(beside), beside).toBe(true);
      expect(flat(read(beside))).toContain(n.by);
      expect(flat(notice)).toContain(flat(read(beside)));
    });
  }

  it('are the parts of NOTICE, with the same licence and address, and there are no others', () => {
    const parts = [...notice.matchAll(/^={80}\n([^\n]+)\n([^\n]+)\n(https:[^\n]+)\n/gm)];
    expect(parts.map((m) => m.slice(1, 4))).toEqual(NOTICES.map((n) => [n.name, n.licence, n.home]));
  });
});
