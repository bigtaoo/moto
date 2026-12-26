// P08: the ways into the store: the bag beside a price the cash does not reach, the lobby's door, and the starter
// pack's line on the first visit to the open lab. Each where it should be, none where nothing is sold.
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadWords } from '../../i18n/lab';
import { loadLate } from '../../i18n/late';
import type { Host } from '../../lab/core/dept';
import { totalTo } from '../../lab/archive/road';
import { parseSave, type Save } from '../../meta';
import type { TitleCardActions } from '../titleCard';

const h = vi.hoisted(() => ({
  pay: true,
  sells: true,
  says: { tip: 'Office Chair', price: '$4.99' } as { tip: string; price: string } | null,
  opened: [] as { via: string; changed: () => void }[],
  sent: [] as unknown[],
  stored: 0,
}));
vi.mock('../../platform', async (real) => ({ ...(await real<object>()), payOn: () => h.pay }));
vi.mock('../../storeShelf', async (real) => ({ ...(await real<object>()), selling: () => h.sells }));
vi.mock('../../funnel', () => ({ event: (n: string, p: { via?: string }) => n === 'iap' && h.sent.push(p) }));
vi.mock('../../meta', async (real) => ({ ...(await real<object>()), storeSave: () => h.stored++ }));
vi.mock('../drawn', () => ({ drawn: () => {} }));
vi.mock('../storePage', () => ({
  openStore: (_: unknown, __: unknown, changed: () => void, via: string) => h.opened.push({ changed, via }),
  starterSays: () => Promise.resolve(h.says),
}));

class El {
  className = '';
  innerHTML = '';
  kids: El[] = [];
  isConnected = true;
  onclick: (() => void) | null = null;
  append(k: El): void {
    this.kids.push(k);
  }
  replaceChildren(...k: El[]): void {
    this.kids = k;
  }
}
vi.stubGlobal('document', { createElement: () => new El(), querySelector: () => ({}) });

const { openShop, shopChip } = await import('./shopChip');
const { starterLine, storeDoor } = await import('./storeDoor');
const { storeSeen } = await import('../storeSeen');
const research = await import('./researchPage');
const crew = await import('./crewPage');
const market = await import('./marketPage');
const train = await import('./trainPage');

const career = (cash: number, more: object = {}, lab: object = {}): Save =>
  parseSave(JSON.stringify({ v: 7, races: 60, tier: 2, cash, lab: { core: { data: 500, xp: 1e6 }, ...lab }, ...more }));
const on = { app: {}, onTitle: () => true } as unknown as TitleCardActions;
const settle = () => vi.waitFor(() => new Promise((r) => setTimeout(r, 20)));

beforeAll(async () => {
  await Promise.all([
    ...(['core', 'lobby', 'research', 'crew', 'market', 'train'] as const).map((d) => loadWords(d)),
    loadLate(),
  ]);
});
beforeEach(() => {
  h.pay = h.sells = true;
  h.says = { tip: 'Office Chair', price: '$4.99' };
  h.opened = [];
});

describe('the bag beside a price', () => {
  const pages: [string, (cash: number) => string][] = [
    ['crew', (c) => crew.postsHtml(career(c), 0)],
    ['research', (c) => research.bodyHtml(career(c))],
    [
      'train',
      (c) =>
        train.bodyHtml(career(c, {}, { train: { ride: '3' }, archive: { xp: totalTo(12), got: 12 } }), {
          tree: 'ride',
          node: 0,
        }),
    ],
    [
      'market',
      (c) =>
        market.marketHtml(
          career(c),
          { day: 1, draws: 0, paid: 0, sold: [], goods: Array(6).fill({ k: 'iron' }) } as never,
          0,
          false,
        ),
    ],
  ];
  for (const [name, html] of pages)
    it(`is on the ${name} page when the cash is short, and only then`, () => {
      expect(html(0)).toContain('labshop');
      expect(html(1e9)).not.toContain('labshop');
      // never inside another button
      expect(html(0)).not.toMatch(/<button(?:(?!<\/button>).)*<button/s);
      h.sells = false;
      expect(html(0)).not.toContain('labshop');
      h.sells = true;
      h.pay = false;
      expect(html(0)).not.toContain('labshop');
    });

  it('is not where the data is wanting too', () => {
    const s = parseSave(JSON.stringify({ v: 7, races: 60, cash: 0, lab: { core: { data: 0 } } }));
    expect(research.bodyHtml(s)).not.toContain('labshop');
  });

  it('opens the store over the page, which is drawn again when something was bought', async () => {
    const seen: string[] = [];
    openShop({ app: {}, save: career(0), changed: () => seen.push('stored') } as unknown as Host, () =>
      seen.push('drawn'),
    );
    await settle();
    expect(h.opened.map((o) => o.via)).toEqual(['short']);
    h.opened[0].changed();
    expect(seen).toEqual(['stored', 'drawn']);
  });
});

