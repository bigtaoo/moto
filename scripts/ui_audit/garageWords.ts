// The longest words the garage's and the store's price buttons can be asked to hold, in each language
// (U06, §3.3.157), for scripts/ui_audit/garage.mjs --words. The garage the ruler opens shows today's
// prices; a later season's are wider ($17,180 for the last speed level, $55,000 for the last ride), and a
// row that fits today may not fit then.
//
//   npx tsx scripts/ui_audit/garageWords.ts > words.json

import { CODES, loadLang, money, t } from '../../src/i18n';
import { loadLate, tl } from '../../src/i18n/late';
import { stageName } from '../../src/names';
import { upgradeCost } from '../../src/sim/config';
import { DIVISIONS, TIERS, VEHICLES, UPGRADE_MAX } from '../../src/sim/ladder';

const most = Math.max(...Object.values(UPGRADE_MAX).map((n) => upgradeCost(n - 1)));
const ride = Math.max(...VEHICLES.map((v) => v.price));
const out: Record<string, Record<string, string[]>> = {};
for (const lang of CODES) {
  await loadLang(lang);
  await loadLate(lang);
  const stages: string[] = [];
  for (let ti = 0; ti < TIERS.length; ti++) for (let d = 0; d < DIVISIONS.length; d++) stages.push(stageName(d, ti));
  const longest = (xs: string[]) => [...xs].sort((a, b) => b.length - a.length)[0] ?? '';
  const lock = tl('unlocks', { s: longest(stages) });
  out[lang] = {
    // the level's own button: a price, the season it opens in, or full
    up: [money(most), lock, t('max')],
    // the tune-up and the repair beside it
    tune: [`+3 · ${money(9999)}`, tl('tuneOn')],
    fix: [`${tl('repair')} · ${money(9999)}`, tl('mint')],
    // a ride card's label, a look's, a weapon's
    ride: [money(ride), lock, t('riding'), tl('rideIt')],
    wear: [money(20000), tl('wearing'), tl('wearIt'), tl('packed')],
    // the pit's rows and its deals
    pit: [money(3500), tl('booked'), tl('dealSign')],
    // the store's price, in a catalog's words (a currency name in full is the widest a platform sends)
    store: ['1 299,00 RUB', tl('owned')],
  };
}
console.log(JSON.stringify(out, null, 1));
