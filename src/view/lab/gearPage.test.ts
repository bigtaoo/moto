// G11: the gear store's page has one thing to press at a time, and the numbers on it are the rules' own.
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { loadWords } from '../../i18n/lab';
import { type Piece, pack } from '../../lab/gear/piece';
import * as R from '../../lab/gear/rules';
import { storeOf, wornOf } from '../../lab/gear/store';
import { LEVELS, LEVELS_WAS, SETS, SLOTS, TOP_LEVEL } from '../../lab/gear/table';
import { parseSave, type Save } from '../../meta';
import { VEHICLES } from '../../sim/ladder';

vi.mock('../inTurn', () => import('../patch.fake'));
vi.mock('../patchParts', () => import('../patch.fake'));
vi.mock('../subpage', () => ({ openPage: () => ({}) }));

const { bagHtml, barHtml, benchHtml, goal, parts, railHtml, shown } = await import('./gearPage');
const { hang, makeCharm, MOUNTS } = await import('./gearCharm');

const piece = (slot: number, q = 0, set = 0, lines: number[] = []): Piece => ({ slot, q, set, lines, washes: 0 });

/** A save with these worn, these in the bag and these levels. */
function make(worn: Piece[], bag: Piece[] = [], cash = 1e6, lv = [0, 0, 0, 0, 0, 0]): Save {
  const on = SLOTS.map((_, i) => {
    const p = worn.find((x) => x.slot === i);
    return p ? pack(p) : null;
  });
  return parseSave(
    JSON.stringify({
      v: 7,
      races: 60,
      cash,
      lab: { gear: { worn: on, bag: bag.map((p) => pack(p)), lv, top: TOP_LEVEL } },
    }),
  );
}
const page = (s: Save, at: R.At): string => barHtml(s) + railHtml(s, at) + benchHtml(s, at) + bagHtml(s, at);
const count = (html: string, bit: string): number => html.split(bit).length - 1;
const GREEN = 'class="primary';

