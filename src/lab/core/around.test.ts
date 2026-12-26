// §3.3.217: the cash in the head of every department's page; §3.3.218: what is under the page is drawn when it goes.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseSave } from '../../meta';
import { Around, purse } from './around';

afterEach(() => vi.unstubAllGlobals());

const stage = () => {
  const plates: { className: string; innerHTML: string }[] = [];
  const pages: object[] = [];
  let gone = (): void => {};
  for (const wait of ['requestAnimationFrame', 'setTimeout']) vi.stubGlobal(wait, (f: () => void) => f());
  vi.stubGlobal('document', { createElement: () => ({ className: '', innerHTML: '' }) });
  vi.stubGlobal(
    'MutationObserver',
    class {
      constructor(f: () => void) {
        gone = f;
      }
      observe(): void {}
      disconnect(): void {}
    },
  );
  const page = {
    isConnected: true,
    parentNode: {},
    querySelector: () => ({ append: (e: (typeof plates)[0]) => plates.push(e), querySelector: () => plates[0] }),
  };
  const app = {
    getElementsByClassName: (c: string) => (c === 'subpage' ? pages : plates),
    querySelector: () => null,
  } as unknown as HTMLElement;
  return { app, page, pages, plates, gone: () => gone() };
};

describe('round a page', () => {
  it('stands the cash in its head, and keeps it right', () => {
    const s = parseSave(null);
    s.cash = 1200;
    const st = stage();
    const a = new Around(st.app, s, () => {});
    a.open(() => st.pages.push(st.page));
    expect(st.plates.map((p) => p.innerHTML)).toEqual(['<b>$1,200</b>']);
    s.cash = 50;
    a.changed();
    expect(st.plates.map((p) => p.innerHTML)).toEqual(['<b>$50</b>']);
  });

  it('is there once on a page that comes up by itself, and right each time it is drawn (X03, 8)', () => {
    const s = parseSave(null);
    s.cash = 500;
    const { page, plates } = stage();
    purse(page as unknown as Element, s);
    s.cash = 70;
    purse(page as unknown as Element, s);
    expect(plates.map((p) => [p.className, p.innerHTML])).toEqual([['cashline labcash', '<b>$70</b>']]);
  });

  it('draws what is under it once, when it goes, and not at all if nothing changed', () => {
    const st = stage();
    const redraw = vi.fn();
    const a = new Around(st.app, parseSave(null), redraw);
    a.open(() => st.pages.push(st.page));
    a.changed();
    a.changed();
    st.gone(); // something else came or went beside it
    expect(redraw).not.toHaveBeenCalled();
    st.page.isConnected = false;
    st.gone();
    expect(redraw).toHaveBeenCalledTimes(1);
    // what the tap that opened it changed was put off as well (X06)
    st.page.isConnected = true;
    st.pages.length = 0;
    a.open(() => st.pages.push(st.page), true, true);
    expect(redraw).toHaveBeenCalledTimes(1);
    st.page.isConnected = false;
    st.gone();
    expect(redraw).toHaveBeenCalledTimes(2);
    // a page that came up later than its `open`: found at the first change, and the same from there (X06)
    st.pages.length = 0;
    a.open(() => {});
    st.page.isConnected = true;
    st.pages.push(st.page);
    a.changed();
    expect(redraw).toHaveBeenCalledTimes(2);
    st.page.isConnected = false;
    st.gone();
    expect(redraw).toHaveBeenCalledTimes(3);
    // a department without a page of its own on the screen: at once
    a.changed();
    expect(redraw).toHaveBeenCalledTimes(4);
  });
});
