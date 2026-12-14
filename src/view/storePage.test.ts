import { describe, expect, it } from 'vitest';

// §3.3.135: the store lists what can still be bought first, what is owned after, each group in PRODUCTS order.

const { shelfOrder } = await import('./storePage');
const { parseSave } = await import('../meta');

const ALL = { no_ads: '$2.99', starter_pack: '$4.99', cash_pack_small: '$0.99' };

describe('store shelf order', () => {
  it('keeps the catalog order while nothing is owned, and leaves out what is not priced', () => {
    const s = parseSave(null);
    expect(shelfOrder(s, ALL)).toEqual(['no_ads', 'starter_pack', 'cash_pack_small']);
    expect(shelfOrder(s, { cash_pack_small: '$0.99', no_ads: '$2.99' })).toEqual(['no_ads', 'cash_pack_small']);
  });

  it('moves what is owned below what can still be bought; the pack is never owned', () => {
    const s = parseSave(null);
    s.mon.starter = true;
    expect(shelfOrder(s, ALL)).toEqual(['no_ads', 'cash_pack_small', 'starter_pack']);
    s.mon.noAds = true;
    expect(shelfOrder(s, ALL)).toEqual(['cash_pack_small', 'no_ads', 'starter_pack']);
  });
});
