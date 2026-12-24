// G03: the row itself -- what it says, that it is not there when there is no gap, and that a card drawn again
// does not report the gap again.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Finish, RowCtx } from '../../lab/core/dept';
import type { Gap } from '../../lab/core/gap';

const h = vi.hoisted(() => ({ gap: null as unknown, events: [] as unknown[] }));
vi.mock('../../lab/core/gap', () => ({ gapOf: () => h.gap }));
vi.mock('../../funnel', () => ({ event: (name: string, more: object) => h.events.push([name, more]) }));
vi.stubGlobal('document', { createElement: (name: string) => ({ name, className: '', innerHTML: '' }) });

const { row } = await import('./gapRow');

const step = (key: string, cost: object) => ({ key, name: () => `The ${key}`, cost, add: {}, open: true });
const gap: Gap = {
  power: 1000,
  asked: 1600,
  ways: [
    { id: 'mods', step: step('bars', { cash: 900 }), after: 1050, short: 0 },
    { id: 'research', step: step('grip', { cash: 4000, data: 120, cards: { a: 2, b: 3 } }), after: 1090, short: 0.5 },
  ],
};
const ctx = (finish = { kind: 'cup', now: 1 } as Finish): RowCtx => ({ finish }) as RowCtx;

describe('the gap row', () => {
  beforeEach(() => {
    h.gap = gap;
    h.events.length = 0;
  });

  it('says how much is missing and folds the ways up under it, those in reach marked', () => {
    const el = row(ctx());
    expect(el).toMatchObject({ name: 'details', className: 'labgap' });
    const html = el?.innerHTML ?? '';
    for (const s of ['600', 'The bars', 'The grip', '120', '1,050']) expect(html).toContain(s);
    expect(html.match(/<li class="can">/g)).toHaveLength(1);
    expect(html).toMatch(/ 5<\/em><\/li>/); // five cards, of whichever kinds
  });

  it('is reported once a race, however often the card is drawn', () => {
    const c = ctx();
    row(c);
    row(c);
    const told = ['gap_shown', { power: 1000, asked: 1600, can: 1, ways: 'mods.bars research.grip' }];
    expect(h.events).toEqual([told]);
    row(ctx());
    expect(h.events).toEqual([told, told]);
  });

  it('is not there with nothing to buy, and the gap is reported all the same (§3.3.219)', () => {
    h.gap = { ...gap, ways: [] };
    expect(row(ctx())).toBeNull();
    expect(h.events).toEqual([['gap_shown', { power: 1000, asked: 1600, can: 0, ways: '' }]]);
  });

  it('is not there without a gap', () => {
    h.gap = null;
    expect([row(ctx()), h.events]).toEqual([null, []]);
  });
});
