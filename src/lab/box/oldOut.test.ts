// §3.3.266: the web's players came with a crate on the bench, opened and nothing taken. X05 put fewer cards in a
// crate (40 to 25 in a safe), and the bench used to be cut to the new numbers as the save was read.
import { describe, expect, it, vi } from 'vitest';
import { parseSave, type Save } from '../../meta';
import { BOX_KINDS, type BoxKind } from '../core/state';

vi.mock('../../funnel', () => ({ event: () => {} }));
const { bayOf } = await import('./bay');
const { CARDS, CARDS_WAS } = await import('./table');

const read = (kind: BoxKind, n: number): Save =>
  parseSave(
    JSON.stringify({
      v: 7,
      races: 300,
      lab: {
        box: {
          seed: 7,
          no: 60,
          have: { [kind]: 1 },
          out: {
            kind,
            things: [
              { is: 'cards', cash: 0, data: 0, id: 'r0', n },
              { is: 'cash', cash: 500, data: 0 },
              { is: 'data', cash: 0, data: 30 },
            ],
          },
        },
      },
    }),
  );
const cards = (s: Save): number | undefined => bayOf(s).out?.things[0].n;

describe('a crate opened before there were fewer cards in one', () => {
  // one more each: the last layer of the business line
  it.each([
    ['paper', 7],
    ['iron', 16],
    ['safe', 41],
  ] as const)('%s: all %i cards are still there, after a store too', (kind, n) => {
    const s = read(kind, n);
    expect(cards(s)).toBe(n);
    expect(cards(parseSave(JSON.stringify(s)))).toBe(n);
  });

  it.each(BOX_KINDS)('%s: no more than any version ever put in', (kind) => {
    expect(cards(read(kind, 9999))).toBe(Math.max(CARDS[kind], CARDS_WAS[kind]) + 1);
  });
});
