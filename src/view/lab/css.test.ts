// A page's stylesheet stays on the page once it has been opened, so two departments that name a thing alike dress each
// other's: the training ground's line of points was squashed to a bar by the trophy room's (R11).
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const DEPTS =
  'archive box bulk crew gear hunt huntbar lab league licence lobby market mods odds power rally research ride sponsor tower train trophy'.split(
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

/** How much a selector weighs: ids, classes, names. `:not()` and `:is()` weigh what the heaviest thing in them does. */
function weight(sel: string): [number, number, number] {
  const sum: [number, number, number] = [0, 0, 0];
  const rest = sel.replace(/:(?:not|is|has)\(([^()]*)\)/g, (_, list: string) => {
    const [most] = list.split(',').map(weight).sort(heavier).reverse();
    most.forEach((n, i) => (sum[i] += n));
    return '';
  });
  sum[0] += rest.match(/#[\w-]+/g)?.length ?? 0;
  sum[1] += rest.match(/\.[a-z][\w-]*|\[[^\]]*\]|(?<!:):(?!:)[a-z-]+/gi)?.length ?? 0;
  sum[2] += rest.match(/(?<![\w.#:[-])[a-z][\w-]*|::[a-z-]+/gi)?.length ?? 0;
  return sum;
}
const heavier = (a: number[], b: number[]): number => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

describe('department stylesheets', () => {
  it('a department’s name on the results card is as tall as a finger wants (X03, 6)', () => {
    const rule = /\.labnew button \{([^}]*)\}/.exec(readFileSync('src/style.lab.css', 'utf8'))?.[1] ?? '';
    expect(Number(/min-height: (\d+)px/.exec(rule)?.[1])).toBeGreaterThanOrEqual(44);
  });

  // X03: the gear store's own look for its buttons outweighed the red, and "Sure?" was asked in white on white
  it('nothing on a page outweighs the red of a button that asks "sure?"', () => {
    const rules = readdirSync('src')
      .filter((f) => /^style\..*css$/.test(f))
      .flatMap((f) => {
        const css = readFileSync(`src/${f}`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
        return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
          .filter(([, , what]) => /(^|[;\s])(background|background-color|color)\s*:/.test(what))
          .flatMap(([, sel]) => sel.split(/,(?![^(]*\))/).map((s) => ({ f, sel: s.trim() })));
      });
    const red = rules.filter((r) => r.f === 'style.labpage.css' && r.sel.endsWith('button.sure'));
    expect(red).toHaveLength(1);
    const w = weight(red[0].sel);
    expect(weight('.gearpage .gebench button:not(.primary)')).toEqual([0, 3, 1]);
    // not on a page: the garage and the race's own screens, which go by an id; not the button: a tag of another name,
    // an icon, a card of the daily page, what is drawn before or after it, and one that is dead
    const over = rules.filter(
      (r) =>
        r !== red[0] &&
        !/#|::|:disabled|\.(ic|dc)\b/.test(r.sel) &&
        /(^|[\s>+~])(button)?([.:[][^\s>+~]*)?$/.test(r.sel) &&
        heavier(weight(r.sel), w) >= 0,
    );
    expect(over).toEqual([]);
  });

  it('no class of a department is dressed by another stylesheet too', () => {
    const files = readdirSync('src').filter((f) => /^style\..*css$|^style\.css$/.test(f));
    const by = new Map<string, string[]>();
    for (const f of files) for (const n of starts(f)) by.set(n, [...(by.get(n) ?? []), f]);
    const twice = [...by].filter(([, fs]) => fs.length > 1 && fs.some((f) => DEPTS.includes(f.split('.')[1])));
    expect(twice).toEqual([]);
  });
});
