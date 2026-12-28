// The UI audit's ruler (U01, §3.3.149): the same walk as scripts/ui_audit_shots.mjs, but at each screen it
// reads numbers off the page instead of taking a PNG -- the main button's box and whether it is on the first
// screen, buttons out of reach, buttons under 44 px, the smallest text, text squeezed to one word a line,
// text lying under something else, words that run over the edge of their plate, and whether the screen
// scrolls. What each number counts is in probe.mjs.
//
//   npm run build
//   node scripts/ui_audit/measure.mjs dist <outdir> [--lang de,zh] [--view 1280x720,384x636]
//
// Prints one row per screen per size and writes the same rows to <outdir>/measure.json and measure.md, so a
// card's before and after can be put side by side (U02-U08 measure the screens they redo the same way).

import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { sleep } from '../smoke/browser.mjs';
import { auditArgs, runAudit } from './flow.mjs';
import { probe } from './probe.mjs';
import { SCREENS, Session } from './session.mjs';

/** A session that measures where the audit's session photographs. */
class MeasureSession extends Session {
  rows = [];

  async shot(screen) {
    await this.settle();
    let m = await this.b.evaluate(`(${probe})()`);
    // a page fades in, in real time: on a busy machine it may still have no word to read, and reading nothing is
    // not finding nothing wrong
    for (let i = 0; i < 40 && !m.font; i++) {
      await sleep(250);
      m = await this.b.evaluate(`(${probe})()`);
    }
    this.rows.push({ tag: this.tag, screen, ...m });
    this.done.add(screen);
    this.skipped.delete(screen);
    console.log(` ${line(this.tag, screen, m)}`);
  }

  /** The clean backdrops are pictures of the scene with nothing on it: nothing to measure. */
  async clean(screen) {
    this.done.add(screen);
  }
}

const cell = (s) => String(s).replace(/\|/g, '/');
const primaryCell = (p) => (p ? `${p.x},${p.y} ${p.w}x${p.h}${p.in ? '' : ' OUT'}` : '-');
const fontCell = (f) => (f ? `${f.px} "${f.text.slice(0, 18)}"` : '-');

function line(tag, screen, m) {
  return [
    tag.padEnd(14),
    screen.padEnd(16),
    `main ${primaryCell(m.primary)}`.padEnd(26),
    `out ${m.out}`,
    `<44 ${m.small}`,
    `font ${fontCell(m.font)}`.padEnd(30),
    `1word ${m.squeezed}`,
    `over ${m.overlap}`,
    m.scroll ? 'scrolls' : '',
    `green ${m.green ?? '-'}`,
    `yellow ${m.yellow ?? '-'}`,
    `things ${m.things ?? '-'}`,
    `sub ${m.sub ?? '-'}`,
    `spill ${m.spill}`,
    m.kinsoku ? `kinsoku ${m.kinsoku} "${m.kinsokuEx[0]}"` : '',
    `unnamed ${m.unnamed ?? '-'}`,
  ].join('  ');
}

function table(rows) {
  const head =
    '| size | screen | main button | in first screen | out of view | under 44 px | smallest text | one word a line | text under something | scrolls | solid green buttons | yellow buttons | things on the first screen | sub-line lines | words over an edge | buttons with no name |';
  const out = [head, '|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|'];
  for (const r of rows) {
    const p = r.primary;
    out.push(
      `| ${r.tag} | ${r.screen} | ${p ? `${p.x},${p.y} ${p.w}×${p.h}` : '-'} | ${p ? (p.in ? 'yes' : '**no**') : '-'} | ${r.out ? `**${r.out}**` : 0} | ${r.small} | ${cell(fontCell(r.font))} | ${r.squeezed ? `**${r.squeezed}**` : 0} | ${r.overlap} | ${r.scroll ? 'yes' : ''} | ${r.green > 1 ? `**${r.green}**` : (r.green ?? '-')} | ${r.yellow ? `**${r.yellow}**` : (r.yellow ?? '-')} | ${r.things ?? '-'} | ${r.sub > 1 ? `**${r.sub}**` : (r.sub ?? '-')} | ${r.spill ? `**${r.spill}**` : 0} | ${r.unnamed ? `**${r.unnamed}**` : (r.unnamed ?? '-')} |`,
    );
  }
  return `${out.join('\n')}\n`;
}

const { dist, out, langs, sizes } = auditArgs(
  process.argv.slice(2),
  'usage: node scripts/ui_audit/measure.mjs <dist> <outdir> [--lang de,zh] [--view 1280x720,...]',
);
const OUT = resolve(out);
mkdirSync(OUT, { recursive: true });
const sessions = await runAudit(
  resolve(dist),
  langs,
  sizes,
  (b, c, lang, view) => new MeasureSession(b, c, OUT, lang, view),
);
const order = (r) => SCREENS.indexOf(r.screen);
const rows = sessions.flatMap((s) => [...s.rows].sort((a, b) => order(a) - order(b)));
writeFileSync(join(OUT, 'measure.json'), `${JSON.stringify(rows, null, 1)}\n`);
writeFileSync(join(OUT, 'measure.md'), table(rows));
const empty = rows.filter((r) => !r.font).map((r) => `${r.tag} ${r.screen}`);
console.log(
  `\n${rows.length} screens measured, ${empty.length} with nothing to read ${empty.join(', ')}; ${join(OUT, 'measure.md')}`,
);
const heads = rows.filter((r) => r.kinsoku).map((r) => `${r.tag} ${r.screen}`);
if (heads.length) console.log(`${heads.length} with a line that may not begin as it does: ${heads.join(', ')}`);
// the friends' lobby is a first-level screen: the lowest page shows all of it, its buttons whole (§3.3.263)
const low = rows
  .filter((r) => r.screen === 'mp_lobby' && (r.scroll || r.small) && r.tag.endsWith('748x241'))
  .map((r) => r.tag);
if (low.length) console.log(`mp_lobby scrolls, or a button in it is under 44 px: ${low.join(', ')}`);
if (empty.length || heads.length || low.length) process.exitCode = 1;