describe("the lobby's door", () => {
  const lobby = () => {
    const tiles = [new El(), new El()];
    return { tiles, body: { querySelectorAll: () => tiles } as unknown as HTMLElement };
  };
  it('stands last among the plates and opens the store', async () => {
    const { tiles, body } = lobby();
    storeDoor(body, career(0), on, () => {});
    expect(tiles[0].kids).toHaveLength(0);
    expect(tiles[1].kids[0].className).toContain('shopgo');
    tiles[1].kids[0].onclick?.();
    await settle();
    expect(h.opened.map((o) => o.via)).toEqual(['lobby']);
  });
  it('is not there while nothing is sold', () => {
    const { tiles, body } = lobby();
    h.sells = false;
    storeDoor(body, career(0), on, () => {});
    h.sells = true;
    h.pay = false;
    storeDoor(body, career(0), on, () => {});
    expect(tiles[1].kids).toHaveLength(0);
  });
});

describe("the starter pack's line", () => {
  const visit = () => {
    const slot = new El();
    return { slot, el: { isConnected: true, querySelector: () => slot } as unknown as HTMLElement };
  };
  const show = async (s: Save, v = visit()) => {
    starterLine(v.el, s, on, () => {});
    await settle();
    return v;
  };

  it('is there for one visit, through every redraw of it, and never again', async () => {
    const s = career(0);
    const was = h.stored;
    const v = await show(s);
    expect(v.slot.kids[0].innerHTML).toContain('$4.99');
    expect(s.mon.starterTold).toBe(true);
    expect(h.stored).toBe(was + 1);
    v.slot.kids = [];
    starterLine(v.el, s, on, () => {}); // drawn again: at once
    expect(v.slot.kids).toHaveLength(1);
    expect((await show(s)).slot.kids).toHaveLength(0);
    // and after a reload
    expect(parseSave(JSON.stringify(s)).mon.starterTold).toBe(true);
  });
  it('opens the store, and goes once the pack is bought', async () => {
    const s = career(0);
    const v = await show(s);
    v.slot.kids[0].onclick?.();
    await settle();
    expect(h.opened.map((o) => o.via)).toEqual(['starter']);
    s.mon.starter = true;
    v.slot.kids = [];
    starterLine(v.el, s, on, () => {});
    expect(v.slot.kids).toHaveLength(0);
  });
  it('waits for a day when there is a price: not for an owner, nor where the pack is not sold', async () => {
    const owner = career(0, { mon: { starter: true } });
    expect((await show(owner)).slot.kids).toHaveLength(0);
    const s = career(0);
    h.says = null;
    expect((await show(s)).slot.kids).toHaveLength(0);
    h.says = { tip: '', price: '$4.99' };
    h.sells = false;
    expect((await show(s)).slot.kids).toHaveLength(0);
    expect(s.mon.starterTold).toBeUndefined();
    h.sells = true;
    expect((await show(s)).slot.kids).toHaveLength(1);
  });
});

it('tells of each way in once a session', () => {
  storeSeen();
  storeSeen();
  expect(h.sent.map((p) => (p as { via: string }).via).sort()).toEqual(['lobby', 'short', 'starter', 'title']);
});
it('bag', () => expect(shopChip(false)).toBe(''));
