// G08: the idle money on the lobby's strip and the sponsors' page (one tap takes it, an ad doubles it, an ad that
// did not play pays nothing), the board's swaps, and the row on the results card.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetClock } from '../../clock';
import type { Finish, Host, RowCtx } from '../../lab/core/dept';
import { dayOf } from '../../metrics';
import { parseSave, type Save } from '../../meta';
import type { World } from '../../sim/world';

const h = vi.hoisted(() => ({ body: null as unknown, ad: true, ready: true, offers: [] as string[] }));
let asked = 0;
/** Its own test is ./sure.test.ts: here the second tap is the one that does it. */
vi.mock('./sure', () => ({ sure: () => ++asked % 2 === 0 }));
vi.mock('../patch', () => import('../patch.fake'));
vi.mock('../inTurn', () => import('../patch.fake'));
vi.mock('../../funnel', () => ({
  event: (name: string, data: { placement?: string }) => {
    if (name === 'ad_offer') h.offers.push(data.placement ?? '');
  },
}));
vi.mock('../../cues', () => ({ cue: () => {} }));
vi.mock('../../platform', () => ({
  payOn: () => false,
  rewardedReady: () => h.ready,
  showRewarded: () => (h.ad ? Promise.resolve(true) : Promise.reject(new Error('no ad'))),
}));
vi.mock('../lookArt', () => ({
  lookPlace: () => '<span data-art="hparty"></span>',
  lookName: (k: string, i: number) => `${k} ${i}`,
  swatch: () => '<i></i>',
}));
vi.mock('../talk', () => ({ gearText: () => null }));
vi.mock('../thumbsLater', () => ({ fill: () => {} }));
vi.mock('../patchParts', () => import('../patch.fake'));
vi.mock('../subpage', () => ({
  openPage: () => ({ el: { classList: { add: () => {} }, querySelector: () => h.body }, close: () => {} }),
}));

