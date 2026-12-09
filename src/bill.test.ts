import { describe, expect, it } from 'vitest';
import { billLines, highlights, rollAt, ROLL_MS } from './bill';
import type { RaceResult } from './view/results';

// S09: the closed bill is the prize, the two biggest earners and the total; the total counts up.

const race = (o: Partial<Record<string, unknown>> = {}): RaceResult =>
  ({
    prize: 500,
    koBonus: 0,
    shoves: 0,
    shoveBonus: 0,
    grudgeKos: 0,
    grudgeBonus: 0,
    fines: 0,
    earned: 500,
    doubled: false,
    feud: { out: { cash: 0 } },
    daily: { firstWin: 0 },
    ...o,
  }) as unknown as RaceResult;

describe('the bill', () => {
  it('always has the prize and the KOs, and the rest only when the race had any', () => {
    expect(billLines(race()).map((l) => l.key)).toEqual(['prize', 'kos']);
    const all = billLines(
      race({
        koBonus: 80,
        shoves: 2,
        shoveBonus: 40,
        grudgeKos: 1,
        grudgeBonus: 60,
        fines: 30,
        feud: { out: { cash: 200 } },
        doubled: true,
        earned: 1700,
        daily: { firstWin: 100 },
      }),
    );
    expect(all.map((l) => [l.key, l.pay])).toEqual([
      ['prize', 500],
      ['kos', 80],
      ['shoves', 40],
      ['grudgeKos', 60],
      ['fines', -30],
      ['bounty', 200],
      ['adBonus', 850],
      ['firstWin', 100],
    ]);
  });

  it('shows the prize and the two biggest earners, in the bill order, never a fine', () => {
    const lines = billLines(
      race({ koBonus: 80, shoves: 1, shoveBonus: 20, grudgeKos: 1, grudgeBonus: 90, fines: 300 }),
    );
    expect(highlights(lines).map((l) => l.key)).toEqual(['prize', 'kos', 'grudgeKos']);
    expect(highlights(lines, 1).map((l) => l.key)).toEqual(['prize', 'grudgeKos']);
    // a race that paid nothing but the prize shows the prize alone, not "KOs $0"
    expect(highlights(billLines(race())).map((l) => l.key)).toEqual(['prize']);
  });

  it('counts the total up, fast and then settling, and lands on it exactly', () => {
    expect(rollAt(0, 1000, 0)).toBe(0);
    expect(rollAt(0, 1000, -50)).toBe(0);
    const half = rollAt(0, 1000, ROLL_MS / 2);
    expect(half).toBeGreaterThan(500); // ease-out: past halfway at half time
    expect(rollAt(0, 1000, ROLL_MS * 0.9)).toBeGreaterThan(half);
    expect(rollAt(0, 1000, ROLL_MS)).toBe(1000);
    expect(rollAt(400, 800, ROLL_MS * 5)).toBe(800);
    expect(rollAt(400, 800, 1, 0)).toBe(800);
  });
});
