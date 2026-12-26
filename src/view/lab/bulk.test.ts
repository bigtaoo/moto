// P12: the buttons for several levels at once: when there are any, what they say and ask, and that on every page that
// has them two taps buy what stands on the button and leave the keyboard off the price of one more.
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadWords } from '../../i18n/lab';
import { loadLate } from '../../i18n/late';
import { ahead, type Bulk } from '../../lab/core/bulk';
import type { Host } from '../../lab/core/dept';
import { pack } from '../../lab/gear/piece';
import { levelsFor } from '../../lab/gear/rules';
import { parseSave, type Save } from '../../meta';

type On = Record<string, (b: unknown) => void>;
const h = vi.hoisted(() => ({ on: {} as On, html: '', focus: [] as string[] }));
vi.stubGlobal('document', { addEventListener: () => {}, removeEventListener: () => {} });
vi.mock('../patch', () => ({
  patch: (_: unknown, html: string) => (h.html += html),
  taps: (_: unknown, on: On) => (h.on = on),
  focusOn: (_: unknown, ...sels: string[]) => (h.focus = sels),
  keepFocus: (_: unknown, ...sels: string[]) => (h.focus = sels),
}));
const el: object = {
  classList: { add: () => {} },
  querySelector: () => el,
  querySelectorAll: () => [],
  scrollIntoView: () => {},
  isConnected: false,
  get children() {
    return [el, el, el, el];
  },
};
vi.mock('../subpage', () => ({ openPage: () => ({ el, close: () => {} }) }));
// a part at a time, and in turns, all at once (X06)
vi.mock('../patchParts', async () => {
  const { done } = await import('../patch.fake');
  return {
    patchParts: (_: unknown, html: string) => {
      h.html += html;
      return done;
    },
  };
});
vi.mock('../inTurn', () => import('../patch.fake'));
vi.mock('../thumbs', () => ({ rideThumb: () => '', weaponThumb: () => '' }));
vi.mock('../thumbsLater', async (real) => ({ ...(await real<object>()), fill: () => {} }));
vi.mock('../../cues', () => ({ cue: () => {} }));
vi.mock('../../funnel', () => ({ event: () => {} }));

const { bulkHtml, bulkOf } = await import('./bulk');
const { SLIP_MS } = await import('./sure');

/** A button as it was drawn: found in the html by its count, the last that was put on the screen. */
function drawn(html: string, n: number, data: Record<string, string> = {}) {
  const all = [
    ...html.matchAll(new RegExp(`<button class="(?:x2|geup[^"]*)" data-n="${n}"[^>]*>(.*?)</button>`, 'gs')),
  ];
  const cls = new Set<string>();
  const b = {
    innerHTML: all[all.length - 1]?.[1] ?? '',
    dataset: { n: String(n) },
    classList: {
      add: (c: string) => cls.add(c),
      remove: (c: string) => cls.delete(c),
      contains: (c: string) => cls.has(c),
    },
    querySelector: () => {
      const small = /<small>.*<\/small>/s.exec(b.innerHTML)?.[0];
      return small ? { outerHTML: small } : null;
    },
    closest: () => ({ dataset: data }),
    contains: (x: unknown) => x === b,
  };
  expect(b.innerHTML, `a button for ${n}`).not.toBe('');
  return b;
}

let now = 0;
beforeAll(async () => {
  await Promise.all([
    ...(['core', 'lobby', 'mods', 'research', 'gear', 'crew'] as const).map((d) => loadWords(d)),
    loadLate(),
  ]);
  vi.spyOn(performance, 'now').mockImplementation(() => now);
});
beforeEach(() => {
  now += 60_000;
  Object.assign(h, { html: '', focus: [] });
});

const LOTS = { r0: 9999, w0: 9999, m0: 9999 };
const make = (lab: object, cash = 1e9, cards: object = LOTS): Save =>
  parseSave(
    JSON.stringify({ v: 7, races: 200, cash, reborn: 6, lab: { core: { played: 1, data: 1e6, cards }, ...lab } }),
  );

describe('the buttons', () => {
  const of = (cash: number): string => bulkHtml((most = 9) => ahead(make({}, cash), most, (k) => ({ cash: 10 * k })));

  it('are there from two levels on, five and all that can be had from six', () => {
    expect([of(0), of(29)]).toEqual(['', '']);
    expect(of(30).match(/data-n="\d+"/g)).toEqual(['data-n="2"']);
    expect(of(150).match(/data-n="\d+"/g)).toEqual(['data-n="5"']);
    expect(of(1e6).match(/data-n="\d+"/g)).toEqual(['data-n="5"', 'data-n="9"']);
    expect(of(1e6)).toMatch(/\+5<.*\$150<.*Max \+9<.*\$450</);
  });

  it('say all that they take', () => {
    const b: Bulk = { n: 3, cost: { cash: 1200, data: 30, cards: { r0: 40 } } };
    const html = bulkHtml(() => b);
    for (const bit of ['$1,200', ' 30<', '40']) expect(html).toContain(bit);
  });

  it('ask with the count and the price, and buy at the second tap', () => {
    const b = drawn(of(1e6), 5);
    expect(bulkOf(b as unknown as HTMLElement)).toBe(0);
    expect(b.innerHTML).toMatch(/Buy 5 at once\?.*\$150/s);
    now += SLIP_MS;
    expect(bulkOf(b as unknown as HTMLElement)).toBe(5);
  });
});

