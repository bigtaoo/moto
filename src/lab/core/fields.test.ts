import { expect, it, vi } from 'vitest';
import type { Save } from '../../meta';
import { FieldsSaid } from './fields';

const h = vi.hoisted(() => ({ screen: 'title' }));
vi.mock('../../funnel', () => ({ currentScreen: () => h.screen }));

// §3.3.209: every telemetry event carries the player's power, and it is dear to add up.
it('is asked once a race, and every time outside one', () => {
  const said = new FieldsSaid();
  const save = { races: 9 } as Save;
  let asked = 0;
  const now = () => said.of(() => ({ lab_power: ++asked, lab_held: 0 }), save).lab_power;
  expect([now(), now()]).toEqual([1, 2]);
  h.screen = 'race';
  expect([now(), now(), now()]).toEqual([3, 3, 3]); // the first of the race still sees what was just bought
  save.races = 10; // the race is over and counted, and the next began without a word in between
  expect([now(), now()]).toEqual([4, 4]);
  h.screen = 'results';
  expect([now(), now()]).toEqual([5, 6]);
});

it('takes no event down with it', () => {
  const broken = () => {
    throw new Error('a department');
  };
  expect(new FieldsSaid().of(broken, { races: 9 } as Save)).toEqual({});
});
