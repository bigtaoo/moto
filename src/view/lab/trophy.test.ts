// G14: the trophy room's page for a new career, an old one and a bad save; the one tap that takes the back pay; the
// row on the results card, which is there only when there is something to say; the strip in the hall.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Finish, Host, RowCtx } from '../../lab/core/dept';
import { parseSave, type Save } from '../../meta';

const h = vi.hoisted(() => ({ body: null as unknown, cls: '' }));
vi.mock('../patch', () => import('../patch.fake'));
vi.mock('../../funnel', () => ({ event: () => {} }));
vi.mock('../thumbs', () => ({ rideThumb: () => '', weaponThumb: () => '' }));
vi.mock('../talk', () => ({ gearText: () => null, gearLoad: () => Promise.resolve() }));
vi.mock('../rivalsLoad', () => ({ rivals: () => null, loadRivals: () => Promise.resolve() }));
vi.mock('../patchParts', () => import('../patch.fake'));
vi.mock('../subpage', () => ({
  openPage: () => ({
    el: { classList: { add: (c: string) => (h.cls = c) }, querySelector: () => h.body, isConnected: true },
    close: () => {},
  }),
}));

/** As much of an element as the page uses: its markup, and a box for each class or tab asked for in it. */
class Box {
  className = '';
  dataset: Record<string, string> = {};
  onclick: (() => void) | null = null;
  kids = new Map<string, Box>();
  #html = '';
  get innerHTML(): string {
    return this.#html;
  }
  set innerHTML(x: string) {
    this.#html = x;
    this.kids.clear();
  }
  insertAdjacentHTML(_: string, x: string): void {
    this.#html += x;
  }
  #kid(key: string): Box {
    const k = this.kids.get(key) ?? new Box();
    this.kids.set(key, k);
    return k;
  }
  querySelector(cls: string): Box | null {
    return new RegExp(`class="(\\w+ )*${cls.slice(1)}[" ]`).test(this.#html) ? this.#kid(cls) : null;
  }
  querySelectorAll(sel: string): Box[] {
    if (sel !== '[data-cls]') return [];
    return [...this.#html.matchAll(/data-cls="(\d)"/g)].map(([, c]) => {
      const k = this.#kid(`c${c}`);
      k.dataset.cls = c;
      return k;
    });
  }
  /** All that is on the page. */
  get all(): string {
    return this.#html + [...this.kids.values()].map((k) => k.all).join('');
  }
}
vi.stubGlobal('document', { createElement: () => new Box() });
vi.stubGlobal('location', { search: '?quality=0' });
const frames: (() => void)[] = [];
vi.stubGlobal('requestAnimationFrame', (f: () => void) => frames.push(f));
vi.stubGlobal('setTimeout', (f: () => void) => f());

const { loadLate } = await import('../../i18n/late');
const { loadWords } = await import('../../i18n/lab');
await Promise.all([loadLate(), loadWords('core'), loadWords('lobby'), loadWords('trophy')]);
const { rules } = await import('../../lab/trophy/rules');
const { read } = await import('../../lab/trophy/room');
const { ROADS } = await import('../../lab/trophy/table');
const { open } = await import('./trophyPage');
const { row } = await import('./trophyRow');
const { strip } = await import('./trophyStrip');
type Note = import('../../lab/trophy/rules').Note;

const saved = (more: object = {}): Save => parseSave(JSON.stringify({ v: 7, lab: { core: { played: 0 } }, ...more }));
const old = (): Save => {
  const s = saved({ races: 90, cash: 0, div: 3, prof: { rode: [40, 30, 20] }, life: { kos: 400 } });
  rules.first?.(s, 90);
  return s;
};
let changed = 0;
let went = '';
const hostOf = (save: Save): Host =>
  ({ app: {}, save, changed: () => changed++, go: (id: string) => (went = id) }) as unknown as Host;
