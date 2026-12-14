import { describe, it, expect } from 'vitest';
import { ENVS } from './env';
import { NOON_LIGHT, TIMES, lit, raceEnv, timeFor } from './daytime';
import { CUP_RACES, FIRST_CUP } from '../cup';

const ZONES = Object.keys(ENVS) as (keyof typeof ENVS)[];

describe('times of day (T09, §3.3.125)', () => {
  it('gives every zone three or four times, its own look first', () => {
    for (const z of ZONES) {
      expect(TIMES[z].length).toBeGreaterThanOrEqual(3);
      expect(TIMES[z].length).toBeLessThanOrEqual(4);
      expect(new Set(TIMES[z]).size).toBe(TIMES[z].length);
    }
    expect(TIMES.meadow[0]).toBe('noon');
    expect(TIMES.dusk[0]).toBe('dusk');
  });

  it('keeps the night out of the rookie cup and puts it in every full cup', () => {
    for (const z of ZONES) {
      for (let r = 0; r < FIRST_CUP; r++) if (z !== 'dusk') expect(timeFor(z, r, 1)).not.toBe('night');
      const cup = Array.from({ length: CUP_RACES }, (_, r) => timeFor(z, r, 1));
      expect(cup).toContain('night');
    }
  });

  it('picks the same time for the same race every time, by seed outside a cup', () => {
    for (const seed of [1, 2, 3, 77, 99991]) {
      expect(timeFor('autumn', -1, seed)).toBe(timeFor('autumn', -1, seed));
      expect(TIMES.autumn).toContain(timeFor('autumn', -1, seed));
    }
    expect(new Set([1, 2, 3, 4].map((s) => timeFor('snow', -1, s))).size).toBe(4);
  });

  it('hands back one Env per zone and time, so the sky is built once', () => {
    expect(lit('desert', 'dusk')).toBe(lit('desert', 'dusk'));
    expect(raceEnv('desert', 2, 5)).toBe(lit('desert', 'dusk'));
  });

  it("leaves the zone's own time as the zone always looked", () => {
    const noon = lit('meadow', 'noon');
    const { time, light, weather, ...rest } = noon;
    expect(time).toBe('noon');
    expect(light).toEqual(NOON_LIGHT);
    // T09 (3.3.128): all but what flies in it, which the meadow's clear day now has (weatherAt)
    const { weather: _w, ...zone } = ENVS.meadow;
    expect(rest).toEqual(zone);
    expect(weather).toBe('fluff');
    expect(noon.day).toBeUndefined();
  });

  it('darkens the night, closes its fog in, and keeps the day to lend a studio', () => {
    for (const z of ZONES) {
      const n = lit(z, 'night');
      const lum = (c: number) => ((c >> 16) & 255) + ((c >> 8) & 255) + (c & 255);
      expect(lum(n.sky)).toBeLessThan(lum(ENVS[z].sky) / 2);
      expect(n.fogFar).toBeLessThan(ENVS[z].fogFar);
      expect(n.day).toEqual(ENVS[z]);
      expect(n.day).not.toBe(ENVS[z]);
    }
  });
});
