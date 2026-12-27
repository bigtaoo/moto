// §3.3.262: the garage's buttons are made in the garage's own chunk: a purchase redraws the garage it was made in,
// and the achievements it wins reach the card the garage was opened from.
import { describe, expect, it, vi } from 'vitest';
import { parseSave } from '../meta';
import { VEHICLES } from '../sim/ladder';
import type { GarageActions } from './garage';
import type { Garage } from './garageScreen';
import type { Unlocked } from '../rewards';

vi.mock('../funnel', () => ({ event: () => undefined, setScreen: () => undefined }));
vi.mock('../telemetry', () => ({ bought: () => undefined }));
vi.mock('./icons', () => ({ icon: () => '' }));

const { openGarage } = await import('./garageShow');

describe('the garage over the card that asked for it', () => {
  it('buys, redraws itself, tells the card what was won, and hands the card back', () => {
    const save = parseSave(null);
    save.cash = 1_000_000;
    save.div = 4;
    save.tier = 2;
    let acts!: GarageActions;
    const g = { show: vi.fn((_s: unknown, a: GarageActions) => (acts = a)), redraw: vi.fn(), hide: vi.fn() };
    const won: Unlocked[] = [];
    const back = vi.fn();
    const licence = vi.fn();
    openGarage(g as unknown as Garage, save, (u) => void won.push(...u), licence, back, 'title', 'title');
    expect([acts.next, acts.licence]).toEqual([false, licence]);

    acts.buy('hp');
    expect([save.up.hp, g.redraw.mock.calls.length]).toEqual([1, 1]);
    VEHICLES.forEach((_, i) => acts.ride(i));
    expect(save.garage.owned.length).toBeGreaterThan(1);
    expect(won.length).toBeGreaterThan(0);
    expect(won.every((a) => save.ach.includes(a.id))).toBe(true);

    acts.close();
    expect([g.hide.mock.calls.length, back.mock.calls.length]).toEqual([1, 1]);
  });
});
