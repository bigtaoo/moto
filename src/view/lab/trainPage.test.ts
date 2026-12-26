// G16: what the training ground's page and its line on the results card say. Its numbers are the rules' own: the
// page is read here against src/lab/train/, not against figures written down twice.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadWords } from '../../i18n/lab';
import { loadLate } from '../../i18n/late';
import { totalTo } from '../../lab/archive/road';
import type { Finish, Host, RowCtx } from '../../lab/core/dept';
import { lab } from '../../lab/core/run';
import { give } from '../../lab/core/wallet';
import { free, rules, trained, washCost } from '../../lab/train/rules';
import { GAIN, kindOf, NODES, SIZE, spentIn, treeGain, TREES } from '../../lab/train/tree';
import { parseSave, type Save } from '../../meta';

vi.stubGlobal('document', {
  createElement: (name: string) => ({ name, className: '', innerHTML: '' }),
  addEventListener: () => {},
  removeEventListener: () => {},
});
/** The page as `openPage` lays it: the buttons are read back out of what was drawn. */
const h = vi.hoisted(() => ({ body: null as unknown as Body, none: false }));
/** As much of a class list as src/view/lab/sure.ts asks for. */
class Classes extends Set<string> {
  contains = (c: string) => this.has(c);
  remove = (c: string) => this.delete(c);
}
interface Btn {
  html: string;
  innerHTML: string;
  dataset: Record<string, string>;
  onclick: () => void;
}
interface Body {
  innerHTML: string;
  buttons: Btn[];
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
        h.body.buttons = [...v.matchAll(/<button ([^>]*)>/g)].map((m) => ({
          html: m[1],
          dataset: Object.fromEntries([...m[1].matchAll(/data-(\w+)="(\w+)"/g)].map((d) => [d[1], d[2]])),
          onclick: () => {},
          innerHTML: '',
          classList: new Classes(),
        }));
      },
      buttons: [],
      focused: [],
      querySelectorAll: (sel: string) =>
        h.body.buttons.filter((b) => sel === 'button' || b.html.includes(sel.slice(1))),
      querySelector: (sel: string) => {
        const m = /^\[data-(\w+)(?:="(\w+)")?\]$/.exec(sel);
        const there = h.body.buttons.some((b) =>
          m ? m[1] in b.dataset && (!m[2] || b.dataset[m[1]] === m[2]) : b.html.includes(sel.slice(1)),
        );
        return there ? { focus: () => h.body.focused.push(sel) } : null;
      },
    } as unknown as Body;
    return { el: { classList: { add: () => {} }, querySelector: () => (h.none ? null : h.body) }, close: () => {} };
  },
}));

const { bodyHtml, favourite, open, start } = await import('./trainPage');
const { nodeArt } = await import('./trainArt');
const { row } = await import('./trainRow');

beforeAll(async () => {
  await Promise.all([loadWords('core'), loadWords('lobby'), loadWords('train'), loadLate()]);
});
beforeEach(() => {
  h.none = false;
});
afterEach(() => vi.restoreAllMocks());

const at = (lv: number, record?: unknown): Save => {
  const s = parseSave(null);
  s.races = 40;
  s.lab.archive = { xp: totalTo(lv), got: lv } as Save['lab'][string];
  if (record) s.lab.train = record as Save['lab'][string];
  return s;
};
const FULL = '3'.repeat(SIZE);
const see = (s: Save, tree: (typeof TREES)[number], node: number) => bodyHtml(s, { tree, node });

