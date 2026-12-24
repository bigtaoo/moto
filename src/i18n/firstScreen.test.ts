// §3.3.213: the words of the licence classes from C up are the late tables', not the first screen's: a new player
// has none of these roads. The road's name still never comes out empty. The achievements' words are with them: only the
// collection and the results name one, and both wait for the late words.
import { afterEach, expect, it, vi } from 'vitest';
import { ACHIEVEMENTS } from '../rewards';
import { EN } from './en';
import { LATE_EN } from './late/en.late';

const MOVED = [
  ...ACHIEVEMENTS.flatMap((a) => [`a_${a.id}`, `ad_${a.id}`]),
  ...['div5', 'div6', 'div7', 'div8', 'div9'],
  ...['ruleRain', 'ruleNight', 'ruleWrong', 'ruleTwin', 'ruleHouse'],
  ...['crashLift', 'crashPuddle', 'crashTug', 'crashSled', 'crashWrong', 'cartHit', 'cupHit'],
  ...['intoLift', 'intoPuddle', 'intoTug', 'intoSled', 'intoWrong'],
];

it('the class roads’ and the achievements’ words are late, and only late', () => {
  expect(MOVED.filter((k) => k in EN)).toEqual([]);
  expect(MOVED.filter((k) => !(k in LATE_EN))).toEqual([]);
});

afterEach(() => vi.doUnmock('./late'));

it('a class road has its English name while the late words are out', async () => {
  vi.resetModules();
  vi.doMock('./late', () => ({ tl: () => '', loadLate: () => Promise.resolve() }));
  const { classRoad, stageName } = await import('../names');
  expect(stageName(0, 0, 0, 1)).toBe('Crane Harbour');
  expect(classRoad(0, 5)).toBe('Proving Ground');
});
