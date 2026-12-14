// T08 (§3.3.124): what the recorded sound weighs, and that every file is accounted for. The bundle budget
// (scripts/checkBundle.mjs) counts JavaScript only; this is the audio's. Before T08 public/audio held 31
// mp3s, 267 kB; T08's own recordings (an engine per ride, the dummy's other takes) may add at most 200 kB.

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LATE, SFX } from './audioFiles';

const DIR = join(__dirname, '../../public/audio');
const ALL_KB = 520;
const T08_KB = 200;
const T08 = ['eng_scooter', 'eng_cart', 'eng_chair', 'eng_mobility', 'eng_rocket', 'eng_tub', ...LATE];
const BED_FILES = [...T08.slice(0, 6), 'eng_fire', 'eng_jet', 'wind', 'rattle', 'casters'];

const mp3s = readdirSync(DIR).filter((f) => f.endsWith('.mp3'));
const kb = (names: readonly string[]) => names.reduce((n, f) => n + statSync(join(DIR, f)).size, 0) / 1024;

describe('the recorded sound', () => {
  it(`weighs at most ${ALL_KB} kB in all, and T08's recordings at most ${T08_KB} kB`, () => {
    expect(kb(mp3s)).toBeLessThanOrEqual(ALL_KB);
    expect(kb(T08.map((n) => `${n}.mp3`))).toBeLessThanOrEqual(T08_KB);
  });

  it('has a file for every name the game asks for, and no file it never asks for', () => {
    const asked = new Set([...SFX, ...LATE, ...BED_FILES].map((n) => `${n}.mp3`));
    expect(mp3s.filter((f) => !asked.has(f))).toEqual([]);
    expect([...asked].filter((f) => !mp3s.includes(f))).toEqual([]);
  });

  it('credits every file in CREDITS.txt', () => {
    // "thunk1-3" credits thunk1, thunk2 and thunk3
    const text = readFileSync(join(DIR, 'CREDITS.txt'), 'utf8').replace(
      /([a-z_]+)(\d)-(\d)/g,
      (_, n: string, a: string, b: string) =>
        Array.from({ length: +b - +a + 1 }, (_x, i) => `${n}${+a + i}`).join(', '),
    );
    const named = new Set(text.match(/[a-z_]+\d*/g));
    expect(mp3s.map((f) => f.slice(0, -4)).filter((n) => !named.has(n))).toEqual([]);
  });
});
