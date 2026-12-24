// §3.3.206: which card ids there are. One rule for the ledger, the test bay and the flea market.
import { describe, expect, it } from 'vitest';
import { parseSave } from '../../meta';
import { WEAPON } from '../../sim/config';
import { VEHICLES } from '../../sim/ladder';
import { CREW } from '../crew/table';
import { isCard } from './cards';
import { coreOf } from './state';

const all = (k: string, n: number): string[] => Array.from({ length: n }, (_, i) => `${k}${i}`);
const REAL = [...all('r', VEHICLES.length), ...all('w', Object.keys(WEAPON).length), ...all('m', CREW.length)];

describe('a card id', () => {
  it('is that of every ride, weapon and mate there is, two digits or one', () => {
    expect(REAL.filter((id) => !isCard(id))).toEqual([]);
    for (const id of ['w10', 'w11', 'r10']) expect(REAL).toContain(id);
  });

  it('is nothing else', () => {
    const past = [`r${VEHICLES.length}`, `w${Object.keys(WEAPON).length}`, `m${CREW.length}`];
    for (const v of [
      ...past,
      'r99',
      'r00',
      'r01',
      'r-1',
      'r1.5',
      'r',
      '',
      'x1',
      'r1 ',
      'R1',
      '__proto__',
      1,
      null,
      undefined,
      {},
    ])
      expect(isCard(v)).toBe(false);
  });

  it('decides what the ledger reads back', () => {
    const cards = { ...Object.fromEntries(REAL.map((id) => [id, 2])), r99: 5, w01: 5, m12: 5, r2: 1e12, w3: 'x' };
    const s = parseSave(JSON.stringify({ v: 7, lab: { core: { cards } } }));
    expect(Object.keys(coreOf(s).cards).sort()).toEqual(REAL.filter((id) => id !== 'r2' && id !== 'w3').sort());
  });
});
