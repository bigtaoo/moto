import { describe, expect, it } from 'vitest';

// §3.3.135: the store lists what can still be bought first, what is owned after, each group in PRODUCTS order.

const { shelfOrder } = await import('./storePage');
const { parseSave } = await import('../meta');

const ALL = {
  no_ads: '$2.99',
  starter_pack: '$4.99',
  cash_pack_small: '$0.99',
  cash_pack_medium: '$2.99',
  cash_pack_large: '$7.99',
};
const PACKS = ['cash_pack_small', 'cash_pack_medium', 'cash_pack_large'];

describe('store shelf order', () => {
  it('keeps the catalog order while nothing is owned, and leaves out what is not priced', () => {
    const s = parseSave(null);
    expect(shelfOrder(s, ALL)).toEqual(['no_ads', 'starter_pack', ...PACKS]);
    expect(shelfOrder(s, { cash_pack_small: '$0.99', no_ads: '$2.99' })).toEqual(['no_ads', 'cash_pack_small']);
  });

  it('shows no bigger pack before the console has it (P08)', () => {
    const { cash_pack_medium: _m, cash_pack_large: _l, ...now } = ALL;
    expect(shelfOrder(parseSave(null), now)).toEqual(['no_ads', 'starter_pack', 'cash_pack_small']);
  });

  it('moves what is owned below what can still be bought; a pack is never owned', () => {
    const s = parseSave(null);
    s.mon.starter = true;
    expect(shelfOrder(s, ALL)).toEqual(['no_ads', ...PACKS, 'starter_pack']);
    s.mon.noAds = true;
    expect(shelfOrder(s, ALL)).toEqual([...PACKS, 'no_ads', 'starter_pack']);
  });
});
