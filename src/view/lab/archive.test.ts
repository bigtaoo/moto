// G04: the level's row on the results card (the bar moves once, gifts are listed once, nothing to press) and the
// archive's page (one tap takes everything that waits).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Finish, Host, RowCtx } from '../../lab/core/dept';
import { totalTo } from '../../lab/archive/road';
import { parseSave, type Save } from '../../meta';

const h = vi.hoisted(() => ({ body: null as unknown, button: null as unknown, named: false }));
vi.mock('../patch', () => import('../patch.fake'));
vi.mock('../../funnel', () => ({ event: () => {} }));
vi.mock('../lookArt', () => ({
  lookPlace: () => '<span data-art="hparty"></span>',
  lookName: (k: string, i: number) => `${k} ${i}`,
}));
vi.mock('../talk', () => ({
  gearText: () => (h.named ? { weapon: { chicken: ['Rubber Chicken'], cone: ['Traffic Cone'] } } : null),
  gearLoad: () => {
    h.named = true;
    return Promise.resolve(null);
  },
}));
vi.mock('../thumbsLater', () => ({ fill: () => {} }));
vi.mock('../patchParts', () => import('../patch.fake'));
vi.mock('../subpage', () => ({
  openPage: () => ({ el: { classList: { add: () => {} }, querySelector: () => h.body }, close: () => {} }),
}));
vi.stubGlobal('document', { createElement: (name: string) => ({ name, className: '', innerHTML: '' }) });

const { loadLate } = await import('../../i18n/late');
const { loadWords } = await import('../../i18n/lab');
await loadLate();
await loadWords('core');
await loadWords('lobby');
await loadWords('archive');
const { rules } = await import('../../lab/archive/rules');
const { row } = await import('./archiveRow');
const { open } = await import('./archivePage');

const at = (lv: number, got: number, more: object = {}): Save =>
  parseSave(
    JSON.stringify({
      v: 7,
      races: 30,
      played: 30,
      lab: { core: { played: 0 }, archive: { xp: totalTo(lv), got } },
      ...more,
    }),
  );
const race = (): Finish => ({ kind: 'cup', share: 1, w: null, place: 1, falls: 0, paid: 0, extra: 0, data: 0, now: 1 });
const drawn = (save: Save, finish = race()) => {
  const note = rules.settle?.(save, finish);
  const ctx: RowCtx = { save, finish, note, changed: () => {} };
  return { el: row(ctx), again: row(ctx) };
};

describe('the row', () => {
  it('shows the level and the xp of the race, and moves its bar once however often it is drawn', () => {
    const { el, again } = drawn(at(20, 20));
    expect(el?.innerHTML).toContain('Level 20');
    expect(el?.innerHTML).toContain('+110 XP');
    expect(el?.className).toBe('lablv go');
    expect(again?.className).toBe('lablv');
    expect(again?.innerHTML.replace(/<ul>.*<\/ul>/, '')).toBe(el?.innerHTML.replace('lvbar go', 'lvbar'));
  });

  it('lists what a new level gave, and has nothing to press', () => {
    const html = drawn(at(10, 9)).el?.innerHTML ?? '';
    expect(html).toContain('Level up!');
    expect(html).toContain('Frying pan for free ×3');
    expect(html).not.toMatch(/<button|onclick/);
  });

  it('folds three gifts or more into one line: the best of them and how many are left', () => {
    const { el } = drawn(at(6, 2));
    const [closed, inside] = (el?.innerHTML ?? '').split('</summary>');
    expect((el as unknown as { name: string }).name).toBe('details');
    expect(el?.className).toBe('lablv up go');
    const all = [...inside.matchAll(/<li>/g)].length;
    expect(all).toBeGreaterThanOrEqual(3);
    expect(closed).toContain('Level up!');
    expect(closed).toContain(`${all - 1} more`);
    expect(closed).not.toContain('<li>');
    // the line in sight is the first of the list
    const best = inside.match(/<span>(.*?)<\/span>/)?.[1] ?? '?';
    expect(closed).toContain(best);
  });

  it('only says how many wait when there are many', () => {
    const html = drawn(at(30, 1)).el?.innerHTML ?? '';
    expect(html).toContain('Gifts waiting in the archive: 29');
    expect(html).not.toContain('<ul>');
  });

  it('is not there without a race of its own', () => {
    expect(row({ save: at(3, 3), finish: race(), note: undefined, changed: () => {} })).toBeNull();
  });
});

describe('the page', () => {
  let html = '';
  let stored = 0;
  const show = (save: Save) => {
    stored = 0;
    h.button = { onclick: null };
    h.body = {
      set innerHTML(x: string) {
        html = x;
      },
      querySelector: () => (html.includes('lvclaim') ? h.button : null),
    };
    open({ app: {}, save, changed: () => stored++, go: () => {} } as unknown as Host);
  };
  const tap = () => (h.button as { onclick: () => void }).onclick();
  beforeEach(() => {
    html = '';
    h.named = false;
  });

  it('gives everything that waits for one tap, stores it, and does not ask again', async () => {
    const s = at(30, 1);
    show(s);
    expect(html).toContain('Take your gifts: 29');
    tap();
    expect(stored).toBe(1);
    expect(html).not.toContain('lvclaim');
    expect(html).toContain('Your gifts');
    expect(html).toContain('A fourth sponsor contract');
    await Promise.resolve();
    await Promise.resolve();
    expect(html).toContain('Rubber Chicken for free ×3');
    expect(stored).toBe(1);
  });

  it('shows the road ahead with every level of its own up to sixty, and the training points', () => {
    show(at(12, 12));
    expect(html.match(/<li class="next/g)).toHaveLength(1);
    for (const n of [13, 24, 30, 40, 50, 60]) expect(html).toContain(`<b class="lvn">${n}</b>`);
    expect(html).toContain('Training points saved: 3');
    expect(html).toContain('Crash Legend');
  });

  it('has a title and a star for each ten levels past the sixtieth', () => {
    show(at(83, 83));
    expect(html).toContain('Crash Legend');
    expect(html.split('Crash Legend')[1].split('</span>')[0].match(/<svg/g)).toHaveLength(3);
  });
});
