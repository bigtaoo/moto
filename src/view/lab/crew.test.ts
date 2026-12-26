// G13: what the crew's page, its contract and its line on the results card say, and what a tap on them does.
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadWords } from '../../i18n/lab';
import { loadLate } from '../../i18n/late';
import type { Finish, Host, RowCtx } from '../../lab/core/dept';
import { crewOf } from '../../lab/crew/record';
import type { Note } from '../../lab/crew/rules';
import { SIGN_CASH } from '../../lab/crew/table';
import { parseSave, type Save } from '../../meta';

vi.stubGlobal('document', { createElement: (name: string) => ({ name, className: '', innerHTML: '' }) });

/** An element that is only its html: a button is found again by its class and its data. */
interface El {
  innerHTML: string;
  children: El[];
  dataset: Record<string, string>;
  onclick?: () => void;
  html(): string;
  all(sel: string): El[];
}
const h = vi.hoisted(() => ({
  pages: [] as { title: string; body: El; closed: boolean }[],
  sounds: [] as string[],
  said: [] as unknown[],
}));
function make(html: string): El {
  let own = html;
  let made = new Map<string, El>();
  const el = {
    dataset: {},
    children: [] as El[],
    get innerHTML() {
      return own;
    },
    set innerHTML(v: string) {
      own = v;
      made = new Map();
    },
    html: () => own + el.children.map((c) => c.html()).join(''),
    all: (sel: string): El[] => {
      const mine: El[] = [];
      for (const m of own.matchAll(/<button class="([^"]*)"([^>]*)>/g)) {
        const data = Object.fromEntries([...m[2].matchAll(/data-(\w+)="([^"]*)"/g)].map((d) => [d[1], d[2]]));
        const hit = sel.split(',').some((one) => {
          const want = one.trim();
          const cls = /^\.(\w+)/.exec(want)?.[1];
          const at = /\[data-(\w+)(?:="([^"]*)")?\]/.exec(want);
          return (
            (!cls || m[1].split(' ').includes(cls)) &&
            (!at || (at[1] in data && (at[2] === undefined || data[at[1]] === at[2])))
          );
        });
        if (!hit) continue;
        const key = `${m.index}`;
        if (!made.has(key)) made.set(key, Object.assign(make(''), { dataset: data }));
        mine.push(made.get(key) as El);
      }
      return [...mine, ...el.children.flatMap((c) => c.all(sel))];
    },
    querySelectorAll: (sel: string) => el.all(sel),
    querySelector: (sel: string) => (sel === '.pbody' ? el : (el.all(sel)[0] ?? null)),
    classList: { add: () => {}, contains: () => false, toggle: () => {} },
    hasAttribute: () => false,
    scrollIntoView: () => {},
    focus: () => {},
  } as unknown as El;
  return el;
}
vi.mock('../patch', () => import('../patch.fake'));
vi.mock('../inTurn', () => import('../patch.fake'));
vi.mock('../patchParts', () => import('../patch.fake'));
vi.mock('../subpage', () => ({
  openPage: (_: unknown, title: string, html: string) => {
    const body = make(html);
    if (html.startsWith('<div class="crtop">')) body.children = [make(''), make(''), make('')];
    const page = { title, body, closed: false };
    h.pages.push(page);
    return { el: body, close: () => (page.closed = true) };
  },
}));
vi.stubGlobal('requestAnimationFrame', () => 0);
vi.mock('../../cues', () => ({ cue: (n: string) => h.sounds.push(n) }));
vi.mock('../../funnel', () => ({ event: (...a: unknown[]) => h.said.push(a) }));

const { benchHtml, firstOf, lacking, open, postsHtml, tilesHtml } = await import('./crewPage');
const { loadLines, sheetHtml } = await import('./crewSign');
const { row } = await import('./crewRow');

beforeAll(async () => {
  await Promise.all([loadWords('core'), loadWords('lobby'), loadWords('crew'), loadLate()]);
});
beforeEach(() => {
  h.pages.length = 0;
  h.sounds.length = 0;
});

const full = (id: number) => Object.assign([0, 0, 0, 0, 0, 0, 0, 0], { [id]: 3 });
const career = (crew: object, { cash = 1e6, cards = {}, stars = {} } = {}): Save =>
  parseSave(JSON.stringify({ v: 7, races: 30, cash, lab: { core: { played: 0, cards }, mods: { stars }, crew } }));
const enter = (s: Save) => {
  let stored = 0;
  open({ app: {}, save: s, changed: () => stored++, go: () => {} } as unknown as Host);
  const body = h.pages[0].body;
  return {
    body,
    stored: () => stored,
    tap: (sel: string) => {
      const b = body.all(sel)[0];
      expect(b, sel).toBeDefined();
      b.onclick?.();
    },
  };
};

