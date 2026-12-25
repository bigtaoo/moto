// P11, P10: what a build is told in private (scripts/legalPages.ts), and the pages it may make with it: all four or
// none, and none with a placeholder, a draft or a question still in it. A push to main deploys the web build, so
// this is what keeps an unread text off the site.
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { build } from 'vite';
import { FILLS, legalFacts, legalPages, legalPlan, legalTexts, PAGES, readText, render, type Env } from './legalPages';

const NONE = { pages: {}, why: [] };
const ENV: Env = {
  LEGAL_NAME: 'Erika <b>Muster</b> & Co',
  LEGAL_EMAIL: 'someone@example.com',
  LEGAL_ADDRESS: 'Beispielweg 1 | 12345 "Musterstadt"',
};
const text = (s = 'final', more = ''): string =>
  `status: ${s}\ntitle: A title\nupdated: 1 January 2027\n\n# A title\n\n{{name}}\n{{address}}\nMail: {{email}}\n\n- one\n- two${more}\n`;
const all = (t: string): Record<string, string> => Object.fromEntries(PAGES.map((p) => [p, t]));

describe('what the game is told', () => {
  it('is nothing when the build was given nothing, or something that is no address', () => {
    for (const LEGAL_EMAIL of [undefined, '', '  ', '{{email}}', 'nobody', 'a@b', 'a@b.c?cc=d@e.f', '"><b>@x.org'])
      expect(legalFacts({ LEGAL_EMAIL }, NONE), String(LEGAL_EMAIL)).toEqual({ mail: null, pages: false });
  });

  it('is the address, trimmed, and whether there are pages', () => {
    const env = { ...ENV, LEGAL_EMAIL: ' some.one+game@example.co.uk ' };
    expect(legalFacts(env, legalPlan(env, all(text())))).toEqual({ mail: 'some.one+game@example.co.uk', pages: true });
    expect(legalFacts(env, legalPlan(env, all(text('draft'))))).toMatchObject({ pages: false });
  });
});

