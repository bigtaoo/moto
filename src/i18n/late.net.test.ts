// §3.3.216: a language's late words that do not come (src/i18n/late.ts). The race's labels were blank and a fall on a
// class road said nothing; now English is asked for, and until or without it the lab's own copy reads.
import { beforeEach, expect, it, vi } from 'vitest';

const net = vi.hoisted(() => ({ asked: [] as string[], up: [] as string[] }));
vi.mock('../lazy', () => ({
  load: (what: string, imp: () => Promise<unknown>) => {
    net.asked.push(what);
    return net.up.includes(what) ? imp() : Promise.resolve(null);
  },
}));

beforeEach(() => {
  vi.resetModules();
  net.asked = [];
  net.up = [];
});

it('English is fetched for a language that does not come, and reads', async () => {
  net.up = ['late.en'];
  const { setLang } = await import('.');
  setLang('de');
  const { loadLate, tl } = await import('./late');
  await loadLate();
  expect(net.asked.slice(0, 2)).toEqual(['late.de', 'late.en']);
  expect(tl('ruleRain')).toBe('Rain: mind the puddles');
});

it('with neither, what a race says reads from the copy the lab brings', async () => {
  const { setLang } = await import('.');
  setLang('de');
  const { loadLate, tl, spare } = await import('./late');
  await loadLate();
  expect(tl('crashLift')).toBe('');
  const { SPARE } = await import('./late/spare');
  Object.assign(spare, SPARE);
  expect([tl('crashLift'), tl('intoTug', { n: 50 })]).toEqual(['FORKLIFT!', 'INTO THE BAGGAGE! +$50']);
});

it('the copy is English word for word, and has every late word the race itself says', async () => {
  const { SPARE } = await import('./late/spare');
  const { LATE_EN } = await import('./late/en.late');
  expect(LATE_EN).toMatchObject(SPARE);
  const said = import.meta.glob<string>(['../view/react.ts', '../app/race.ts'], {
    query: '?raw',
    import: 'default',
    eager: true,
  });
  const src = Object.values(said).join('\n');
  const keys = [...src.matchAll(/'((?:rule|into|crash)[A-Z]\w*|c(?:art|up)Hit)'/g)]
    .map((m) => m[1])
    .filter((k) => k in LATE_EN);
  expect(keys.length).toBeGreaterThan(17);
  for (const k of keys) expect(SPARE, k).toHaveProperty(k);
});
