// G06: the page prints what facts.ts says -- facts.test.ts holds that to the race's own block -- and its button and
// dots are there exactly when a star can be had.
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { loadWords } from '../../i18n/lab';
import type { CardId } from '../../lab/core/state';
import { factsOf } from '../../lab/mods/facts';
import { raise, rules } from '../../lab/mods/rules';
import { MOST_STARS } from '../../lab/mods/stars';
import { ITEMS } from '../../lab/mods/table';
import { parseSave, type Save } from '../../meta';

vi.mock('../thumbs', () => ({ rideThumb: () => '', weaponThumb: () => '' }));
vi.mock('../inTurn', () => import('../patch.fake'));
vi.mock('../patchParts', () => import('../patch.fake'));
vi.mock('../subpage', () => ({ openPage: () => ({}) }));

const { benchHtml, lacking, shelfHtml, shown } = await import('./modsPage');

const make = (stars: object, cards: object, cash = 1e6, owned = [0, 1, 2], plates = {}): Save =>
  parseSave(
    JSON.stringify({
      v: 7,
      races: 30,
      cash,
      reborn: 6,
      garage: { owned, cur: 1 },
      carry: 'bat',
      lab: { core: { cards }, mods: { stars, plates } },
    }),
  );
const bench = (s: Save, id: CardId, fresh = 0): string => benchHtml(s, factsOf(s, id), null, fresh);

describe('the mod bay’s page', () => {
  beforeAll(async () => {
    await Promise.all([loadWords('mods', 'en'), loadWords('core', 'en')]);
  });

  it.each(ITEMS)('%s: prints every number, now and then, and the price, at every star', (id) => {
    for (let n = 1; n <= MOST_STARS; n++) {
      const s = make({ [id]: n }, { [id]: 999 }, 1e6, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
      const f = factsOf(s, id);
      const html = bench(s, id);
      for (const l of f.lines) {
        expect(html).toContain(`<b>${shown(l.key, l.now)}`);
        if (l.after !== null) expect(html).toContain(`<u>${shown(l.key, l.after)}</u>`);
      }
      expect(html.match(/<i class="on">/g)).toHaveLength(n);
      expect(html).toContain(`$${f.cash.toLocaleString('en')}</span>`);
      expect(html).not.toContain('disabled');
      expect(html.includes('Add plate 1')).toBe(n === MOST_STARS);
    }
  });

  it('prints permille as percent and thousandths of a m/s as km/h', () => {
    expect([shown('packed', 50), shown('steer', 24), shown('top', 500)]).toEqual(['+5%', '+2.4%', '+1.8 km/h']);
  });

  it('says what is in the way: the cards, the cash, the garage, or nothing left', () => {
    const why = (s: Save, id: CardId) => lacking(factsOf(s, id), s.cash);
    expect(why(make({}, { r1: 1 }), 'r1')).toBe('3 more cards');
    expect(why(make({}, { r1: 3 }), 'r1')).toBe('1 more card');
    expect(why(make({}, { r1: 4 }, 0), 'r1')).toBeTruthy();
    expect(why(make({}, { r5: 4 }), 'r5')).toBeTruthy();
    expect(why(make({ r1: 6 }, { r1: 4 }), 'r1')).toBe('36 more cards');
    expect(why(make({ r1: 6 }, { r1: 999 }, 1e6, [0, 1], { r1: 150 }), 'r1')).toBe('Fully upgraded');
    expect(why(make({}, { r1: 4 }), 'r1')).toBeNull();
  });

  it('dots the tiles that can be raised, as many as the lobby counts', () => {
    const s = make({}, { r1: 4, r2: 3, r5: 50, w1: 4 });
    const dots = (): number => (shelfHtml(s, 'r1', null).match(/ has"/g) ?? []).length;
    expect([dots(), rules.dot?.(s, 0)]).toEqual([2, 2]);
    expect(raise(s, 'r1')).toBe(true);
    expect([dots(), rules.dot?.(s, 0)]).toEqual([1, 1]);
    s.cash = 0;
    expect([dots(), rules.dot?.(s, 0)]).toEqual([0, 0]);
  });

  it('says how many plates are on, on the bench and the tile, and what the next one adds (G22)', () => {
    const s = make({ r1: 6 }, { r1: 999 }, 1e6, [0, 1], { r1: 3 });
    const html = bench(s, 'r1');
    for (const part of ['Plating 3', 'Add plate 4', '+1% each', 'mdpower']) expect(html).toContain(part);
    expect(html.match(/<u>/g)).toHaveLength(2); // the one number and the power
    expect(shelfHtml(s, 'r1', null)).toContain('</svg>+3</span>');
    expect(bench(s, 'r1', 3)).toContain('mdplates fresh');
    expect(bench(s, 'r1', 3)).not.toContain('on fresh');
    // the sixth star is lit as every star is
    expect(bench(make({ r1: 6 }, {}), 'r1', 6)).toContain('class="on fresh"');
  });

  it('lights the star just fitted, and power only for what the next race takes', () => {
    const s = make({ r1: 2, r2: 2 }, {});
    expect(bench(s, 'r1', 2)).toContain('class="on fresh"');
    expect(bench(s, 'r1')).not.toContain('fresh');
    expect(bench(s, 'r1')).toContain('mdpower');
    expect(bench(s, 'r2')).not.toContain('mdpower');
  });
});
