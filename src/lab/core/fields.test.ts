import { expect, it, vi } from 'vitest';
import { parseSave, type Save } from '../../meta';
import { totalTo } from '../archive/road';
import { rules as archive } from '../archive/rules';
import { FieldsSaid, fieldsOf, startOf } from './fields';
import type { Lab } from './run';

const h = vi.hoisted(() => ({ screen: 'title' }));
vi.mock('../../funnel', () => ({ currentScreen: () => h.screen, event: () => {} }));

// §3.3.209: every telemetry event carries the player's power, and it is dear to add up.
it('is asked once a race, and every time outside one', () => {
  const said = new FieldsSaid();
  const save = { races: 9 } as Save;
  let asked = 0;
  const now = () => said.of(() => ({ lab_power: ++asked, lab_held: 0, lab_lv: 1 }), save).lab_power;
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

it('says who is on the road as a race begins (§3.3.219)', () => {
  const lab = { shell: () => true } as unknown as Lab;
  const at = (more: object, races = 200) =>
    startOf(lab, parseSave(JSON.stringify({ v: 7, races, lab: { core: { played: 0 } }, ...more })));
  expect(at({}, 4)).toEqual({ foe_cls: 0, foe_x: 1, lab_races: 0 });
  expect(at({ tier: 1 }, 31)).toEqual({ foe_cls: 0, foe_x: 1.13, lab_races: 27 });
  expect(at({ reborn: 2, lab: { core: { played: 0 }, licence: { earned: 2 } } })).toMatchObject({
    foe_cls: 2,
    foe_x: 2.26,
  });
  // older than the lab: the old rivals for its first twelve races, and counted from the day the lab came
  expect(at({ lab: { core: { played: 195 } } })).toEqual({ foe_cls: -1, foe_x: 1, lab_races: 5 });
});

it('takes no race down with it either', () => {
  const lab = {
    shell: () => {
      throw new Error('a department');
    },
  } as unknown as Lab;
  expect(startOf(lab, parseSave(null))).toEqual({});
});

it('says the dummy’s level', () => {
  const lab = { adds: () => [], shell: () => undefined, rules: new Map([['archive', archive]]) } as unknown as Lab;
  const s = parseSave(JSON.stringify({ v: 7, races: 9, lab: { archive: { xp: totalTo(12), got: 12 } } }));
  expect(fieldsOf(lab, s, 1).lab_lv).toBe(12);
  lab.rules.clear(); // its chunk did not come
  expect(fieldsOf(lab, s, 1).lab_lv).toBe(0);
});
