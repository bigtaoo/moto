// §3.3.265: the page reaches under a phone's notch and home bar (`viewport-fit=cover`, index.html), so whatever holds a
// board keeps it clear of them. `.overlay` had a flat 16 px: with an iPhone on its side the notch is 47 px wide, and the
// results' garage button, the title's Race and the garage's prices ran in under it.
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const SIDES = ['top', 'right', 'bottom', 'left'];
/** The box round a board: `.overlay` itself, or one of them by its name. */
const HOLDER = /^(\.overlay|#(title|results|garage|paused))((\.[\w-]+)|(:not\([^)]*\)))*$/;

/** What a declaration block says of the padding, side by side; a side it says nothing of is left out. */
function paddings(block: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [, prop, value] of block.matchAll(/(?:^|[;\s])padding(-[a-z]+)?\s*:\s*([^;]+)/g)) {
    const v: string[] = value.trim().match(/(?:[^\s()]+(?:\((?:[^()]|\([^()]*\))*\))?)+/g) ?? [];
    const pair = (a: string, b: string): void => {
      out[a] = v[0];
      out[b] = v[1] ?? v[0];
    };
    if (!prop) SIDES.forEach((s, i) => (out[s] = v[i] ?? v[i - 2] ?? v[0]));
    else if (prop === '-block') pair('top', 'bottom');
    else if (prop === '-inline') pair('left', 'right');
    else out[prop.slice(1)] = v[0];
  }
  return out;
}

const rules = readdirSync('src')
  .filter((f) => /^style\..*css$/.test(f))
  .flatMap((f) => {
    const css = readFileSync(`src/${f}`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].flatMap(([, sel, block]) =>
      sel
        .split(/,(?![^(]*\))/)
        .map((s) => s.trim())
        .filter((s) => HOLDER.test(s))
        .map((s) => ({ name: `${f} ${s}`, pad: paddings(block) })),
    );
  });

describe('a phone with a notch and a home bar', () => {
  it('the boards’ own box starts clear of all four edges', () => {
    const own = rules.filter((r) => r.name === 'style.signs.css .overlay' && r.pad.top);
    expect(own).toHaveLength(1);
    for (const s of SIDES) expect(own[0].pad[s]).toContain(`env(safe-area-inset-${s})`);
  });

  // no top: on its side a phone has nothing there, and upright only the title sets one. Nothing at all is a choice.
  it('and no board of its own sets a flat edge again', () => {
    const flat = rules.flatMap(({ name, pad }) =>
      ['right', 'bottom', 'left']
        .filter((s) => pad[s] && pad[s] !== '0' && !pad[s].includes(`env(safe-area-inset-${s})`))
        .map((s) => `${name}: ${s} ${pad[s]}`),
    );
    expect(flat).toEqual([]);
  });
});
