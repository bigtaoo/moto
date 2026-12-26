// P02: the store's words (store/<lang>/, what goes into the console's text boxes) against the game: every number
// in them, every key, and the names a player will read again once inside. Change a table in the game and the
// sentence that counts it goes red here, in every language it is written in.
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CODES as LANGS, loadLang, t } from '../src/i18n';
import { loadLate, tl } from '../src/i18n/late';
import type { Gear } from '../src/i18n/talk.en';
import { SHELLS } from '../src/lab/core/registry';
import { ROSTER, RACE_LEN, ROOKIE, TIME_CAP_S, WEAPON } from '../src/sim/config';
import { DIVISIONS, PROMOTE, RIVAL_SPEED, TIERS, VEHICLES } from '../src/sim/ladder';
import { NEW_ROADS } from '../src/sim/roads';
import { CODES as KEYS } from '../src/view/input';

const store = (p: string) => new URL(`../store/${p}`, import.meta.url);
const src = (p: string) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');
const read = (lang: string, name: string) =>
  readFileSync(store(`${lang}/${name}.txt`), 'utf8')
    .replace(/\r\n/g, '\n')
    .trimEnd();
const FILES = ['controls', 'description', 'name', 'short_description'];
const ARMS = import.meta.glob<Gear>('../src/i18n/talk.*.ts', {
  import: 'GEAR',
  eager: true,
});

/** Longest short description the console takes. */
const SHORT = 120;
/** What a full race is said to take, in minutes. */
const MINUTES = [2, 3];

/** A Latin letter or word on its own: a key's name, in whatever script the line around it is. */
const alone = (s: string) =>
  [...s.matchAll(/(?<![\p{Script=Latin}\p{M}])[A-Z](?![\p{Script=Latin}\p{M}])/gu)].map((m) => m[0]);
const sorted = <T>(a: Iterable<T>) => [...new Set(a)].sort();

describe('the store’s words', () => {
  it('are in every language the game is in, and no other', () => {
    const dirs = readdirSync(store(''), { withFileTypes: true }).filter(
      (d) => d.isDirectory() && /^[a-z]{2}$/.test(d.name),
    );
    expect(dirs.map((d) => d.name).sort()).toEqual([...LANGS].sort());
    for (const l of LANGS)
      expect(
        readdirSync(store(l))
          .map((f) => f.replace('.txt', ''))
          .sort(),
        l,
      ).toEqual(FILES);
  });

  it('say how long a full race is, and that the first are shorter', () => {
    for (const { len } of TIERS) {
      const s = (RACE_LEN * len) / RIVAL_SPEED;
      expect(s).toBeGreaterThan(MINUTES[0] * 60);
      expect(s).toBeLessThan(MINUTES[1] * 60);
    }
    expect(TIME_CAP_S).toBeGreaterThan(MINUTES[1] * 60);
    expect(ROOKIE.len[0]).toBeLessThan(0.5);
  });

  it('name the pad’s buttons as view/pad.ts reads them', () => {
    const pad = src('view/pad.ts');
    for (const line of ['if (edge(0)) c.attack', 'padCharge = on(0)', 'if (edge(1)) c.taunt', 'if (edge(9)) c.onPause'])
      expect(pad).toContain(line);
    expect(pad).toContain('padBrake = on(2) || on(6) || on(7)');
  });

  for (const lang of LANGS)
    describe(lang, () => {
      const about = read(lang, 'description');
      const controls = read(lang, 'controls').split('\n');
      const has = (text: string, name: string) =>
        expect(text.toLocaleLowerCase(lang)).toContain(name.toLocaleLowerCase(lang));

      it('the name, and a short line that fits', () => {
        expect(read(lang, 'name')).toBe('Dummy Brawl');
        const short = read(lang, 'short_description');
        expect(short).not.toContain('\n');
        expect(short.length).toBeGreaterThan(20);
        expect(short.length).toBeLessThanOrEqual(SHORT);
      });

      it('every number is the game’s', () => {
        const departments = SHELLS.filter((s) => s.id !== 'core' && s.id !== 'lobby').length;
        expect([...about.matchAll(/\d+/g)].map((m) => Number(m[0]))).toEqual([
          ROSTER.length + 1,
          VEHICLES.length,
          DIVISIONS.length + NEW_ROADS.length,
          Object.keys(WEAPON).length,
          DIVISIONS.length,
          TIERS.length,
          PROMOTE,
          departments,
          ...MINUTES,
        ]);
        expect(controls.join('').match(/\d/)).toBeNull();
      });

      it('the names are the ones in the game', async () => {
        await loadLang(lang);
        await loadLate(lang);
        expect(about.split('\n')[0]).toBe(t('tagline'));
        has(about, t('lab').replace(/\.$/, ''));
        for (const ride of [t('ride1'), t('ride2'), tl('ride8'), tl('ride10')]) has(about, ride);
        const arms = ARMS[`../src/i18n/talk.${lang}.ts`].weapon;
        for (const arm of [tl('carryPan'), arms.chicken[0], arms.sign[0]]) has(about, arm);
        for (const button of ['brake', 'taunt'] as const) expect(controls[0]).toContain(t(button));
        // Russian calls it out as a cheer ("ВОТ ЭТО УДАР!"), which names nothing
        if (lang !== 'ru') for (const line of controls) has(line, t('haymaker').replace(/[¡!！\s]+$|^¡/g, ''));
      });

      it('the keys are the ones the game reads', () => {
        expect(controls).toHaveLength(4);
        const letters = Object.keys(KEYS).flatMap((k) => /^Key(.)$/.exec(k)?.[1] ?? []);
        expect(sorted(alone(controls[1]))).toEqual(sorted(letters));
        expect(sorted(alone(controls[3]))).toEqual(['A', 'B', 'X']);
        expect(controls[3]).toContain('Start');
        expect(alone(controls[0] + controls[2])).toEqual([]);
      });

      it('no emoji, and nobody else’s game', () => {
        for (const f of FILES) {
          expect(read(lang, f)).not.toMatch(/\p{Extended_Pictographic}/u);
          expect(read(lang, f)).not.toMatch(/road\s*rash|smash\s*speed/i);
        }
      });
    });
});

describe('the store’s pictures', () => {
  it('are nine, of the sizes the console asks for, and all in the README', () => {
    const files = readdirSync(store('screenshots')).filter((f) => f.endsWith('.png'));
    const readme = readFileSync(store('README.md'), 'utf8');
    expect(files.filter((f) => f.startsWith('landscape'))).toHaveLength(5);
    expect(files.filter((f) => f.startsWith('portrait'))).toHaveLength(4);
    for (const f of files) {
      const png = readFileSync(store(`screenshots/${f}`));
      const size = [png.readUInt32BE(16), png.readUInt32BE(20)];
      expect(size, f).toEqual(f.startsWith('landscape') ? [1920, 1080] : [1080, 1920]);
      expect(f).toContain(size.join('x'));
      expect(readme, f).toContain(`\`${f.replace(/_\d+x\d+\.png$/, '')}\``);
    }
  });
});
