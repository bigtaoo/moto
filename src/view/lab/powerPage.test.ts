// P12: the power's parts as their page writes them: the numbers of src/lab/core/share.ts, and they come to the total.
import { expect, it, vi } from 'vitest';
import { num } from '../../i18n';
import { loadWords } from '../../i18n/lab';
import { power } from '../../lab/core/power';
import { lab } from '../../lab/core/run';
import { allRules } from '../../lab/testRules';
import { shares } from '../../lab/core/share';
import { parseSave } from '../../meta';

vi.mock('../../style.box.css', () => ({}));
vi.mock('../../style.power.css', () => ({}));
vi.mock('../../funnel', () => ({ event: () => {} }));
vi.mock('../thumbs', () => ({ rideThumb: () => '', weaponThumb: () => '' }));
vi.mock('../rivalsLoad', () => ({ rivals: () => null, loadRivals: () => Promise.resolve() }));
vi.mock('../subpage', () => ({ openPage: () => ({}) }));
const { powerHtml } = await import('./powerPage');
await Promise.all([loadWords('box'), allRules()]);

const NOW = 1_766_000_000_000;
/** Every number set in bold on the page, in the order they stand. */
const bold = (html: string): string[] => [...html.matchAll(/<b>([^<]*)<\/b>/g)].map((m) => m[1]);

it('shows the power and all of its parts', () => {
  const s = parseSave(
    JSON.stringify({
      v: 7,
      races: 400,
      lab: {
        core: { played: 4 },
        mods: { stars: { r0: 4, w1: 5 }, plates: {} },
        gear: { worn: [337728], bag: [], lv: [40, 0, 0, 0, 0, 0] },
      },
    }),
  );
  const html = powerHtml(lab, s, NOW);
  const parts = shares(lab, s, NOW);
  expect(html).toContain(`<p class="powall">${num(power(lab, s, NOW))}</p>`);
  expect(bold(html)).toEqual([num(1000), ...parts.map((x) => `+${num(x.n)}`)]);
  // the weapon it is measured by is the best of the stars when none is packed
  expect(parts.map((x) => x.of)).toContain('weapon');
  expect(html).toContain('data-art="wbat"');
  expect(html).toContain('Test Scooter');
});