describe('the gear store’s page', () => {
  beforeAll(async () => {
    await loadWords('gear', 'en');
  });

  it('has one green button, whatever there is to do', () => {
    const helmet = piece(0, 1);
    const three = [piece(2), piece(2), piece(2)];
    const cases: [Save, R.At, string][] = [
      [make([helmet], three), 'w0', 'Merge all'],
      [make([helmet], three), 'b0', 'Merge all'],
      [make([helmet], [piece(2, 1)]), 'w0', 'Wear the best'],
      [make([helmet]), 'w0', 'Upgrade'],
      [make([helmet], [], 0), 'w0', 'Upgrade'],
      [make([helmet], [piece(0, 0)]), 'b0', 'Wear it'],
      [make([helmet], [], 1e9, [TOP_LEVEL, 0, 0, 0, 0, 0]), 'w0', 'Top level'],
    ];
    for (const [s, at, words] of cases) {
      const html = page(s, at);
      expect(count(html, GREEN), words).toBe(1);
      expect(html.slice(html.indexOf(GREEN)), words).toContain(words);
    }
    // an empty place with nothing in the store: nothing to press but the places
    expect(count(page(make([]), 'w0'), GREEN)).toBe(0);
  });

  it('draws the merge as three of the same and the better one', () => {
    const s = make([], [piece(3, 2), piece(3, 2), piece(3, 2)]);
    const html = barHtml(s);
    expect(count(html, 'gtile q2')).toBe(3);
    expect(count(html, 'gtile q3')).toBe(1);
    expect(html).toContain('×1<');
    expect(goal(storeOf(s))).toBe('merge');
    R.mergeAll(s);
    expect(goal(storeOf(s))).toBe('wear');
    R.wearBest(s);
    expect(goal(storeOf(s))).toBeNull();
    expect(barHtml(s)).toBe('');
  });

  it('prints the price the rules take, and what the level gives', () => {
    const s = make([piece(2, 4, 1, [0, 1])], [], 5e6, [0, 0, 7, 0, 0, 0]);
    const next = R.levelsAhead(s, 2, 1);
    const html = benchHtml(s, 'w2');
    expect(html).toContain(`$${next.cash.toLocaleString('en')}</small>`);
    expect(html).toContain('Slot level 7');
    expect(count(html, 'class="geroll"')).toBe(2);
    expect(html).toContain(`$${R.rollPrice(s, wornOf(storeOf(s))[2] as Piece).toLocaleString('en')}`);
    const cash = s.cash;
    R.enhance(s, 2, 1);
    expect(cash - s.cash).toBe(next.cash);
  });

  it('a slot kept past a cap that came down says it is at the top, and offers nothing (X05)', () => {
    const cls = LEVELS.findIndex((n, i) => n < LEVELS_WAS[i]);
    const s = make([piece(0, 1)], [], 1e9, [LEVELS_WAS[cls], 0, 0, 0, 0, 0]);
    s.reborn = cls;
    const html = benchHtml(s, 'w0');
    expect(html).toContain(`Slot level ${LEVELS_WAS[cls]}`);
    expect(html).toMatch(/<button class="primary geup" disabled>Top level[^<]+<\/button>/);
    expect(count(html, 'geup')).toBe(1);
    expect(html.replace(/<svg.*?<\/svg>/g, '')).not.toMatch(/data-n=|[-−]\d|NaN|undefined/);
  });

  it('says a worse piece is worse, in red', () => {
    const s = make([piece(0, 3)], [piece(0, 0)]);
    expect(benchHtml(s, 'b0')).toContain('class="down"');
    expect(benchHtml(s, 'w0')).not.toContain('class="down"');
  });

  it('marks the places with something better, and counts what waits', () => {
    const more = Array.from({ length: 44 }, (_, i) => piece(i % 6, 2, i % 5));
    const s = make([piece(0)], [piece(0, 1), ...more]);
    expect(count(railHtml(s, 'w0'), ' has"')).toBe(R.betters(storeOf(s)).length);
    const html = bagHtml(s, 'b0');
    expect(html).toContain('40/40');
    expect(html).toContain('5 waiting');
    expect(count(html, 'class="gepiece')).toBe(40);
    expect(bagHtml(make([]), 'w0')).toContain('empty');
  });

  it('writes numbers the way the race menu does', () => {
    expect(shown('attack', 125)).toBe('+12.5%');
    // one level of a common piece, so a tap is never for nothing (§3.3.212)
    expect(shown('attack', 20.1)).toBe('+2.01%');
    expect(shown('idle', 2)).toBe('+2');
    expect(shown('top', 1000)).toContain('+3.6 ');
    expect(parts({ attack: 5, defence: 5, cash: 3 }).map((x) => x.key)).toEqual(['both', 'cash']);
    expect(parts({ attack: 5, defence: 4 }).map((x) => x.key)).toEqual(['attack', 'defence']);
  });
});

describe('the set charm', () => {
  it('has a place on every ride, behind the seat and the rider’s back', () => {
    expect(MOUNTS).toHaveLength(VEHICLES.length);
    for (const m of MOUNTS) expect(m.at[2]).toBeLessThan(-0.35);
    for (const set of SETS) for (let i = 0; i < MOUNTS.length; i++) expect(makeCharm(set, i).children).toHaveLength(2);
  });

  it('is on the ride with four of a set worn, and not with three', () => {
    const hung = (n: number): number => {
      let got = 0;
      const lean = { add: () => got++ };
      const rv = { vehicle: 1, torso: { parent: { parent: lean } } };
      hang(rv as never, make(Array.from({ length: n }, (_, i) => piece(i, 0, 3))));
      return got;
    };
    expect([hung(3), hung(4), hung(6)]).toEqual([0, 1, 1]);
  });
});