describe('the page', () => {
  it('shows one tree, its twenty nodes and its three gates', () => {
    const s = at(15, { fight: '33333' });
    s.lab.archive = { xp: totalTo(30), got: 30 } as Save['lab'][string];
    const html = see(s, 'fight', 5);
    expect(html.match(/data-tree=/g)).toHaveLength(3);
    expect(html.match(/data-node=/g)).toHaveLength(20);
    expect(html).toContain('15/60');
    expect(html).toContain('Points: 6');
    // five full, the second stage open, the two behind it shut
    expect(html.match(/class="trnode full"/g)).toHaveLength(5);
    expect(html.match(/class="trnode( big)? can"/g)).toHaveLength(6);
    expect(html.match(/class="trnode( big)? off"/g)).toHaveLength(9);
    expect(html).toContain('aria-label="Chain slapper 0/3"');
  });

  it('writes the numbers the race and the settlement go by, for every node', () => {
    /** The numbers written for the node looked at: now, and with a level more. */
    const read = (s: Save, tree: (typeof TREES)[number], i: number): number[][] =>
      [...see(s, tree, i).matchAll(/<\/span> <b>([^<]+)<\/b>/g)].map((m) =>
        m[1].split(' → ').map((x) => Number(x.replace(/[^\d.]/g, ''))),
      );
    const deeds = { near: 1, bowls: 1, taunts: 0 };
    const finish = { share: 1, w: { kos: 1, flair: deeds }, falls: 1, data: 0, now: 1 } as unknown as Finish;
    for (const tree of TREES)
      for (let i = 0; i < SIZE; i++) {
        const part = { ride: FULL, fight: FULL, stunt: FULL };
        const full = at(189, part);
        const less = at(189, { ...part, [tree]: `${FULL.slice(0, i)}2${FULL.slice(i + 1)}` });
        const keys = Object.keys(GAIN[kindOf(tree, i)]) as (keyof typeof GAIN.top)[];
        const after = read(full, tree, i);
        const before = read(less, tree, i);
        const add = rules.add?.(full, 1) ?? {};
        keys.forEach((k, j) => {
          // what a level more is said to give is what the page says once it is in
          expect(before[j][1], `${tree} ${i} ${k}`).toBe(after[j][0]);
          expect(before[j][0]).toBeLessThan(before[j][1]);
          const inRace = add[k as keyof typeof add];
          if (k === 'top') expect(after[j][0]).toBeCloseTo((Number(inRace) / 1000) * 3.6, 1);
          else if (typeof inRace === 'number') expect(after[j][0] * 10).toBeCloseTo(inRace);
        });
      }
    // one near miss, one knockdown, one fall, one stunt: the money on the page, added up
    const s = at(189, { ride: FULL, fight: FULL, stunt: FULL });
    const said = [read(s, 'ride', 1), read(s, 'fight', 2), read(s, 'stunt', 0), read(s, 'stunt', 3)];
    expect(rules.settle?.(s, finish)).toMatchObject({ cash: said.reduce((n, [[x]]) => n + x, 0) });
  });

  it('says what stands in the way: the gate, no points, no more points, or nothing', () => {
    expect(see(at(12), 'ride', 5)).toContain('12 more points in this tree first');
    expect(see(at(20, { ride: '3311' }), 'ride', 5)).toContain('4 more points in this tree first');
    const spent = at(12, { ride: '3' });
    expect(see(spent, 'ride', 1)).toContain('Next point at level 13');
    expect(see(spent, 'ride', 0)).toContain('Full');
    expect(see(spent, 'ride', 0)).not.toContain(' → ');
    const over = at(189, { ride: FULL, fight: FULL, stunt: FULL });
    expect(free(over)).toBe(0);
    expect(see(over, 'ride', 0)).toContain('Full');
    vi.spyOn(lab, 'sum').mockReturnValue({ top: 1000 } as ReturnType<typeof lab.sum>);
    expect(see(at(20), 'ride', 2)).toContain('at the limit of your class');
    expect(see(at(20), 'ride', 0)).not.toContain('at the limit of your class');
  });

  it('has a picture for every node and a sentence for every big one', () => {
    const s = at(189);
    const kinds = new Set(TREES.flatMap((id) => NODES[id].flat()));
    for (const k of kinds) expect(nodeArt(k)).toMatch(/d="M[^"]{20,}"/);
    for (const id of TREES) for (const i of [5, 11, 17]) expect(see(s, id, i)).toMatch(/class="tris">[^<]{10,}</);
    expect(see(s, 'stunt', 6)).toContain('Back up to speed sooner after a fall');
    expect(see(s, 'stunt', 0)).not.toContain('class="tris"');
  });

  it('opens on the tree with the most points, at a node that takes one', () => {
    const s = at(40, { fight: '33', stunt: '3' });
    expect(favourite(trained(s))).toBe('fight');
    expect(start(trained(s), 'fight')).toBe(2);
    expect(start(trained(at(189, { ride: FULL })), 'ride')).toBe(0);
  });
});

