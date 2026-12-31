import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain scripts, no types
import { deal, part } from './parts.mjs';
// @ts-expect-error plain scripts, no types
import { RUNS } from './runs.mjs';

const all = Object.keys(RUNS);
const ci = readFileSync(fileURLToPath(new URL('../../.github/workflows/ci.yml', import.meta.url)), 'utf8');
/** One job of ci.yml: from its name to the next one's. */
const job = (name: string) =>
  new RegExp(`^ {2}${name}:\\r?\\n(?: {4,}.*\\r?\\n|\\r?\\n| {2}#.*\\r?\\n)*`, 'm').exec(ci)?.[0] ?? '';

describe('the smoke test, dealt out (§3.3.278)', () => {
  it('gives every run to exactly one part, however many parts there are', () => {
    for (let n = 1; n <= all.length; n++) {
      const hands = Array.from({ length: n }, (_, i) => part(all, `${i + 1}/${n}`) as string[]);
      expect(hands.flat().sort(), `${n} parts`).toEqual([...all].sort());
      expect(Math.min(...hands.map((h) => h.length)), `${n} parts, none empty`).toBeGreaterThan(0);
    }
  });

  it('deals a run nobody has timed too', () => {
    expect(deal([...all, 'brandNew'], 6).flat()).toContain('brandNew');
  });

  it('has no part outside the deal', () => {
    for (const asked of ['0/6', '7/6', '6', '', 'a/b', '1/0', `1/${all.length + 1}`])
      expect(part(all, asked)).toBeNull();
  });

  it('has CI ask for every part of as many as it starts', () => {
    const smoke = job('smoke');
    const parts = /^ +part: \[([\d, ]+)\]/m.exec(smoke)?.[1].split(',').map(Number) ?? [];
    expect(parts.length).toBeGreaterThan(1);
    expect(parts).toEqual(parts.map((_, i) => i + 1));
    expect(smoke).toContain('--part ${{ matrix.part }}/${{ strategy.job-total }}');
    expect(smoke).not.toMatch(/continue-on-error|^ {4}if:/m);
  });

  it('has nothing packed or deployed before every part and the check are green', () => {
    for (const name of ['pack', 'deploy-collector', 'deploy-web']) {
      const needs = /^ {4}needs: \[([^\]]+)\]/m.exec(job(name))?.[1].split(', ');
      expect(needs, name).toEqual(expect.arrayContaining(['check', 'smoke']));
      expect(job(name), name).not.toMatch(/always\(\)|failure\(\)|cancelled\(\)/);
    }
  });
});