interface Button {
  dataset: { swap?: string; free?: string };
  disabled: boolean;
  onclick: (() => void) | null;
}
/** As much of an element as the pages use: what was drawn, and a button for each one in it. */
class Box {
  className = '';
  buttons = new Map<string, Button>();
  #html = '';
  get innerHTML(): string {
    return this.#html;
  }
  set innerHTML(x: string) {
    this.#html = x;
    this.buttons.clear();
  }
  #button(key: string, dataset: Button['dataset']): Button {
    const was = this.buttons.get(key) ?? { dataset, disabled: false, onclick: null };
    this.buttons.set(key, was);
    return was;
  }
  querySelector(cls: string): Button | null {
    return this.#html.includes(` ${cls.slice(1)}"`) ? this.#button(cls, {}) : null;
  }
  querySelectorAll(sel = ''): Button[] {
    if (sel === 'button') return [...this.buttons.values()];
    const all = [...this.#html.matchAll(/data-(swap|free)="(\w+)"/g)];
    return all.filter(([, a]) => !sel || sel === `[data-${a}]`).map(([, a, k]) => this.#button(a + k, { [a]: k }));
  }
}
vi.stubGlobal('document', { createElement: () => new Box() });

const { loadLate } = await import('../../i18n/late');
const { loadWords } = await import('../../i18n/lab');
await loadLate();
await loadWords('core');
await loadWords('lobby');
const { rules } = await import('../../lab/sponsor/rules');
const { shell } = await import('../../lab/sponsor/index');
const { dealsOf } = await import('../../lab/sponsor/record');
const { DEAL_KINDS } = await import('../../lab/sponsor/terms');
const { row } = await import('./sponsorRow');
const { open } = await import('./sponsorPage');
const { goalText } = await import('./sponsorArt');
const strip = await shell.strip?.();
type Deal = import('../../lab/sponsor/terms').Deal;

const HOUR = 3_600_000;
const T = Date.UTC(2026, 11, 24, 10);
const deal = (k: Deal['k'], more: Partial<Deal> = {}): Deal => ({ k, s: 0, z: 0, p: 0, x: 'data', ...more });
const three = (): Deal[] => [deal('kos', { p: 4 }), deal('near', { s: 1, x: 'iron' }), deal('shoves', { x: 'cards' })];
const saved = (sponsor: object = {}, more: object = {}): Save =>
  parseSave(
    JSON.stringify({
      v: 7,
      races: 30,
      played: 30,
      cash: 0,
      lab: {
        core: { played: 0 },
        sponsor: { at: T - 20 * HOUR, day: dayOf(T), filled: 0, swaps: 0, n: 0, deals: three(), ...sponsor },
      },
      ...more,
    }),
  );
let changed = 0;
const hostOf = (save: Save): Host =>
  ({
    app: {},
    save,
    changed: () => {
      changed++;
    },
    go: () => {},
  }) as unknown as Host;
/** Draw the page over `save`, and what it drew into. */
const page = (save: Save): Box => {
  const box = new Box();
  h.body = box;
  open(hostOf(save));
  return box;
};
const line = (save: Save): Box => strip?.strip(hostOf(save)) as unknown as Box;
const soon = (): Promise<void> => new Promise((r) => setImmediate(r));

beforeEach(() => {
  changed = 0;
  h.ad = true;
  h.ready = true;
  resetClock();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(T);
});

describe('the strip', () => {
  it('has the money of a day away on it, and one tap takes it', () => {
    const s = saved();
    const el = line(s);
    expect(el.innerHTML).toMatch(/<strong>\$[\d,]+<\/strong>/);
    expect(el.innerHTML).toContain('sppurse full');
    el.querySelector('.sptake')?.onclick?.();
    expect(s.cash).toBeGreaterThan(0);
    expect(changed).toBe(1);
    // drawn again: what was taken, once, and nothing left to press
    const cash = s.cash;
    const again = line(s);
    expect(again.innerHTML).toContain(`+$${cash.toLocaleString('en-US')}`);
    expect(again.innerHTML).not.toContain('<button');
    expect(line(s).innerHTML).toContain('<strong>$0</strong>');
  });

  it('pays twice after an ad, and nothing after one that did not play', async () => {
    const s = saved();
    const el = line(s);
    const one = Number((/<strong>\$([\d,]+)</.exec(el.innerHTML)?.[1] ?? '').replace(/,/g, ''));
    h.ad = false;
    el.querySelector('.sptwice')?.onclick?.();
    expect(el.querySelector('.sptake')?.disabled).toBe(true);
    await soon();
    expect(s.cash).toBe(0);
    expect(changed).toBe(1);
    h.ad = true;
    line(s).querySelector('.sptwice')?.onclick?.();
    await soon();
    expect(s.cash).toBe(2 * one);
    expect(s.lab.sponsor).toMatchObject({ at: T });
    line(s);
  });

  it('offers no ad where there is none, nor for a few minutes of money', () => {
    h.ready = false;
    expect(line(saved()).innerHTML).not.toContain('sptwice');
    h.ready = true;
    const little = line(saved({ at: T - HOUR / 2 })).innerHTML;
    expect(little).toContain('sptake');
    expect(little).not.toContain('sptwice');
    expect(h.offers.filter((x) => x === 'idle_double')).toHaveLength(1);
  });
});

describe('the page', () => {
  it('has the purse, the board and the six of them', () => {
    const html = page(saved({ done: [3, 0, 0, 0, 0, 55] }, { div: 4 })).innerHTML;
    expect(html.match(/class="spdeal"/g)).toHaveLength(3);
    expect(html).toContain('4 / 20');
    expect(html.match(/<li class="spcard/g)).toHaveLength(6);
    expect(html).toContain('Mostly Tape');
    expect(html).not.toMatch(/undefined|NaN|\{\w/);
    expect(html).not.toContain('primary');
  });

  it('is shut for a sponsor of a higher class, and empty for a day that is used up', () => {
    const html = page(saved({ deals: [], filled: 6 })).innerHTML;
    expect(html).toContain('spcard shut');
    expect(html.match(/spdeal none/g)).toHaveLength(3);
  });

  it('swaps for money, or for one ad a day', async () => {
    const s = saved({}, { cash: 1e6 });
    let box = page(s);
    const swap = () =>
      box
        .querySelectorAll()
        .find((b) => b.dataset.swap === 'kos')
        ?.onclick?.();
    swap(); // asks
    expect(s.cash).toBe(1e6);
    expect(dealsOf(s, 3).some((d) => d.k === 'kos')).toBe(true);
    swap();
    expect(s.cash).toBeLessThan(1e6);
    expect(dealsOf(s, 3).some((d) => d.k === 'kos')).toBe(false);
    expect(changed).toBe(1);
    const cash = s.cash;
    box = page(s);
    expect(box.innerHTML).toContain('data-free="near"');
    box
      .querySelectorAll()
      .find((b) => b.dataset.free === 'near')
      ?.onclick?.();
    await soon();
    expect(s.cash).toBe(cash);
    expect(dealsOf(s, 3).some((d) => d.k === 'near')).toBe(false);
    expect(page(s).innerHTML).not.toContain('data-free');
  });

  it('keeps the contract when the ad did not play', async () => {
    h.ad = false;
    const s = saved();
    page(s)
      .querySelectorAll()
      .find((b) => b.dataset.free === 'near')
      ?.onclick?.();
    await soon();
    expect(dealsOf(s, 3)).toEqual(three());
    expect(page(s).innerHTML).toContain('data-free="near"');
  });

  it('has a sentence for every kind of contract', () => {
    const all = DEAL_KINDS.map((k) => goalText(deal(k, { v: 0, z: 1 })));
    expect(new Set(all).size).toBe(DEAL_KINDS.length);
    for (const x of all) expect(x).not.toMatch(/undefined|\{|^$/);
  });
});

describe('the row', () => {
  const w = (more: object): World =>
    ({
      kos: 0,
      shoves: 0,
      grudgeKos: 0,
      revenge: 0,
      vehicle: 0,
      flair: { near: 0, best: 0 },
      player: { place: 9, weapon: null },
      ...more,
    }) as unknown as World;
  const drawn = (save: Save, more: object, twice = false) => {
    const finish: Finish = {
      kind: 'cup',
      share: 1,
      w: w(more),
      place: 9,
      falls: 0,
      paid: 0,
      extra: 0,
      data: 0,
      now: T,
    };
    const ctx: RowCtx = { save, finish, note: rules.settle?.(save, finish), changed: () => {} };
    if (twice) row(ctx);
    return row(ctx);
  };

  it('says how far the nearest contract of the race is', () => {
    const el = drawn(saved(), { kos: 5 });
    expect(el?.innerHTML).toContain('9 / 20');
    expect(el?.className).toBe('sprow go');
  });

  it('says what a finished one paid, with nothing to press, and stamps it once', () => {
    const el = drawn(saved(), { kos: 40 });
    expect(el?.className).toBe('sprow done go');
    expect(el?.innerHTML).toMatch(/<em>\+\$[\d,]+<\/em>/);
    expect(el?.innerHTML).not.toMatch(/<button|<p[ >]|undefined|NaN/);
    expect(drawn(saved(), { kos: 40 }, true)?.className).toBe('sprow done');
  });

  it('lists the box, the cards, a new reputation and a new look', () => {
    const deals = [deal('kos', { x: 'iron' }), deal('near', { x: 'cards' }), deal('shoves')];
    const html = drawn(saved({ deals, done: [5] }), { kos: 99, shoves: 99, flair: { near: 99, best: 0 } })?.innerHTML;
    expect(html?.match(/class="spline done"/g)).toHaveLength(3);
    expect(html).toContain('splook');
    expect(html).toContain('paint 23');
  });

  it('is not there for a race that moved nothing', () => {
    expect(drawn(saved(), {})).toBeNull();
    expect(row({ save: saved(), finish: {} as Finish, note: undefined, changed: () => {} })).toBeNull();
  });
});
