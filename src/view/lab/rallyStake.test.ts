// §3.3.205: what the rally's page says a stake comes back as is what it comes back as, before the run and during it.
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { stakes } from '../../free';
import { money } from '../../i18n';
import { loadWords } from '../../i18n/lab';
import { loadLate } from '../../i18n/late';
import { lab } from '../../lab/core/run';
import * as R from '../../lab/rally/rules';
import { rallyOf } from '../../lab/rally/run';
import { askedFor } from '../../lab/rally/table';
import { parseSave, type Save } from '../../meta';

vi.mock('../../funnel', async (real) => ({
  ...(await real<typeof import('../../funnel')>()),
  event: () => {},
}));
vi.mock('../../platform', async (real) => ({
  ...(await real<typeof import('../../platform')>()),
  rewardedReady: () => false,
}));
vi.mock('../thumbsLater', () => ({ fill: () => {} }));
vi.mock('../rivalsLoad', () => ({ rivals: () => null, loadRivals: () => Promise.resolve() }));
vi.mock('../patch', () => import('../patch.fake'));
vi.mock('../patchParts', () => import('../patch.fake'));
vi.mock('../subpage', () => ({ openPage: () => null }));
for (const css of ['rally', 'gear', 'box']) vi.doMock(`../../style.${css}.css`, () => ({}));

const strong = (power: number) =>
  vi.spyOn(lab, 'adds').mockReturnValue([{ id: 'research', add: { attack: power - 1000, defence: power - 1000 } }]);
beforeAll(async () => {
  await loadLate();
  for (const d of ['rally', 'gear', 'box', 'core'] as const) await loadWords(d);
});
afterEach(() => vi.restoreAllMocks());

it.each([
  [1, 1.8],
  [1.15, 1.4],
  [3, 1],
])('at %s times the power asked for the page promises %s times the stake, and pays it', async (x, back) => {
  const { levelHtml, runHtml } = await import('./rallyPage');
  const s: Save = parseSave(JSON.stringify({ v: 7, races: 40, cash: 10_000, lab: { rally: { clear: 0 } } }));
  const bet = stakes(s.cash)[2];
  strong(askedFor(1) * x);
  const says = `${money(bet * back)}<`;
  expect(levelHtml(s, 1, bet)).toContain(says);
  R.start(s, 1, bet, Date.now());
  const run = rallyOf(s).run;
  if (!run) throw new Error('no run');
  expect(runHtml(s, run, null, '')).toContain(says);
  R.setOff(s);
  Object.assign(run, { at: 8, picks: Array(8).fill(0), on: false });
  expect(R.end(s)?.back).toBe(bet * back);
});