describe('the pages of a build', () => {
  const none = (env: Env, texts: Record<string, string>): string => {
    const p = legalPlan(env, texts);
    expect(p.pages).toEqual({});
    expect(p.why.length).toBeGreaterThan(0);
    const why = p.why.join('\n');
    for (const v of Object.values(ENV)) expect(why).not.toContain(v);
    return why;
  };

  it('are all four, filled in, when every value is there and every text is final', () => {
    const { pages, why } = legalPlan(ENV, all(text()));
    expect(why).toEqual([]);
    expect(Object.keys(pages)).toEqual(PAGES.map((p) => `legal/${p}.html`));
    for (const html of Object.values(pages)) {
      expect(html).not.toMatch(/\{\{|\[\[|status:|draft/);
      expect(html).toContain(
        '<p>Erika &lt;b&gt;Muster&lt;/b&gt; &amp; Co<br>Beispielweg 1<br>12345 &quot;Musterstadt&quot;<br>Mail: someone@example.com</p>',
      );
      expect(html).toContain('<ul><li>one</li><li>two</li></ul>');
      expect(html).toContain('<p>1 January 2027</p>');
    }
    expect(pages['legal/terms.de.html']).toContain('<html lang="de">');
  });

  it('are none when nothing is set, or only some of it, and the log names the variable and not a value', () => {
    expect(none({}, all(text()))).toMatch(/LEGAL_NAME[\s\S]*LEGAL_ADDRESS[\s\S]*LEGAL_EMAIL/);
    for (const v of Object.values(FILLS))
      for (const bad of [undefined, '', '   ', '{{name}}', '[[later]]'])
        expect(none({ ...ENV, [v]: bad }, all(text()))).toContain(`${v} is not set`);
    expect(none({ ...ENV, LEGAL_EMAIL: 'no address' }, all(text()))).toContain('LEGAL_EMAIL');
  });

  it('are none when one text of the four is a draft, has a question open, asks for something else or is not there', () => {
    const odd = {
      draft: /not marked final/,
      '': /not marked final/,
      Final: /not marked final/,
    };
    for (const [s, r] of Object.entries(odd)) expect(none(ENV, { ...all(text()), 'terms.de': text(s) })).toMatch(r);
    expect(none(ENV, { ...all(text()), 'privacy.de': text('final', '\n\n[[which age?]]') })).toMatch(/question open/);
    expect(none(ENV, { ...all(text()), 'privacy.de': text('final', '\n\n{{phone}}') })).toMatch(/nothing fills/);
    expect(none(ENV, { ...all(text()), 'privacy.de': text('final', '\n\n{{ name }}') })).toMatch(/nothing fills/);
    const { 'terms.en': _, ...three } = all(text());
    expect(none(ENV, three)).toMatch(/terms\.en\.md is missing/);
  });

  it('do not ask for a value no text uses: with no {{address}} there need be no address', () => {
    const t = text().replace('{{address}}\n', '');
    const { LEGAL_ADDRESS: _, ...env } = ENV;
    expect(Object.keys(legalPlan(env, all(t)).pages)).toHaveLength(4);
  });
});

describe('a real build', () => {
  const dirs: string[] = [];
  afterEach(() => {
    for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
  });
  const files = async (env: Env, t: string): Promise<string[]> => {
    const root = mkdtempSync(join(tmpdir(), 'legal-'));
    dirs.push(root);
    mkdirSync(join(root, 'legal'));
    for (const p of PAGES) writeFileSync(join(root, 'legal', `${p}.md`), t);
    writeFileSync(join(root, 'index.html'), '<script type="module" src="./main.js"></script>');
    writeFileSync(join(root, 'main.js'), 'document.title = JSON.stringify(__LEGAL__);');
    const out = await build({
      root,
      configFile: false,
      logLevel: 'silent',
      build: { write: false },
      plugins: [legalPages('legal', env)],
    });
    const got = (Array.isArray(out) ? out[0] : out) as {
      output: { fileName: string; code?: string; source?: unknown }[];
    };
    const js = got.output.map((o) => o.code ?? '').join('');
    expect(js).toContain(`pages:${got.output.some((o) => o.fileName.startsWith('legal/')) ? '!0' : '!1'}`);
    return got.output.map((o) => o.fileName).filter((f) => f.startsWith('legal/'));
  };

  it('has the pages and says so to the game, or has neither', async () => {
    expect((await files(ENV, text())).sort()).toEqual(PAGES.map((p) => `legal/${p}.html`).sort());
    expect(await files({}, text())).toEqual([]);
    expect(await files(ENV, text('draft'))).toEqual([]);
  });
});

describe('the texts in the repository', () => {
  const texts = legalTexts('legal');

  it('are the four, with no name, address or mail of anybody in them', () => {
    expect(Object.keys(texts).sort()).toEqual([...PAGES].sort());
    for (const [n, raw] of Object.entries(texts)) {
      expect(raw, n).not.toMatch(/@/);
      expect(raw, n).toMatch(/\{\{name\}\}\n|\{\{name\}\}\r\n/);
      const asked = [...raw.matchAll(/\{\{(.*?)\}\}/g)].map((m) => m[1]);
      for (const k of asked) expect(Object.keys(FILLS), n).toContain(k);
    }
  });

  it('say the same in both languages, as far as a count can tell', () => {
    const shape = (n: string): string[] =>
      readText(texts[n])
        .body.split('\n')
        .map((l) => /^(#+ |- |\[\[)/.exec(l)?.[1] ?? (l ? 'p' : ''))
        .filter(Boolean);
    expect(shape('privacy.de')).toEqual(shape('privacy.en'));
    expect(shape('terms.de')).toEqual(shape('terms.en'));
  });

  it('go into no build as they stand while one of them is a draft', () => {
    const draft = Object.values(texts).some((t) => readText(t).status !== 'final');
    if (draft) expect(legalPlan(ENV, texts).pages).toEqual({});
    else expect(legalPlan(ENV, texts).why).toEqual([]);
  });

  it('are plain headings, lists and paragraphs, which is all that is drawn', () => {
    for (const t of Object.values(texts))
      expect(render(readText(t).body, {})).not.toMatch(/^<p>(#|- )|\*\*|<br>(#|- )|\]\(/m);
  });
});