const starsOf = (s: Save, id: string): number =>
  (s.lab.mods as { stars?: Record<string, number> } | undefined)?.stars?.[id] ?? 1;
interface Page {
  open: () => Promise<{ open(host: Host): void }>;
  save: () => Save;
  sel?: string;
  row?: Record<string, string>;
  /** How far it is. */
  level: (s: Save) => number;
  from: number;
  /** What one press buys one more with. */
  one: RegExp;
}
const MAX = Array(15).fill(5);
const PAGES: Record<string, Page> = {
  'the mod bay, stars': {
    open: () => import('./modsPage'),
    save: () => make({}, 1e9, { r0: 9999 }),
    level: (s) => starsOf(s, 'r0'),
    from: 1,
    one: /\.mdgo/,
  },
  'the mod bay, plates': {
    open: () => import('./modsPage'),
    save: () => make({ mods: { stars: { r0: 6 } } }, 1e9, { r0: 9999 }),
    level: (s) => (s.lab.mods as { plates?: Record<string, number> }).plates?.r0 ?? 0,
    from: 0,
    one: /\.mdgo/,
  },
  'the crew': {
    open: () => import('./crewPage'),
    save: () => make({}, 1e9, { m0: 9999 }),
    level: (s) => starsOf(s, 'm0'),
    from: 1,
    one: /\.crgo/,
  },
  'research, a layer': {
    open: () => import('./researchPage'),
    save: () => make({}),
    row: { line: 'strike', layer: '1' },
    level: (s) => (s.lab.research as { strike?: number[] } | undefined)?.strike?.[0] ?? 0,
    from: 0,
    one: /\.rsbuy/,
  },
  'research, basic': {
    open: () => import('./researchPage'),
    save: () => make({ research: { strike: MAX } }),
    row: { line: 'strike', layer: '16' },
    level: (s) => (s.lab.research as { basic?: { strike?: number } }).basic?.strike ?? 0,
    from: 0,
    one: /\.rsbuy/,
  },
  'the gear store': {
    open: () => import('./gearPage'),
    save: () => make({ gear: { worn: [pack({ slot: 0, q: 2, set: 0, lines: [], washes: 0 })] } }),
    sel: '.geup',
    level: (s) => (s.lab.gear as { lv?: number[] }).lv?.[0] ?? 0,
    from: 0,
    one: /\.geup$/,
  },
};

describe.each(Object.entries(PAGES))('%s', (name, page) => {
  it('buys what is on the button at the second tap, stores it once, and the keyboard is on no single price', async () => {
    const s = page.save();
    let stored = 0;
    (await page.open()).open({ app: {}, save: s, changed: () => stored++, go: () => {} } as unknown as Host);
    const sel = page.sel ?? '.labbulk button';
    stored = 0;
    expect(page.level(s)).toBe(page.from);
    const [count] = [...h.html.matchAll(/data-n="(\d+)"/g)].map((m) => Number(m[1])).filter((n) => n > 1);
    const b = drawn(
      page.row
        ? h.html.slice(
            h.html.indexOf(`<div class="rsrow can" data-line="${page.row.line}" data-layer="${page.row.layer}"`),
          )
        : h.html,
      count,
      page.row,
    );
    const cash = s.cash;
    h.on[sel](b);
    expect([page.level(s), s.cash, stored]).toEqual([page.from, cash, 0]);
    now += SLIP_MS;
    h.on[sel](b);
    expect([page.level(s), stored], name).toEqual([page.from + count, 1]);
    expect(s.cash).toBeLessThan(cash);
    expect(h.focus.length).toBeGreaterThan(1);
    for (const f of h.focus) expect(f).not.toMatch(page.one);
    expect(h.focus.join()).not.toMatch(/\.back/);
  });
});

describe('the gear store', () => {
  it('has a button for all there is cash for, to the dollar', async () => {
    const s = PAGES['the gear store'].save();
    s.cash = 20_000;
    (await import('./gearPage')).open({ app: {}, save: s, changed: () => {}, go: () => {} } as unknown as Host);
    const { n, cost } = levelsFor(s, 0);
    const b = drawn(h.html, n);
    expect(b.innerHTML).toContain((cost.cash as number).toLocaleString('en'));
    h.on['.geup'](b);
    now += SLIP_MS;
    h.on['.geup'](b);
    expect(s.cash).toBe(20_000 - (cost.cash as number));
    expect(levelsFor(s, 0).n).toBe(0);
  });
});
