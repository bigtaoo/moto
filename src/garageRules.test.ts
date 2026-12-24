// §3.3.219: what the garage sells, at a dollar short and at the very dollar.
import { describe, expect, it } from 'vitest';
import { buyUpgrade, chooseRide, pickDiv, rideState, upgradePrice, type UpKey } from './garageRules';
import { parseSave, type Save } from './meta';

const make = (more: object = {}): Save => parseSave(JSON.stringify({ v: 7, races: 20, cash: 0, ...more }));
/** `act` is turned down, and nothing at all in the save has moved. */
function refused(s: Save, act: () => boolean): void {
  const was = JSON.stringify(s);
  expect(act()).toBe(false);
  expect(JSON.stringify(s)).toBe(was);
}

describe('a tune-up', () => {
  it.each<[UpKey, number, number]>([
    ['top', 0, 250],
    ['steer', 0, 250],
    ['hp', 0, 250],
    ['top', 2, 813],
    ['hp', 2, 813],
  ])('%s in class %i is not sold a dollar short, and is for the whole of the cash', (k, reborn, cost) => {
    const s = make({ reborn });
    expect(upgradePrice(s, k)).toBe(cost);
    s.cash = cost - 1;
    refused(s, () => buyUpgrade(s, k));
    s.cash = cost;
    expect(buyUpgrade(s, k)).toBe(true);
    expect(s.cash).toBe(0);
    expect(s.up[k]).toBe(1);
  });

  it('is not sold past the season’s cap, whatever there is to pay with', () => {
    const s = make({ cash: 1e9 });
    for (let i = 0; i < 50 && buyUpgrade(s, 'hp'); i++);
    expect(s.up.hp).toBe(1);
    refused(s, () => buyUpgrade(s, 'hp'));
  });
});

describe('a ride', () => {
  it('is not sold a dollar short, and is for the whole of the cash', () => {
    const s = make({ div: 4, reach: 4, tier: 2 });
    const cost = 3500;
    expect(rideState(s, 1)).toBe('buy');
    s.cash = cost - 1;
    refused(s, () => chooseRide(s, 1));
    s.cash = cost;
    expect(chooseRide(s, 1)).toBe(true);
    expect(s.cash).toBe(0);
    expect(s.garage).toMatchObject({ cur: 1 });
    expect(s.garage.owned).toContain(1);
  });

  it('not reached yet is not sold at all', () => {
    const s = make({ cash: 1e9 });
    expect(rideState(s, 3)).toBe('locked');
    refused(s, () => chooseRide(s, 3));
  });
});

describe('a division', () => {
  it('not reached, or picked half way through a cup, changes nothing', () => {
    const s = make({ div: 1, reach: 1 });
    refused(s, () => pickDiv(s, 2));
    refused(s, () => pickDiv(s, -1));
    s.cup.race = 1;
    refused(s, () => pickDiv(s, 0));
  });
});
