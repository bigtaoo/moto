import { describe, expect, it } from 'vitest';
import { SIM_VERSION } from '../../src/sim/config';
import { readTable, tableVersion, versionOf } from './table';

describe('the probe table', () => {
  it('says which race rules it was measured with, and they are the ones the game has', () => {
    expect(versionOf('# npx tsx scripts/grow/measure.ts, SIM_VERSION 54')).toBe(54);
    expect(versionOf('cls\ttier\tdiv')).toBeNaN();
    expect(tableVersion()).toBe(SIM_VERSION);
  });

  it('still reads the rows under that line', () => {
    expect(readTable().length).toBeGreaterThan(600);
  });
});