describe('the page', () => {
  it('opens on what there is to do: a contract, a star, or whoever rides', () => {
    expect(firstOf(career({ feuds: full(5), signed: [1] }, { cards: { m1: 9 } }))).toBe(5);
    expect(firstOf(career({ feuds: full(5) }, { cash: 0 }))).toBe(5);
    expect(firstOf(career({ signed: [1] }, { cards: { m1: 9 } }))).toBe(1);
    expect(firstOf(career({ signed: [3], wing: 3 }))).toBe(3);
  });

  it('says how far a stranger is, and what he would bring', () => {
    const html = benchHtml(career({ feuds: [0, 2, 0, 0, 0, 0, 0, 0] }), 1);
    expect(html).toMatch(/2 ?\/ ?3|2 of 3/);
    expect(html).not.toContain('crgo');
    expect(html).toContain('crjob');
  });

  it('has one green button, and says what is missing on it', () => {
    const s = career({ signed: [1], sup: [1, 0] }, { cash: 0 });
    expect(benchHtml(s, 1).match(/class="primary/g)).toHaveLength(1);
    expect(benchHtml(s, 1)).toContain('disabled');
    expect(lacking(s, 1)).toContain('4');
    expect(lacking(career({ signed: [1] }, { cards: { m1: 4 }, cash: 0 }), 1)).not.toBeNull();
    expect(lacking(career({ signed: [1] }, { cards: { m1: 4 } }), 1)).toBeNull();
    const top = career({ signed: [1] }, { stars: { m1: 6 } });
    expect(benchHtml(top, 1)).toContain('disabled');
    expect(benchHtml(top, 1)).not.toContain('crcards');
  });

  it('shows a free post, the hire and its price, and all eight', () => {
    const s = career({ signed: [1], sup: [1, 0], mate: true });
    expect(postsHtml(s, 1)).toContain('crpost none');
    expect(postsHtml(s, 1)).toContain('crhire');
    expect(postsHtml(career({ mate: true }, { cash: 0 }), 0)).toContain('disabled');
    expect(tilesHtml(s, 1).match(/<button class="crtile/g)).toHaveLength(8);
  });

  it('posts, benches and hires on a tap, and stores each', () => {
    const s = career({ signed: [1, 2, 3], sup: [1, 2], mate: true, wing: 0 });
    const p = enter(s);
    p.tap('.crtile[data-id="3"]');
    expect(p.stored()).toBe(0);
    p.tap('[data-post="sup"]');
    expect(crewOf(s).sup).toEqual([3, 2]);
    p.tap('[data-post="off"]');
    expect(crewOf(s).sup).toEqual([0, 2]);
    p.tap('[data-post="wing"]');
    expect(crewOf(s).wing).toBe(3);
    const had = s.cash;
    p.tap('.crhire');
    expect(had - s.cash).toBeGreaterThan(0);
    expect(h.said).toContainEqual(['pit_bought', { kind: 'mate', price: had - s.cash, cash: s.cash, show: s.show }]);
    expect(s.pit.mate).toBe(true);
    expect(p.stored()).toBe(4);
    expect(h.sounds).toEqual(['coin']);
    expect(p.body.html()).toContain('crhired');
    // the second place is filled before anyone is sent home
    const half = career({ signed: [1, 2], sup: [1, 0] });
    const q = (h.pages.length = 0) || enter(half);
    q.tap('.crtile[data-id="2"]');
    q.tap('[data-post="sup"]');
    expect(crewOf(half).sup).toEqual([1, 2]);
  });

  it('raises a star on a tap, once', () => {
    const s = career({ signed: [1], sup: [1, 0] }, { cards: { m1: 4 } });
    const p = enter(s);
    p.tap('.crgo');
    expect(s.lab.mods).toMatchObject({ stars: { m1: 2 } });
    p.tap('.crgo');
    expect(p.stored()).toBe(1);
  });
});

describe('the contract', () => {
  it('is signed on a sheet of its own: paid, stamped, in the crew', async () => {
    await loadLines();
    const s = career({ feuds: full(4) }, { cash: 10_000 });
    const p = enter(s);
    p.tap('.crread');
    const sheet = h.pages[1];
    expect(sheet.body.html()).not.toContain('crsheet signed');
    expect(sheet.body.html()).toContain('class="was"');
    sheet.body.all('.crsign')[0].onclick?.();
    expect(s.cash).toBe(10_000 - SIGN_CASH[0]);
    expect(p.stored()).toBe(1);
    const done = sheet.body.html();
    expect(done).toContain('crsheet signed');
    expect(done).toContain('<strong>');
    expect(done).toContain('<em>');
    sheet.body.all('.crwork')[0].onclick?.();
    expect(sheet.closed).toBe(true);
    // and he is at work on the page under it
    expect(crewOf(s).sup).toEqual([4, 0]);
    expect(p.body.html()).toContain('data-post="off"');
  });

  it('says the price when it cannot be paid', () => {
    expect(sheetHtml(career({ feuds: full(4) }, { cash: 5 }), 4, false)).toMatch(/disabled>.*\$2,700/);
  });
});

describe('the line on the results card', () => {
  const none: Note = { settled: null, joined: false, cards: [] };
  const ctx = (note: Partial<Note> | undefined, save = career({ feuds: full(4) })): RowCtx =>
    ({ note: note && { ...none, ...note }, finish: {} as Finish, save }) as unknown as RowCtx;

  it('is there only when there is news', () => {
    expect(row(ctx(undefined))).toBeNull();
    expect(row(ctx({}))).toBeNull();
    // a fourth score with one whose contract is on the table already is no news
    expect(row(ctx({ settled: { id: 4, n: 4 } }))).toBeNull();
  });

  it('tells a score settled from a contract, and drops in once', () => {
    const c = ctx({ settled: { id: 4, n: 3 } });
    expect(row(c)?.className).toBe('crrow big go');
    expect(row(c)?.className).toBe('crrow big');
    const small = row(ctx({ settled: { id: 2, n: 1 } }));
    expect(small?.className).toBe('crrow go');
    expect(small?.innerHTML).toContain('Wobbles');
  });

  it('names Mate, and the cards of the cup', () => {
    const el = row(
      ctx({
        joined: true,
        cards: [
          [0, 1],
          [4, 2],
        ],
      }),
    );
    for (const s of ['Mate', 'Sticker +2']) expect(el?.innerHTML).toContain(s);
  });
});
