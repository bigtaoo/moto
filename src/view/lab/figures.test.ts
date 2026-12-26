import { expect, it } from 'vitest';
import { loadLang } from '../../i18n';
import { most, one } from './figures';

it("says a number as the player's language does", async () => {
  expect([one(1234.56), most(0.127, 2), most(3, 1, 'always')]).toEqual(['1,234.6', '0.13', '+3']);
  await loadLang('de');
  expect([one(1234.56), most(0.127, 2)]).toEqual(['1.234,6', '0,13']);
  await loadLang('en');
});
