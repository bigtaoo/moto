// T03: what a screen changes is kept by the flow layer (src/layers.test.ts keeps the view from writing the
// save). The book's take button and the rebuild's second tap each store the save once and report once;
// nothing is stored when there was nothing to take or rebuild.
import { describe, expect, it, vi } from 'vitest';
import { parseSave, type Save } from './meta';
import { colOf, see } from './col';
import { MUTATORS } from './sim/fun';

const host = vi.hoisted(() => ({ saved: [] as string[], events: [] as { name: string; data?: unknown }[] }));
vi.mock('./saveStore', async (orig) => {
  const m = await orig<typeof import('./saveStore')>();
  const store = new m.SaveStore();
  store.write = (json: string) => {
    host.saved.push(json);
  };
  return { ...m, store };
});
vi.mock('./funnel', () => ({ event: (name: string, data?: unknown) => host.events.push({ name, data }) }));

const { takePage } = await import('./book');
const { rebuildNow } = await import('./rebirth');

const clear = () => {
  host.saved.length = 0;
  host.events.length = 0;
};

describe('the book keeps its own take', () => {
  it('stores and reports a finished page once, and nothing for an unfinished or paid one', () => {
    const s = parseSave(null);
    const c = colOf(s);
    clear();
    expect(takePage(s, c, 't')).toBe(false);
    expect(host.saved).toEqual([]);
    see(c, 't', MUTATORS);
    expect(takePage(s, c, 't')).toBe(true);
    expect(host.saved).toHaveLength(1);
    expect(JSON.parse(host.saved[0]).col.book).toEqual(['t']);
    expect(host.events).toEqual([{ name: 'book_page', data: { page: 't' } }]);
    expect(takePage(s, c, 't')).toBe(false);
    expect(host.saved).toHaveLength(1);
  });
});

describe('the rebuild keeps itself', () => {
  const legend = (titles: number): Save => {
    const s = parseSave(null);
    Object.assign(s, { tier: 2, div: 4, reach: 4, endless: titles, cash: 90000, races: 150 });
    return s;
  };

  it('stores the rebuilt career at once and reports what it had', () => {
    const s = legend(1);
    clear();
    const r = rebuildNow(s);
    expect(r).toMatchObject({ n: 1 });
    expect(host.saved).toHaveLength(1);
    expect(JSON.parse(host.saved[0])).toMatchObject({ reborn: 1, cash: 0, tier: 0 });
    expect(host.events).toEqual([
      { name: 'rebirth', data: { n: 1, pay: r?.pay, paint: r?.paint, cash: 90000, races: 150, endless: 1 } },
    ]);
  });

  it('stores nothing when the career cannot rebuild yet', () => {
    const s = legend(0);
    clear();
    expect(rebuildNow(s)).toBeNull();
    expect(host.saved).toEqual([]);
    expect(host.events).toEqual([]);
    expect(s.cash).toBe(90000);
  });
});
