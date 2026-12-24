// T03: what a screen changes is kept by the flow layer (src/layers.test.ts keeps the view from writing the
// save). The book's take button stores the save once and reports once; nothing is stored when there was nothing
// to take.
import { describe, expect, it, vi } from 'vitest';
import { parseSave } from './meta';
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
