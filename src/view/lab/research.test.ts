// G07: what the research page and its line on the results card say.
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { loadWords } from '../../i18n/lab';
import { loadLate } from '../../i18n/late';
import type { Finish, Host, RowCtx, Shell } from '../../lab/core/dept';
import { lab } from '../../lab/core/run';
import { MOST_BASIC } from '../../lab/research/tree';
import { give } from '../../lab/core/wallet';
import { parseSave, type Save } from '../../meta';

vi.stubGlobal('document', { createElement: (name: string) => ({ name, className: '', innerHTML: '' }) });
/** The page as `openPage` lays it: the buttons are read back out of what was drawn. */
const h = vi.hoisted(() => ({ body: null as unknown as Body }));
interface Btn {
  dataset: { line: string; layer: string };
  onclick: () => void;
}
interface Body {
  innerHTML: string;
  buttons: Btn[];
  querySelector(sel: string): unknown;
  focused: string[];
}
vi.mock('../patch', () => import('../patch.fake'));
vi.mock('../patchParts', () => import('../patch.fake'));
vi.mock('../subpage', () => ({
  openPage: () => {
    let html = '';
    h.body = {
      get innerHTML() {
        return html;
      },
      set innerHTML(v) {
        html = v;
        h.body.buttons = [...v.matchAll(/rsbuy" data-line="(\w+)" data-layer="(\d+)"/g)].map((m) => ({
          dataset: { line: m[1], layer: m[2] },
          onclick: () => {},
        }));
      },
      buttons: [],
      focused: [],
      querySelectorAll: (sel: string) => (sel === '.rsbuy' ? h.body.buttons : []),
      querySelector: (sel: string) => ({ focus: () => h.body.focused.push(sel) }),
    } as unknown as Body;
    return {
      el: {
        classList: { add: () => {} },
        querySelector: (s: string) => (s === '.pbody' ? h.body : h.body.querySelector(s)),
      },
      close: () => {},
    };
  },
}));

const { bodyHtml, open } = await import('./researchPage');
const { row } = await import('./researchRow');

beforeAll(async () => {
  await Promise.all([loadWords('core'), loadWords('lobby'), loadWords('research'), loadLate()]);
});
afterEach(() => vi.restoreAllMocks());

const fresh = (research?: unknown, purse = {}): Save => {
  const s = parseSave(null);
  s.races = 10;
  if (research) s.lab.research = research as Save['lab'][string];
  give(s, purse, 'core.bonus');
  return s;
};

describe('the page', () => {
  it('says now and after, the price, and what is missing', () => {
    const s = fresh({ structure: [1] }, { data: 10 });
    s.cash = 100;
    const html = bodyHtml(s);
    expect(html).toContain('Defence <b>+0.5% → +1%</b>');
    expect(html).toContain('Top speed <b>+0 → +0.1</b> km/h');
    expect(html).toContain('$360');
    expect(html).toContain('Crash data: 20 short');
    expect(html).toContain('$260 short');
    expect(html).toContain('Layer 2: 2 more levels in layer 1 first');
    expect(html).not.toContain('rsrow can');
  });

  it('says why a layer is locked: a class, or nothing left', () => {
    const done = { structure: [5, 5, 5] };
    expect(bodyHtml(fresh(done))).toContain('Layer 4 opens at: Class C');
    const s = fresh({ structure: Array(15).fill(5) });
    s.reborn = 6;
    expect(bodyHtml(s)).toContain('Fully upgraded');
  });

  it('sells basic research beside the last two layers, once thirteen are full (§3.3.259)', () => {
    const s = fresh({ strike: Array(13).fill(5), drive: [...Array(12).fill(5), 4] }, { cash: 1e9, data: 1e5 });
    s.reborn = 6;
    const html = bodyHtml(s);
    expect(html.match(/Basic research/g)).toHaveLength(1);
    expect(html).toContain('data-line="strike" data-layer="14"');
    expect(html).toContain('data-line="strike" data-layer="16"');
    // in the class before, the layer that is shut still says why
    s.reborn = 5;
    expect(bodyHtml(s)).toContain('Layer 14 opens at: Legend');
  });

  it('sells basic research under a finished line, and never stops (G22)', () => {
    vi.spyOn(lab, 'shell').mockReturnValue({ id: 'licence' } as Shell);
    const s = fresh({ strike: Array(15).fill(5), basic: { strike: 5 } }, { cash: 1e9, data: 1e5 });
    s.reborn = 6;
    open({ app: {} as HTMLElement, save: s, changed: () => {}, go: () => {} } as Host);
    expect(h.body.innerHTML.match(/Basic research/g)).toHaveLength(1);
    expect(h.body.innerHTML).toContain('Basic research <small>level 5</small>');
    expect(h.body.innerHTML).toContain('Attack <b>+340% → +348.5%</b>');
    const buttons = () => h.body.buttons.filter((b) => b.dataset.layer === '16');
    expect(buttons()).toHaveLength(1);
    buttons()[0].onclick();
    expect(s.lab.research).toMatchObject({ basic: { strike: 6 } });
    expect(h.body.innerHTML).toContain('level 6');
    s.lab.research = { strike: Array(15).fill(5), basic: { strike: MOST_BASIC } };
    expect(bodyHtml(s)).toContain('Basic research: level 1,000');
    expect(bodyHtml(s)).not.toContain('data-layer="16"');
  });

  it('drops top speed from a level that cannot add any, and says so', () => {
    vi.spyOn(lab, 'sum').mockReturnValue({ top: 1000 } as ReturnType<typeof lab.sum>);
    const html = bodyHtml(fresh());
    expect(html).toContain('at the limit of your class');
    expect(html).not.toContain('Top speed <b>');
    expect(html).toContain('Handling <b>');
  });

  it('buys on a tap, stores it and draws itself again', () => {
    const s = fresh(undefined, { cash: 1000, data: 100 });
    let stored = 0;
    open({ app: {} as HTMLElement, save: s, changed: () => stored++, go: () => {} } as Host);
    expect(h.body.buttons).toHaveLength(4);
    h.body.buttons[2].onclick();
    expect(s.lab.research).toEqual({ strike: [1] });
    expect(stored).toBe(1);
    expect(h.body.innerHTML).toContain('Attack <b>+0.5% → +1%</b>');
    expect(h.body.focused[0]).toContain('data-line="strike"');
    s.cash = 0;
    h.body.buttons[2].onclick();
    expect(stored).toBe(1);
  });
});

describe('the line on the results card', () => {
  const ctx = (note: unknown): RowCtx => ({ note, finish: {} as Finish }) as RowCtx;
  const none = { falls: 0, kos: 0, shoves: 0, near: 0 };

  it('says how much, and only what there was', () => {
    const el = row(ctx({ data: 47, deeds: { ...none, falls: 3, kos: 7 } }));
    expect(el?.className).toBe('labdata');
    for (const s of ['+47 Crash data', 'Falls × 3', 'Knockouts × 7']) expect(el?.innerHTML).toContain(s);
    expect(el?.innerHTML).not.toContain('Near misses');
    const all = row(ctx({ data: 60, deeds: { falls: 1, kos: 1, shoves: 2, near: 5 } }));
    for (const s of ['Into traffic or the wall × 2', 'Near misses × 5']) expect(all?.innerHTML).toContain(s);
  });

  it('is not there when the race paid none', () => {
    expect(row(ctx(undefined))).toBeNull();
    expect(row(ctx({ data: 0, deeds: none }))).toBeNull();
  });
});
