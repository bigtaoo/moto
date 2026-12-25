// P01: public/playgama-bridge-config.json names every ad placement, product and leaderboard the game asks the
// Bridge for, and nothing else. The names are read out of the code that uses them -- the caps' tables
// (src/adSlots.ts, src/adCap.ts), `PRODUCTS`, `BOARDS`, and the names written straight into the calls -- so
// there is no second list to keep here. A call that hands on a name this test cannot read fails it too.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import config from '../public/playgama-bridge-config.json';
import { DOUBLE_CAP, LAB_AD_CAP } from './adCap';
import { CAP } from './adSlots';
import { BOARDS } from './platform';
import { PRODUCTS } from './platformPay';

const FILES = readdirSync(__dirname, { recursive: true, encoding: 'utf8' })
  .map((f) => f.replace(/\\/g, '/'))
  .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'))
  .map((f) => ({ f, text: readFileSync(join(__dirname, f), 'utf8') }));

/** The first argument of every call `name(` makes: the names written out, and the files that pass anything else. */
function firstArgs(name: RegExp, files = FILES): { ids: string[]; other: string[] } {
  const ids = new Set<string>();
  const other = new Set<string>();
  const call = new RegExp(`${name.source}\\(\\s*(?:(['"])(\\w+)\\1\\s*[,)]|(?!\\)))`, 'g');
  for (const { f, text } of files)
    for (const m of text.matchAll(call)) {
      if (m[2]) ids.add(m[2]);
      else other.add(f);
    }
  return { ids: [...ids], other: [...other].sort() };
}

const REWARDED = firstArgs(/\bshowRewarded/);
/** The race's `nextRace(placement)`, and `next` of what the side races are given (src/sideRaces.ts `SideCtx`). */
const BREAKS = firstArgs(/(?:\bnextRace|\.next)/);
const CAPPED = Object.keys({ ...CAP, ...DOUBLE_CAP, ...LAB_AD_CAP });

const sorted = (ids: readonly string[]) => [...ids].sort();
const names = (list: { id: string }[]) => sorted(list.map((x) => x.id));
const { interstitial, rewarded } = config.advertisement;

describe('the Bridge config against the code (P01)', () => {
  it('names the rewarded placements the code shows, and no other', () => {
    expect(names(rewarded.placements)).toEqual(sorted([...new Set([...CAPPED, ...REWARDED.ids])]));
  });

  it('names the interstitial placements the code asks for, and no other', () => {
    expect(names(interstitial.placements)).toEqual(sorted(BREAKS.ids));
  });

  it('names the products the store sells, and no other', () => {
    expect(names(config.payments)).toEqual(sorted(PRODUCTS));
  });

  it('names the leaderboards the code writes to, and no other', () => {
    expect(names(config.leaderboards)).toEqual(sorted(BOARDS));
  });

  it('falls back to a placement that is there', () => {
    expect(names(rewarded.placements)).toContain(rewarded.placementFallback);
    expect(names(interstitial.placements)).toContain(interstitial.placementFallback);
  });
});

describe('what the names are read from', () => {
  it('has no call whose placement it cannot read', () => {
    // the wrapper itself, and the two that show a slot of the caps' tables
    expect(REWARDED.other).toEqual(['adSlots.ts', 'bridgeApi.ts', 'platform.ts', 'view/lab/labAd.ts']);
    expect(BREAKS.other).toEqual([]);
    // `nextRace` is the one place that asks for an interstitial
    const asks = firstArgs(/\bplatform\.interstitial/);
    expect(asks).toEqual({ ids: [], other: ['app/director.ts'] });
  });

  it('has no slot in a cap table that nothing offers', () => {
    const tables = ['adSlots.ts', 'adCap.ts', 'telemetry.ts'];
    const rest = FILES.filter((x) => !tables.includes(x.f)).map((x) => x.text);
    expect(CAPPED.filter((id) => !rest.some((text) => text.includes(`'${id}'`)))).toEqual([]);
  });

  it('reads a name that is written out, and reports one that is not', () => {
    const at = (text: string) => firstArgs(/\bshow/, [{ f: 'a.ts', text }]);
    expect(at(`show('one'); show(\n  "two",\n  true)`)).toEqual({ ids: ['one', 'two'], other: [] });
    expect(at(`show(on ? 'one' : 'two')`)).toEqual({ ids: [], other: ['a.ts'] });
    expect(at(`show('one' + n)`)).toEqual({ ids: [], other: ['a.ts'] });
    expect(at(`show()`)).toEqual({ ids: [], other: [] });
  });
});