const page = (save: Save): Box => {
  const box = new Box();
  h.body = box;
  open(hostOf(save));
  // a list a frame
  while (frames.length) frames.shift()?.();
  expect(box.all).not.toMatch(/undefined|NaN|\{\w/);
  return box;
};
const greens = (b: Box): number => b.all.split('class="primary').length - 1;

beforeEach(() => {
  changed = 0;
});

describe('the page', () => {
  it('is whole for a new career: no money to take, no class tabs, no weapon it has not met', () => {
    const s = saved();
    rules.first?.(s, 0);
    const b = page(s);
    expect(h.cls).toBe('trophypage');
    expect(greens(b)).toBe(0);
    expect(b.all).not.toContain('data-cls');
    expect(b.all).not.toContain('data-art="w');
    expect(b.all.match(/data-art="r/g)).toHaveLength(1);
    expect(b.kids.get('.trcups')?.innerHTML.split('<li><b>').length).toBe(ROADS + 1);
  });

  it('gives an old career everything it had coming on one tap, once', () => {
    const s = old();
    const b = page(s);
    expect(greens(b)).toBe(1);
    const due = b.kids.get('.trdue');
    const tap = due?.kids.get('.trtake')?.onclick;
    tap?.();
    const { cash } = s;
    expect(cash).toBeGreaterThan(0);
    expect(changed).toBe(1);
    expect(greens(b)).toBe(0);
    tap?.();
    expect(s.cash).toBe(cash);
    expect(greens(page(s))).toBe(0);
  });

  it('has a tab for each class there has been, and shows the one tapped', () => {
    const s = saved({ reborn: 2 });
    rules.first?.(s, 0);
    read(s);
    (s.lab.trophy as { medals: object }).medals = { '0,1': 3 };
    const cups = page(s).kids.get('.trcups') as Box;
    expect(cups.innerHTML.match(/data-cls/g)).toHaveLength(3);
    const got = (): number => cups.innerHTML.split('class="trkey"')[0].match(/class="trmed m\d"/g)?.length ?? 0;
    expect(got()).toBe(0);
    cups.kids.get('c0')?.onclick?.();
    expect(got()).toBe(3);
  });

  it('opens on a save that says nonsense', () => {
    for (const trophy of [
      null,
      7,
      [],
      { rides: 'x', medals: { '9,9': 4 }, feats: { races: -3 }, owe: { cash: 'all' } },
    ])
      page(saved({ lab: { core: { played: 0 }, trophy } }));
  });
});

const NOTE: Note = {
  master: [],
  cash: 0,
  medal: null,
  feats: [],
  now: { lv: 3, have: 1, cost: 5 },
  was: 3,
  trophy: -1,
  back: false,
};
const rowOf = (n: Partial<Note> | undefined): string | null => {
  const ctx = { save: saved(), finish: {} as Finish, note: n && { ...NOTE, ...n }, changed: () => {} };
  return row(ctx as unknown as RowCtx)?.innerHTML ?? null;
};

describe('the row on the results card', () => {
  it('is not there when the race put nothing on the shelf', () => {
    expect(rowOf(undefined)).toBeNull();
    expect(rowOf({})).toBeNull();
  });

  it('says what went up, the money once', () => {
    const html = rowOf({
      master: [
        { ride: 0, lv: 2 },
        { weapon: 'pan', lv: 1 },
      ],
      cash: 777,
      medal: { cls: 1, div: 2, n: 3 },
      feats: [{ id: 'races', n: 100 }],
      now: { lv: 10, have: 0, cost: 6 },
      was: 9,
      trophy: 0,
    });
    expect(html).not.toMatch(/undefined|NaN|\{\w/);
    expect(html?.match(/<li>/g)).toHaveLength(4);
    expect(html?.match(/777/g)).toHaveLength(1);
    expect(html).toContain('trcup');
  });

  it('is one line for an old career: the back pay waits in the room', () => {
    expect(rowOf({ back: true })?.match(/<li>/g)).toHaveLength(1);
  });
});

describe('the strip in the hall', () => {
  it('is there from the first trophy on, one for every ten levels, and goes in', () => {
    const s = saved();
    expect(strip(hostOf(s))).toBeNull();
    s.lab.trophy = {
      rides: Array(7).fill(250),
      weapons: { pan: 500, bat: 500, oil: 500, noodle: 500, chicken: 500 },
    };
    const el = strip(hostOf(s));
    expect(el?.innerHTML.match(/class="trcup"/g)).toHaveLength(Math.floor(levelNow(s) / 10));
    el?.onclick?.({} as never);
    expect(went).toBe('trophy');
  });
});

const { standing } = await import('../../lab/trophy/room');
const levelNow = (s: Save): number => standing(s).lv;
