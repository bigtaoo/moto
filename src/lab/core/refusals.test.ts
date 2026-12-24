// §3.3.219: a department that says no has touched nothing: the whole save is compared, not the cash alone.
import { describe, expect, it, vi } from 'vitest';
import { gameNow } from '../../clock';
import { parseSave, type Save } from '../../meta';
import { coreOf } from './state';

const events = vi.hoisted(() => [] as string[]);
vi.mock('../../funnel', () => ({ event: (n: string) => events.push(n) }));

const gear = await import('../gear/rules');
const { storeOf } = await import('../gear/store');
const { pack } = await import('../gear/piece');
const { MATE, SETTLED } = await import('../crew/table');
const crew = await import('../crew/rules');
const { crewOf } = await import('../crew/record');
const board = await import('../sponsor/board');

const make = (cash: number, lab: object = {}): Save => {
  const s = parseSave(JSON.stringify({ v: 7, races: 80, cash, lab: { core: { played: 0 }, ...lab } }));
  // whoever reads the lab's own record first writes the fields it has none of yet, and that is not a refusal's doing
  coreOf(s);
  return s;
};
/** `act` is turned down: no event, and the save reads as it did to the letter. */
function refused(s: Save, act: () => boolean): void {
  const was = JSON.stringify(s);
  events.length = 0;
  expect(act()).toBe(false);
  expect(JSON.parse(JSON.stringify(s))).toEqual(JSON.parse(was));
  expect(events).toEqual([]);
}

describe('the gear store', () => {
  const dressed = (cash: number): Save => {
    const s = make(cash);
    const g = storeOf(s);
    g.worn[0] = pack({ slot: 0, q: 2, set: 0, lines: [1, 2], washes: 0 });
    return s;
  };

  it('sells no level for an empty slot, past the class, nor a dollar short', () => {
    const s = dressed(1e9);
    refused(s, () => gear.enhance(s, 1));
    storeOf(s).lv[0] = gear.topLevel(s);
    refused(s, () => gear.enhance(s, 0));
    const poor = dressed(gear.levelsAhead(dressed(0), 0, 10).cash - 1);
    refused(poor, () => gear.enhance(poor, 0, 10));
    poor.cash++;
    expect(gear.enhance(poor, 0, 10)).toBe(true);
    expect(poor.cash).toBe(0);
  });

  it('rolls no line that is not there, nor a dollar short', () => {
    const s = dressed(1e9);
    refused(s, () => gear.reroll(s, 'w1', 0));
    refused(s, () => gear.reroll(s, 'w0', 2));
    const p = gear.pieceAt(storeOf(s), 'w0');
    if (!p) throw new Error('nothing worn');
    s.cash = gear.rollPrice(s, p) - 1;
    refused(s, () => gear.reroll(s, 'w0', 0));
    s.cash++;
    expect(gear.reroll(s, 'w0', 0)).toBe(true);
    expect(s.cash).toBe(0);
  });
});

describe('the crew', () => {
  const met = (cash: number): Save => {
    const s = make(cash, { crew: { feuds: [0, SETTLED, 0, 0, 0, 0, 0, 0] } });
    crewOf(s);
    return s;
  };

  it('signs nobody without three scores settled, nor a dollar short, nor twice', () => {
    const s = met(1e9);
    refused(s, () => crew.sign(s, 2));
    refused(s, () => crew.sign(s, MATE));
    s.cash = crew.signCost(s) - 1;
    refused(s, () => crew.sign(s, 1));
    s.cash++;
    expect(crew.sign(s, 1)).toBe(true);
    expect(s.cash).toBe(0);
    s.cash = 1e9;
    refused(s, () => crew.sign(s, 1));
  });

  it('gives no post to a stranger, nor support to Mate', () => {
    const s = met(0);
    refused(s, () => crew.assign(s, 2, 'wing'));
    refused(s, () => crew.assign(s, MATE, 'sup0'));
    refused(s, () => crew.assign(s, MATE, null));
  });

  it('sells no star short of its cards or its cash, nor to a stranger', () => {
    const s = met(1e9);
    expect(crew.sign(s, 1)).toBe(true);
    refused(s, () => crew.raise(s, 2));
    const id = Object.keys(crew.starCost(s, 1, 2).cards ?? {})[0] as `r${number}`;
    const need = crew.starCost(s, 1, 2).cards?.[id] ?? 0;
    const cards = coreOf(s).cards as Record<string, number>;
    cards[id] = need - 1;
    refused(s, () => crew.raise(s, 1));
    cards[id] = need;
    s.cash = (crew.starCost(s, 1, 2).cash ?? 0) - 1;
    refused(s, () => crew.raise(s, 1));
    s.cash++;
    expect(crew.raise(s, 1)).toBe(true);
    expect(s.cash).toBe(0);
  });
});

describe('the sponsors', () => {
  it('swap no contract that is not on the board, nor a dollar short', () => {
    const s = make(1e9);
    const now = gameNow();
    const b = board.boardAt(s, now);
    board.putBoard(s, b);
    const has = b.deals[0].k;
    refused(s, () => board.swap(s, now, 'none' as typeof has));
    refused(s, () => board.swap(s, now, 'none' as typeof has, true));
    s.cash = board.swapCost(s, b) - 1;
    refused(s, () => board.swap(s, now, has));
    s.cash++;
    expect(board.swap(s, now, has)).toBe(true);
    expect(s.cash).toBe(0);
  });
});