describe('a visit', () => {
  const visit = (s: Save) => {
    const seen = { stored: 0 };
    open({ app: {} as HTMLElement, save: s, changed: () => seen.stored++, go: () => {} } as Host);
    return seen;
  };
  const press = (what: (b: Btn) => boolean) => {
    const b = h.body.buttons.find(what);
    expect(b).toBeTruthy();
    b?.onclick();
  };

  it('trains on a tap, stays on the node, and keeps the keyboard where it was', () => {
    const s = at(15);
    const seen = visit(s);
    press((b) => b.dataset.learn === '1');
    expect(s.lab.train).toEqual({ ride: '1', fight: '', stunt: '' });
    expect(h.body.focused).toEqual(['[data-learn="1"]']);
    press((b) => b.dataset.learn === 'all');
    expect(spentIn(trained(s).ride)).toBe(3);
    expect(seen.stored).toBe(2);
    // full: no button is left, the node itself takes the focus
    expect(h.body.focused[h.body.focused.length - 1]).toBe('[data-node="0"]');
    press((b) => b.dataset.tree === 'stunt');
    expect(h.body.innerHTML).toContain('Cash per fall');
    press((b) => b.dataset.node === '1');
    expect(h.body.innerHTML).toContain('Bowling reach');
    press((b) => b.dataset.learn === '1');
    expect(trained(s).stunt).toEqual([0, 1]);
    expect(treeGain('stunt', trained(s).stunt)).toEqual({ bowl: GAIN.bowl.bowl });
  });

  it('takes every point back on the second tap, and the first is forgotten by any other', () => {
    const s = at(15, { ride: '33' });
    give(s, { cash: 1e5 }, 'core.bonus');
    const seen = visit(s);
    const back = (b: Btn) => b.html.includes('trback');
    const says = () => h.body.buttons.find(back)?.innerHTML;
    const clock = vi.spyOn(performance, 'now').mockReturnValue(1000);
    const cost = washCost(s, Date.now());
    press(back);
    expect(says()).toMatch(/Sure\? Tap again.*\$/);
    press((b) => b.dataset.node === '1');
    expect(says()).not.toContain('Sure? Tap again');
    press(back);
    press(back); // in the same moment: one that slipped (X03)
    expect(seen.stored).toBe(0);
    clock.mockReturnValue(2000);
    const had = s.cash;
    press(back);
    expect(had - s.cash).toBe(cost);
    expect([seen.stored, free(s)]).toEqual([1, 6]);
    expect(h.body.innerHTML).not.toContain('trback');
  });

  it('cannot take them back without the money', () => {
    const s = at(15, { ride: '33' });
    s.cash = 0;
    visit(s);
    expect(h.body.innerHTML).toMatch(/class="trback" disabled/);
    h.none = true;
    expect(() => visit(s)).not.toThrow();
  });
});

describe('the line on the results card', () => {
  const ctx = (note: unknown): RowCtx => ({ note, finish: {} as Finish }) as RowCtx;

  it('says how much, and only what it was for', () => {
    const el = row(ctx({ cash: 1240, data: 6, for: { fall: 3, stunt: 1, ko: 4, near: 2 } }));
    expect(el?.className).toBe('labtrain');
    for (const s of ['+$1,240', '+6 Crash data', 'Falls × 3', '1 stunt<', 'Knockouts × 4', 'Near misses × 2'])
      expect(el?.innerHTML).toContain(s);
    const less = row(ctx({ cash: 0, data: 6, for: { fall: 3 } }));
    for (const s of ['$', 'stunt', 'Knockouts']) expect(less?.innerHTML).not.toContain(s);
  });

  it('is not there when the race paid none', () => {
    expect(row(ctx(undefined))).toBeNull();
    expect(row(ctx({ cash: 0, data: 0, for: {} }))).toBeNull();
  });
});
