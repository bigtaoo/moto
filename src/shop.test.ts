import { describe, it, expect } from 'vitest';
import { settleRace, type RaceSummary } from './career';
import { parseSave } from './meta';
import {
  PAINTS,
  HATS,
  HAT_PRICE,
  PAINT_TIER,
  HAT_TIER,
  choosePaint,
  chooseHat,
  wearState,
  buyCarry,
  carryPrice,
} from './shop';
import { World } from './sim/world';
import * as C from './sim/config';

// The garage's paint, hats and the weapon carried into a race (src/shop.ts). In src/career.test.ts until
// §3.3.98.

/** One race as the career settles it: the player in `place`, the rivals filling the rest in id order. */
function summary(place: number): RaceSummary {
  const places = [place];
  let p = 1;
  for (let id = 1; id <= C.ROSTER.length; id++) {
    if (p === place) p++;
    places.push(p++);
  }
  const none = () => Array(C.ROSTER.length + 1).fill(0);
  return {
    place,
    kos: 0,
    grudgeKos: 0,
    shoves: 0,
    nearPay: 0,
    chainPay: 0,
    fines: 0,
    grudges: [],
    places,
    koPlayer: none(),
    koByPlayer: none(),
  };
}

describe('the shop', () => {
  it('sells paint once and a weapon per race, and starts that race with it', () => {
    const save = parseSave(null);
    expect(choosePaint(save, 1)).toBe(false); // nothing in the show purse
    // 3.3.79: the paint is priced in show money and the weapon in cash, and neither reaches the other's
    // purse -- a player with the race money for a paint job still cannot buy one
    save.cash = PAINTS[1].price + carryPrice(save, 'bat') + 10;
    expect(choosePaint(save, 1)).toBe(false);
    save.show = PAINTS[1].price;
    save.cash = carryPrice(save, 'bat') + 10;
    expect(choosePaint(save, 1)).toBe(true);
    expect(save.show).toBe(0);
    expect(save.paint).toEqual({ cur: 1, owned: [0, 1] });
    expect(choosePaint(save, 0)).toBe(true);
    expect(choosePaint(save, 1)).toBe(true);
    expect(buyCarry(save, 'bat')).toBe(true);
    expect(buyCarry(save, 'pan')).toBe(false); // one at a time
    expect(save.cash).toBe(10);
    const w = new World({ seed: 3, weapon: save.carry ?? undefined });
    expect(w.player.weapon).toBe('bat');
    expect(new World({ seed: 3 }).player.weapon).toBeNull();
    settleRace(save, summary(4));
    expect(save.carry).toBeNull();
    const back = parseSave(JSON.stringify({ ...save, carry: 'pan', paint: { cur: 9, owned: [1, 1, 199] } }));
    expect(back.carry).toBe('pan');
    expect(back.paint).toEqual({ cur: 0, owned: [0, 1] });
    expect(parseSave(JSON.stringify({ carry: 'toString' })).carry).toBeNull();
  });

  it('puts the dearest paints and hats on sale only in a later season, and keeps them once bought', () => {
    const save = parseSave(null);
    save.show = 1e6;
    const last = PAINTS.filter((p) => !p.reborn).length - 1; // the last one on sale (S13's are given)
    const hat = HATS.length - 1;
    expect(PAINT_TIER[last]).toBeGreaterThan(0);
    expect(wearState(save, 'paint', last)).toBe('locked');
    expect(choosePaint(save, last)).toBe(false);
    expect(chooseHat(save, hat)).toBe(false);
    expect(save.show).toBe(1e6);
    save.tier = HAT_TIER[hat];
    expect(chooseHat(save, hat)).toBe(true);
    expect(save.show).toBe(1e6 - HAT_PRICE[hat]);
    save.tier = PAINT_TIER[last];
    expect(choosePaint(save, last)).toBe(true);
    save.tier = 0; // an old save, or a new career: what is owned stays wearable
    expect(choosePaint(save, 0)).toBe(true);
    expect(wearState(save, 'paint', last)).toBe('owned');
    expect(choosePaint(save, last)).toBe(true);
  });

  it('gives each rebuild paint with its rebuild, for nothing, and never sells it before', () => {
    const save = parseSave(null);
    save.show = 1e6;
    save.tier = 2;
    const r1 = PAINTS.findIndex((p) => p.reborn === 1);
    expect(r1).toBeGreaterThan(0);
    expect(wearState(save, 'paint', r1)).toBe('locked');
    expect(choosePaint(save, r1)).toBe(false);
    save.reborn = 1;
    expect(wearState(save, 'paint', r1)).toBe('owned');
    expect(choosePaint(save, r1)).toBe(true);
    expect(save.show).toBe(1e6);
    expect(wearState(save, 'paint', r1 + 1)).toBe('locked');
  });
});
