// §3.3.210: what the lab's words call things. One name for the lab in each language, 档 for a class in Chinese (级 is a
// level), the riders' names in the player's own script, and lists set apart the way the language does it.
import { afterEach, describe, expect, it } from 'vitest';
import { CODES, type Lang, setLang } from '.';
import { className, listed, loadWords } from './lab';

type Words = Record<string, string>;
const labs = import.meta.glob<Words>('./lab/*/*.ts', { import: 'WORDS', eager: true });
const mains = import.meta.glob<Record<string, Words>>('./??.ts', { eager: true });
const rides = import.meta.glob<Record<string, Words>>('./late/*.gear.ts', { eager: true });
const main = (l: Lang): Words => mains[`./${l}.ts`][l.toUpperCase()];
/** The ride words; English is the table the others are typed after, under a name of its own. */
const ride = (l: Lang): Words => {
  const m = rides[`./late/${l}.gear.ts`];
  return m.NEW_GEAR ?? m.NEW_GEAR_EN;
};
const word = (dept: string, l: Lang): Words => labs[`./lab/${dept}/${l}.${dept}.ts`];
/** Every lab string of a language, as `dept.key: text`. */
const every = (l: Lang): string[] =>
  Object.entries(labs)
    .filter(([p]) => p.split('/')[3].startsWith(`${l}.`))
    .flatMap(([p, w]) => Object.entries(w).map(([k, s]) => `${p.split('/')[2]}.${k}: ${s}`));

describe('the lab’s name', () => {
  for (const l of CODES)
    it(`${l}: one name, on the title's button, the gear set and the season's reset`, () => {
      const name = main(l).lab;
      expect(word('gear', l).lab).toBe(name);
      expect(word('licence', l).labKeep.toLowerCase()).toContain(name.toLowerCase());
    });

  it('has no second name left in Chinese, Japanese or Russian', () => {
    expect(every('zh').filter((s) => /实验室|试验场/.test(s))).toEqual([]);
    expect(every('ja').filter((s) => /ラボ|試験場/.test(s))).toEqual([]);
    expect(every('ru').filter((s) => /лаборатор|полигон/i.test(s))).toEqual([]);
  });
});

describe('a class', () => {
  it('is a 档 in Chinese, on the licence and on a ride alike; 级 stays with levels', () => {
    expect([word('core', 'zh').class, word('core', 'zh').legend]).toEqual(['{c} 档', '传奇档']);
    expect(ride('zh').rideCls).toBe('{c} 档');
    expect(every('zh').filter((s) => /本级|级的上限/.test(s))).toEqual([]);
  });

  it('is the same word on a ride as on the licence', () => {
    for (const l of CODES) expect(ride(l).rideCls.toLowerCase(), l).toBe(word('core', l).class.toLowerCase());
    for (const l of CODES) expect(ride(l).rideTop, l).toBe(word('core', l).legend);
  });

  it('past SS shares its Chinese name with neither the third season nor a gear quality', () => {
    expect([main('zh').tier2, word('gear', 'zh').q4, word('core', 'zh').legend]).toEqual(['大师', '传说', '传奇档']);
  });

  it('never runs into the Chinese or Korean before it: "B 档" starts with a Latin letter', () => {
    const joined = /[\u4e00-\u9fff\uac00-\ud7af]\{c\}/;
    for (const l of ['zh', 'ko'] as const) expect(every(l).filter((s) => joined.test(s))).toEqual([]);
  });
});

describe('the seven riders', () => {
  const names = (l: Lang): string[] => Array.from({ length: 7 }, (_, i) => main(l)[`rival${i}`]);

  it('go by their own names where the letters are Latin, and by the player’s letters elsewhere', () => {
    const own = names('en');
    for (const l of CODES) {
      if (['zh', 'ja', 'ko', 'ru', 'th'].includes(l)) for (const n of names(l)) expect(n, l).not.toMatch(/[a-z]/i);
      else expect(names(l), l).toEqual(own);
      expect(new Set(names(l)).size, l).toBe(7);
    }
  });
});

describe('a list', () => {
  afterEach(() => setLang('en'));

  it('is set apart as the language does it', async () => {
    const said = async (l: Lang) => {
      setLang(l);
      await loadWords('core');
      return listed(['1', '2', className(2)]);
    };
    expect(await said('zh')).toBe('1，2，B 档');
    expect(await said('ja')).toBe('1、2、B級');
    expect(await said('de')).toBe('1, 2, Klasse B');
  });

  it('has the charm as one of its items, not as a second sentence', () => {
    for (const l of CODES) expect(word('gear', l).charm, l).not.toMatch(/^((and|und|et|y|e|i|и|và|ve|dan) |และ)/);
  });
});

it('German says what the two odd words meant', () => {
  expect(every('de').filter((s) => /Anhängsel|Kegelweite/.test(s))).toEqual([]);
});

// §3.3.275: Playgama takes no simulated gambling, and a bet with the game's own cash counts (its rule 4.1.11). The rally
// asks a fee and pays a bonus, in every language. `runCash` in French is "Gains": only the words of a wager are here.
describe('the rally', () => {
  const WAGER: Record<Lang, RegExp> = {
    de: /wett|einsatz/i,
    en: /\bbets?\b|betting|stake|wager|gambl/i,
    es: /apuest|apost/i,
    fr: /\bpar(i|is|ie|ies|ier|iez)\b|\bmises?\b/i,
    id: /taruh/i,
    it: /scomm|\bposta\b/i,
    ja: /賭/,
    ko: /베팅|배팅|(?<!끝)내기|판돈|도박|에 걸기/,
    pl: /zakład|stawk|postaw/i,
    pt: /apost/i,
    ru: /ставк|\bпари\b/i,
    th: /พนัน/,
    tr: /bahi?s/i,
    vi: /cược/i,
    zh: /赌|押|下注|加注/,
  };
  for (const l of CODES)
    it(`${l}: no word of a bet`, () => {
      const words = Object.entries(word('rally', l)).map(([k, s]) => `${k}: ${s}`);
      expect(words.filter((s) => WAGER[l].test(s.slice(s.indexOf(':'))))).toEqual([]);
    });
});
