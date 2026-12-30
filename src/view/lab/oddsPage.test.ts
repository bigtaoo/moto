// P12: the crates' odds as the page writes them: the numbers of src/lab/box/odds.ts, every one of them, and no other.
import { expect, it, vi } from 'vitest';
import { loadWords } from '../../i18n/lab';
import { bayOf } from '../../lab/box/bay';
import { envOf } from '../../lab/box/draw';
import { oddsOf, owedIn, whoseOdds } from '../../lab/box/odds';
import { PITY } from '../../lab/box/table';
import { allRules } from '../../lab/testRules';
import { BOX_KINDS } from '../../lab/core/state';
import { parseSave, type Save } from '../../meta';

vi.mock('../../style.box.css', () => ({}));
vi.mock('../../style.odds.css', () => ({}));
vi.mock('../../funnel', () => ({ event: () => {} }));
vi.mock('../thumbs', () => ({ rideThumb: () => '', weaponThumb: () => '' }));
vi.mock('../rivalsLoad', () => ({ rivals: () => null, loadRivals: () => Promise.resolve() }));
vi.mock('../subpage', () => ({ openPage: () => ({}) }));
const { chance, oddsHtml } = await import('./oddsPage');
await Promise.all([loadWords('box'), allRules()]);

const NOW = 1_766_000_000_000;
const career = (more: object = {}): Save =>
  parseSave(JSON.stringify({ v: 7, races: 400, lab: { core: { played: 4 } }, ...more }));
/** Every number set in bold on the page, in the order they stand. */
const bold = (html: string): string[] => [...html.matchAll(/<b>([^<]*)<\/b>/g)].map((m) => m[1]);

it('writes a chance to a tenth of a percent', () => {
  expect([chance(1), chance(0.5), chance(0.1234), chance(0.00049)]).toEqual(['100%', '50%', '12.3%', '0%']);
});

it('shows every chance there is, and none that is made up', () => {
  for (const s of [
    career(),
    career({ races: 5 }),
    career({ reborn: 3, garage: { cur: 2, owned: [0, 1, 2] }, carry: 'bat' }),
  ]) {
    const env = envOf(s, NOW);
    const b = bayOf(s);
    const kinds = BOX_KINDS.flatMap((kind) => {
      const o = oddsOf(s, b, kind, env);
      const ps = [o.cards?.p, o.gear?.p, o.cash.p, o.data.p, o.mix ? 1 : undefined];
      return ps.filter((p) => p !== undefined);
    });
    const who = env.cards ? whoseOdds(s, b, 'iron', env).map((x) => x.p) : [];
    const gear = oddsOf(s, b, 'safe', env).gear?.q.map((x) => x.p) ?? [];
    expect(bold(oddsHtml(s, NOW))).toEqual([...kinds, ...who, ...gear].map(chance));
  }
});

it('says how far off the ride’s cards are at the most, and that they are next once they are', () => {
  const s = career();
  expect(oddsHtml(s, NOW)).toContain('Your next cardboard crate is sure'); // §3.3.273: the first there is
  bayOf(s).no = 1;
  expect(owedIn(s, bayOf(s), envOf(s, NOW))).toBe(PITY);
  expect(oddsHtml(s, NOW)).toContain(`the next ${PITY} cardboard crates`);
  bayOf(s).dry = PITY - 1;
  expect(oddsHtml(s, NOW)).toContain('Your next cardboard crate is sure to have cards for Test Scooter');
});
