// G01: the lab's rows on a results card: in registry order, without the ones that did not come, dropped if
// the card has been drawn again meanwhile, and nothing fetched while there is nothing to show.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseSave } from '../meta';
import type { Finish, RowModule, Shell } from '../lab/core/dept';
import type { LabEnd, Settled } from '../lab/core/run';
import { onLazyFail } from '../lazy';

const got = vi.hoisted(() => ({ rows: 0 }));
vi.mock('./lab/rows', async (orig) => {
  got.rows++;
  return orig<typeof import('./lab/rows')>();
});
const { addLab } = await import('./labBits');

/** As much of an element as the rows touch. */
class El {
  className = '';
  textContent = '';
  attrs: Record<string, string> = {};
  children: El[] = [];
  constructor(public name = '') {}
  append(e: El): void {
    this.children.push(e);
  }
  setAttribute(k: string, v: string): void {
    this.attrs[k] = v;
  }
  get childElementCount(): number {
    return this.children.length;
  }
  contains(e: El): boolean {
    return this.children.includes(e);
  }
  get firstElementChild(): El | null {
    return this.children[0] ?? null;
  }
  querySelector(sel: string): unknown {
    const at = this.children.findIndex((c) => c.name === sel);
    if (at < 0) return null;
    return {
      before: (e: El) => this.children.splice(at, 0, e),
      after: (e: El) => this.children.splice(at + 1, 0, e),
    };
  }
}
vi.stubGlobal('document', { createElement: () => new El('box') });
/** What waits for the page to be idle. */
const idle: (() => void)[] = [];
vi.stubGlobal('requestIdleCallback', (f: () => void) => idle.push(f));

const card = (...names: string[]): El => Object.assign(new El(), { children: names.map((n) => new El(n)) });
const drawn = (c: El): string =>
  c.children.map((e) => (e.name === 'box' ? `[${e.children.map((r) => r.name).join(' ')}]` : e.name)).join(' ');
const row = (m: RowModule['row']) => () => Promise.resolve({ row: m });
const says = (name: string) => row(() => new El(name) as unknown as HTMLElement);

function end(rows: [Shell['id'], Shell['row']][]): Settled {
  return {
    save: parseSave(null),
    finish: { kind: 'cup' } as Finish,
    notes: rows.map(([id, r]) => ({ shell: { id, row: r }, note: id })),
    changed: () => {},
  };
}
const put = async (c: El, e: LabEnd | null | undefined): Promise<string> => {
  await addLab(c as unknown as HTMLElement, e === undefined ? undefined : Promise.resolve(e));
  return drawn(c);
};

let failed: [string, boolean][] = [];
beforeEach(() => {
  failed = [];
  onLazyFail((what, loud) => failed.push([what, loud]));
});

describe('the lab on a results card', () => {
  it('fetches nothing when no department settled the race, or none has a row', async () => {
    expect(await put(card('h1', '.cashline'), undefined)).toBe('h1 .cashline');
    expect(await put(card('h1', '.cashline'), null)).toBe('h1 .cashline');
    expect(await put(card('h1', '.cashline'), end([['archive', undefined]]))).toBe('h1 .cashline');
    expect(got.rows).toBe(0);
  });

  // X02: the first race has nothing to settle there, and the next one has
  it('fetches the lab behind the first race’s card, once the page is idle and not before', async () => {
    const { lab } = await import('../lab/core/run');
    const ask = vi.spyOn(lab, 'preload').mockResolvedValue();
    idle.length = 0;
    await put(card('h1', '.cashline'), null);
    expect([idle.length, ask.mock.calls.length]).toEqual([1, 0]);
    idle[0]();
    await vi.waitFor(() => expect(ask).toHaveBeenCalledTimes(1));
    ask.mockRestore();
  });

  it('says that a race paid its base only, over the cash, with or without rows of those that are in (X02)', async () => {
    const line = (c: El) =>
      c.children.filter((e) => e.className === 'labbase').map((e) => [e.textContent, e.attrs.role]);
    const [a, b, again] = [card('h1', '.cashline'), card('h1', '.cashline'), card('h1', '.cashline')];
    expect(await put(a, { base: true, notes: [] })).toBe('h1 [] .cashline');
    expect(await put(b, { ...end([['box', says('b')]]), base: true })).toBe('h1 [] [b] .cashline');
    for (const c of [a, b]) {
      expect(line(c)).toEqual([[expect.stringMatching(/\w/), 'status']]);
    }
    expect(await put(again, end([]))).toBe('h1 .cashline');
    expect(line(again)).toEqual([]);
  });

  it('puts the rows in order, over the cash line or under the cup card’s plates', async () => {
    const e = end([
      ['archive', says('a')],
      ['box', row(() => null)],
      ['mods', says('m')],
    ]);
    expect(await put(card('h1', '.cashline'), e)).toBe('h1 [a m] .cashline');
    expect(await put(card('h1', '.dayrow', '.cashline'), e)).toBe('h1 .dayrow [a m] .cashline');
  });

  it('gives each row what its department settled', async () => {
    const see = vi.fn(() => null);
    const e = end([['box', row(see)]]);
    expect(await put(card('h1', '.cashline'), e)).toBe('h1 .cashline'); // nothing to say, no empty box
    expect(see).toHaveBeenCalledWith({ save: e.save, finish: e.finish, note: 'box', changed: e.changed });
  });

  it('leaves out a row whose chunk does not come, quietly, and keeps the others', async () => {
    const e = end([
      ['archive', () => Promise.reject(new Error('offline'))],
      ['box', says('b')],
    ]);
    expect(await put(card('h1', '.cashline'), e)).toBe('h1 [b] .cashline');
    expect(failed).toEqual([['lab.archive.row', false]]);
  });

  it('drops the rows of a card that has been drawn again', async () => {
    const c = card('h1', '.cashline');
    const done = addLab(c as unknown as HTMLElement, Promise.resolve(end([['box', says('b')]])));
    c.children = [new El('h1'), new El('.cashline')];
    await done;
    expect(drawn(c)).toBe('h1 .cashline');
  });

  it('knows its card when something was put in front meanwhile (resultBeat.ts does on every cup card)', async () => {
    const c = card('h1', '.dayrow');
    const done = addLab(c as unknown as HTMLElement, Promise.resolve(end([['box', says('b')]])));
    c.children.unshift(new El('toasts'));
    await done;
    expect(drawn(c)).toBe('toasts h1 .dayrow [b]');
  });
});
