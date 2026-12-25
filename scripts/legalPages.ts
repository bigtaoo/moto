// P11, P10: what the build is told in private, out of the environment or a `.env.local` that git does not keep:
//   LEGAL_NAME     who answers for the game
//   LEGAL_EMAIL    the address players write to; the About page's Feedback needs no more than this one
//   LEGAL_ADDRESS  the postal address, its lines parted by `|`
// and the pages made with it: legal/*.md, the privacy policy and the terms in English and German, become
// dist/legal/*.html. All of them or none (`legalPlan`): a build that lacks a value, a text still marked a draft
// or with a question open in it ([[...]]) gives no page, and the game then has no link to one. So a push to main
// cannot put a placeholder or a draft on the web. A value is never printed here, only the name of the variable.
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { loadEnv, type Plugin } from 'vite';
import type { Legal } from '../src/legal.ts';

/** An address that can stand in a page and in a link as it is. */
const MAIL = /^[\w.+-]+@[\w-]+(\.[\w-]+)+$/;

export type Env = Record<string, string | undefined>;

/** The pages there have to be, by the name of their file in legal/. */
export const PAGES = ['privacy.en', 'privacy.de', 'terms.en', 'terms.de'] as const;
/** What a text may leave open, and the variable that fills it. */
export const FILLS: Record<string, string> = { name: 'LEGAL_NAME', email: 'LEGAL_EMAIL', address: 'LEGAL_ADDRESS' };

const esc = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The values there are; one that cannot be what it says it is counts as not there. */
function given(env: Env): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(FILLS)) {
    const s = env[v]?.trim() ?? '';
    if (s && !/\{\{|\}\}|\[\[|\]\]/.test(s) && (k !== 'email' || MAIL.test(s))) out[k] = s;
  }
  return out;
}

export interface Text {
  status: string;
  title: string;
  updated: string;
  body: string;
}

/** A text: `key: value` lines, an empty line, the text. */
export function readText(raw: string): Text {
  const [head, ...rest] = raw.replace(/\r/g, '').split('\n\n');
  const of = (k: string): string => new RegExp(`^${k}: *(.*)$`, 'm').exec(head)?.[1].trim() ?? '';
  return { status: of('status'), title: of('title'), updated: of('updated'), body: rest.join('\n\n').trim() };
}

/** The little there is of Markdown in legal/: headings, lists and paragraphs. A line break stays one. */
export function render(body: string, vals: Record<string, string>): string {
  const line = (s: string): string =>
    esc(s).replace(/\{\{(\w+)\}\}/g, (all, k: string) => {
      const v = vals[k];
      if (!v) return all; // `legalPlan` has seen to it that there is one
      return k === 'address'
        ? v
            .split('|')
            .map((x) => esc(x.trim()))
            .join('<br>')
        : esc(v);
    });
  return body
    .split(/\n{2,}/)
    .map((b) => {
      const h = /^(#{1,2}) (.*)$/.exec(b);
      if (h) return `<h${h[1].length}>${line(h[2])}</h${h[1].length}>`;
      const rows = b.split('\n');
      if (rows.every((r) => r.startsWith('- ')))
        return `<ul>${rows.map((r) => `<li>${line(r.slice(2))}</li>`).join('')}</ul>`;
      return `<p>${rows.map(line).join('<br>')}</p>`;
    })
    .join('\n');
}

const page = (name: string, x: Text, vals: Record<string, string>): string => `<!doctype html>
<html lang="${name.split('.')[1]}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(x.title)} - Dummy Brawl</title>
<style>
body { margin: 0; background: #fff8e8; color: #2b2622; font: 16px/1.55 system-ui, sans-serif; }
main { max-width: 42em; margin: 0 auto; padding: 24px 18px 48px; overflow-wrap: anywhere; }
h1 { font-size: 1.7em; } h2 { font-size: 1.2em; margin-top: 1.8em; } li { margin: 0.35em 0; }
</style>
</head>
<body>
<main>
${render(x.body, vals).replace('</h1>', `</h1>\n<p>${esc(x.updated)}</p>`)}
</main>
</body>
</html>
`;

export interface Plan {
  /** By the name in the build; empty: no pages. */
  pages: Record<string, string>;
  /** Why there are none, for the log: names of files and variables, never a value. */
  why: string[];
}

/** The pages this build may carry: all of them, or none and why. `texts`: legal/'s files by name (`privacy.en`). */
export function legalPlan(env: Env, texts: Record<string, string>): Plan {
  const vals = given(env);
  const why: string[] = [];
  const lack = new Set<string>();
  const pages: Record<string, string> = {};
  for (const name of PAGES) {
    const x = readText(texts[name] ?? '');
    const all = `${x.title}\n${x.updated}\n${x.body}`;
    if (!x.title || !x.updated || !x.body) why.push(`legal/${name}.md is missing or has no title, date or text`);
    if (x.status !== 'final') why.push(`legal/${name}.md is not marked final`);
    if (/\[\[|\]\]/.test(all)) why.push(`legal/${name}.md has a question open ([[...]])`);
    for (const [, k] of all.matchAll(/\{\{([^}]*)\}\}/g)) {
      if (!FILLS[k]) why.push(`legal/${name}.md asks for {{${k}}}, which nothing fills`);
      else if (!vals[k]) lack.add(FILLS[k]);
    }
    pages[`legal/${name}.html`] = page(name, x, vals);
  }
  for (const v of lack) why.push(`${v} is not set, or is not what it should be`);
  // the last look, at what would go out
  if (!why.length && Object.values(pages).some((p) => /\{\{|\}\}|\[\[|\]\]/.test(p)))
    why.push('a page still has a placeholder in it');
  return why.length ? { pages: {}, why } : { pages, why };
}

/** What the game is told (`__LEGAL__`). */
export const legalFacts = (env: Env, plan: Plan): Legal => ({
  mail: given(env).email ?? null,
  pages: Object.keys(plan.pages).length > 0,
});

/** The texts as they are in the repository. */
export const legalTexts = (dir: string): Record<string, string> =>
  Object.fromEntries(
    readdirSync(dir)
      .filter((f) => f.endsWith('.md'))
      .map((f) => [f.slice(0, -3), readFileSync(join(dir, f), 'utf8')]),
  );

/** `told`: the environment to use instead of this machine's (the tests). */
export function legalPages(dir = 'legal', told?: Env): Plugin {
  let plan: Plan = { pages: {}, why: [] };
  return {
    name: 'legal-pages',
    config(user, { mode, command }) {
      const root = user.root ?? process.cwd();
      // the tests run without it, whatever this machine is set up with
      const env = told ?? (process.env.VITEST ? {} : loadEnv(mode, root, 'LEGAL_'));
      // a dev server has no built files to link to
      if (command === 'build') plan = legalPlan(env, legalTexts(resolve(root, dir)));
      return { define: { __LEGAL__: JSON.stringify(legalFacts(env, plan)) } };
    },
    generateBundle() {
      for (const [fileName, source] of Object.entries(plan.pages)) this.emitFile({ type: 'asset', fileName, source });
      if (plan.why.length) this.info(`no privacy page and no terms in this build:\n  ${plan.why.join('\n  ')}`);
    },
  };
}
