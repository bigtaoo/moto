// A whole career, headless: the bot races, the save is settled exactly as in the game, and the cash goes
// on the next ride as soon as it is open and affordable, else on the cheapest upgrade. Prints where the
// career stands after every cup and how long it took (race time plus OVERHEAD_S per race for the
// countdown, results and shop).
// Everything a race pays in the game is paid here too (raceEnd.ts): stunts, the boss on a cup's last race,
// the mutator on its 2nd, the day's challenges and first win, achievements, and the login streak (a day is
// `races a day` races). At the end: what was earned, by source, and -- counted apart, because only the
// looks can spend it -- what the showing off paid into the show purse and how much of the wardrobe it
// bought.
// S13 (3.3.109): the pit too -- a sponsor deal whenever none is running, insurance after a race that was
// fined, and once the wardrobe is bought, the show purse's rentals -- and the rebuild: with [rebuilds] > 0
// the career goes on past the Legend title into the endless stages and starts again from nothing as soon as
// it may, that many times. The money curve: cash on hand after each cup, and how often the bot ended a race
// with money and nothing left to spend it on outside the pit.
// Usage: npx tsx scripts/career.ts [careers] [skill 0..1] [fight|race] [max races] [races a day] [rebuilds] [first career]

import { World } from '../src/sim/world';
import * as C from '../src/sim/config';
import * as L from '../src/sim/ladder';
import { botInput } from '../src/sim/bot';
import { parseSave } from '../src/meta';
import { settleRace } from '../src/career';
import { buyUpgrade, chooseRide, rideState, upgradePrice, type UpKey } from '../src/garageRules';
import { CUP_RACES } from '../src/cup';
import { stuntPay } from '../src/sim/flair';
import { MUTATOR, MUTATORS } from '../src/sim/fun';
import { dailyFor, scoreDaily } from '../src/daily';
import { afterRace, unlock, visit, dayMult } from '../src/rewards';
import { PAINTS, HATS, BACKS, NOT_SOLD, wear, wearState, wearPrice, wearTier } from '../src/shop';
import { extend } from '../src/wardrobe';
import { tallyRace } from '../src/raceTally';
import { PAGES, bookCount, claimPage } from '../src/book';
import { colOf } from '../src/col';
import {
  buyTune,
  tunePrice,
  repair,
  repairPrice,
  TUNE_MAX,
  OVER_WEAR,
  REPAIR_FULL,
  TUNE_CURVE,
  fitted,
} from '../src/tune';
import { buy, can, price, sign, stakeOf, type DealKind } from '../src/pit';
import { promote } from '../src/rebirth';
import { examDue } from '../src/rebirthRule';

/** T07: the lifetime counts the tiered achievements (src/ach2.ts) read, to set their last tiers by. */
const lifeLine = (save: ReturnType<typeof parseSave>): string => {
  const c = colOf(save);
  const b = bookCount(save, c);
  return `life: kos ${save.life.kos} wins ${save.life.wins} races ${save.races} near ${c.n.near} shoves ${c.n.shoves} falls ${c.n.falls} tasks ${c.n.tasks} book ${b.n}/${b.all} ach2 ${c.ach.length}`;
};

const careers = Number(process.argv[2] ?? 3);
const skill = Number(process.argv[3] ?? 0.8);
const fight = process.argv[4] !== 'race';
const maxRaces = Number(process.argv[5] ?? 300);
const perDay = Number(process.argv[6] ?? 6);
const rebuilds = Number(process.argv[7] ?? 0);
/** T07: the first career's number, so careers can run apart in parallel and still be different careers. */
const first = Number(process.argv[8] ?? 0);
/** S13: the pit, counted on its own: what went in, what came back, how the deals went. */
const pit: Record<string, number> = {};
const inPit = (k: string, v: number) => (pit[k] = (pit[k] ?? 0) + v);
const rebuiltAt: string[] = [];
/** Races that ended with cash and nothing but the pit to spend it on, and all races. */
let idle = 0;
let racesAll = 0;
const OVERHEAD_S = 20;
// S14: the wardrobe's 20 hats, 15 paints and 8 back items; the top tiers are not for sale
extend();
/** Everything on sale in the looks tab, cheapest first: what the show purse is for (3.3.79). */
const LOOKS: readonly (readonly ['paint' | 'hat' | 'back', number])[] = [
  ...PAINTS.map((_, i) => ['paint', i] as const),
  ...HATS.map((_, i) => ['hat', i] as const),
  ...BACKS.map((_, i) => ['back', i] as const),
]
  .filter(([k, i]) => i > 0 && wearTier(k, i) !== NOT_SOLD)
  .sort((a, b) => wearPrice(a[0], a[1]) - wearPrice(b[0], b[1]));
/** Every paint, hat and back item on sale. */
const WARDROBE = LOOKS.reduce((a, [k, i]) => a + wearPrice(k, i), 0);

const src: Record<string, number> = {};
const add = (k: string, v: number) => (src[k] = (src[k] ?? 0) + v);
/** 3.3.79: the show purse is counted on its own -- it is not race money and cannot buy anything else. */
const shown: Record<string, number> = {};
const show = (k: string, v: number) => (shown[k] = (shown[k] ?? 0) + v);

const totals: number[] = [];
for (let run = first; run < first + careers; run++) {
  const save = parseSave(null);
  let mins = 0;
  let cupMins = 0;
  let cupPlaces = '';
  let edge = 0;
  let raceSecs = 0;
  let done = false;
  let day = 1000;
  let looks = 0;
  let plateTill = 0;
  let lastFines = 0;
  let lastPlaces = '';
  console.log(`--- career ${run + 1}`);
  while (!done && save.races < maxRaces) {
    if (save.races % perDay === 0) {
      const sp = visit(save.streak, day++, dayMult(L.stage(save.div, save.tier, save.endless).prize), save.races > 0);
      save.cash += sp;
      add('streak', sp);
      add(
        'achievements',
        unlock(save).reduce((a, u) => a + u.pay, 0),
      );
    }
    const seed = ((save.races * 7919 + 17 + run * 104729) % 99991) + 1;
    const mutator =
      save.cup.race === MUTATOR.race ? MUTATORS[Math.floor(save.races / 20) % MUTATORS.length] : undefined;
    const w = new World({
      seed,
      upgrades: fitted(save, false),
      grudges: save.grudges,
      div: save.div,
      tier: save.tier,
      endless: save.endless,
      vehicle: save.garage.cur,
      nemesis: save.feud.nemesis?.id,
      boss: save.cup.race === CUP_RACES - 1,
      mutator,
    });
    let falls = 0;
    while (!w.over && w.tick < 400 * C.TICK_HZ) {
      botInput(w, skill, fight);
      w.step();
      for (const e of w.events) if (e.type === 'crash' && e.rider === 0) falls++;
      w.events.length = 0;
    }
    const of = (f: (r: (typeof w.riders)[number]) => number) => w.riders.map((r) => (r.thug ? 0 : f(r)));
    const at = w.div.name;
    cupPlaces += w.player.place;
    edge = w.player.top - (C.PLAYER_BASE.top + w.div.top);
    raceSecs = Math.max(raceSecs, w.time);
    const dealKind = save.pit.deal?.kind;
    const s = settleRace(save, {
      place: w.player.place,
      kos: w.kos,
      grudgeKos: w.grudgeKos,
      shoves: w.shoves,
      nearPay: w.flair.nearPay,
      chainPay: w.flair.chainPay,
      stuntPay: stuntPay(w.flair),
      mutator: w.mutator !== null,
      fines: w.fines,
      grudges: [...w.grudges],
      places: of((r) => r.place),
      koPlayer: of((r) => r.koPlayer),
      koByPlayer: of((r) => r.koByPlayer),
    });
    const base = Math.round(s.prize / (w.mutator ? MUTATOR.prize : 1));
    add('prize', base);
    add('mutator', s.prize - base);
    add('ko+grudge+shove', s.koBonus + s.grudgeBonus + s.shoveBonus);
    add('feud', s.feud.cash);
    add('cup', s.end?.bonus ?? 0);
    add('fines', -s.fines);
    if (s.pit) {
      // the lines are in English here: tell them apart by what they say
      for (const l of s.pit.lines) {
        if (/deal paid/i.test(l.label)) {
          inPit('deals won', 1);
          inPit(`won ${dealKind}`, 1);
          inPit('deals paid', l.cash);
        } else if (/broken/i.test(l.label)) {
          inPit('deals lost', 1);
          inPit(`lost ${dealKind}`, 1);
        } else if (l.cash) inPit('insurance paid', l.cash);
      }
    }
    inPit('knockdowns, all races', w.kos);
    inPit('races', 1);
    if (w.kos >= 5) inPit('races with 5+ knockdowns', 1);
    lastFines = s.fines;
    lastPlaces = (lastPlaces + w.player.place).slice(-3);
    racesAll++;
    show('near+chain', s.nearPay + s.chainPay);
    show('bowl', w.flair.bowlPay);
    show('taunt', w.flair.tauntPay);
    show('boss', w.flair.bossPay);
    save.daily = dailyFor(save.daily, day);
    const daily = scoreDaily(
      save.daily,
      {
        place: w.player.place,
        kos: w.kos,
        shoves: w.shoves,
        near: w.flair.near,
        chain: w.flair.best,
        grudge: w.grudgeKos + w.revenge,
      },
      dayMult(w.div.prize),
    );
    save.cash += daily.cash + daily.firstWin;
    add('daily', daily.cash);
    add('first win', daily.firstWin);
    add(
      'achievements',
      afterRace(save, { place: w.player.place, falls, kos: w.kos, near: w.flair.near, chain: w.flair.best }).reduce(
        (a, u) => a + u.pay,
        0,
      ),
    );
    // S14: the week's tasks, the tiered achievements and the book's pages (src/raceTally.ts); a cup race
    // only -- the bot rides no free races, so the week's theme task is the one it never finishes
    const cash0 = save.cash;
    const show0 = save.show;
    tallyRace(
      save,
      w,
      falls,
      { place: w.player.place, div: w.divIndex, ride: save.garage.cur, chain: w.flair.best, places: [] },
      (day - 1) * 86_400_000,
    );
    for (const p of PAGES) claimPage(save, colOf(save, (day - 1) * 86_400_000), p);
    add('weekly tasks', save.cash - cash0);
    show('week, ach2, book', save.show - show0);
    const m = (w.time + OVERHEAD_S) / 60;
    mins += m;
    cupMins += m;
    // spend: the next ride first, then the cheapest upgrade, until nothing is affordable
    for (let v = L.VEHICLES.length - 1; v > save.garage.cur; v--) {
      const st = rideState(save, v);
      if (st === 'owned' || (st === 'buy' && save.cash >= L.VEHICLES[v].price)) {
        chooseRide(save, v);
        break;
      }
    }
    const nextRide = L.VEHICLES.findIndex((_, i) => i > save.garage.cur && rideState(save, i) === 'buy');
    const saving = nextRide > 0 ? L.VEHICLES[nextRide].price : 0;
    // save up for the next ride once it is within two races' earnings
    const keep = saving && saving - save.cash < s.earned * 2 ? saving : 0;
    for (;;) {
      const keys: UpKey[] = ['top', 'steer', 'hp'];
      const k = keys
        .flatMap((k) => {
          const p = upgradePrice(save, k);
          return p === null ? [] : [[k, p] as const];
        })
        .sort((a, b) => a[1] - b[1])[0];
      if (!k || save.cash - k[1] < keep || !buyUpgrade(save, k[0])) break;
    }
    // 3.3.78: the per-race sinks, in the order a player meets them. The dents first -- a dented ride
    // costs levels, so beating them out is worth more than any tune-up -- then tune-ups, cheapest stat
    // first, for as long as the money holds. This is what the bot used to walk past: before this round it
    // raced on `save.up` and spent on nothing else, which is why its careers ended six figures up.
    if (save.wear > 0 && save.cash - repairPrice(save) >= keep) {
      add('repairs', -repairPrice(save));
      repair(save);
    }
    for (;;) {
      const keys: UpKey[] = ['top', 'steer', 'hp'];
      const k = keys
        .filter((j) => save.tune[j] < TUNE_MAX)
        .map((j) => [j, tunePrice(save, j)] as const)
        .sort((a, b) => a[1] - b[1])[0];
      // held back: what beating out the dents this tune-up is about to put in will cost next race. Without
      // it the bot tuned itself broke, raced the next one dented -- which costs levels -- and went slower
      // for the money, which is not a trade any player would make twice.
      const mend = Math.round(
        REPAIR_FULL * OVER_WEAR * 2 * L.stage(save.div, save.tier, save.endless).prize ** TUNE_CURVE,
      );
      if (!k || save.cash - k[1] < keep + mend || !buyTune(save, k[0])) break;
      add('tune-ups', -k[1]);
    }
    // S13: the pit. A deal on what the last races say the bot can hold; insurance after a fined race.
    if (!save.pit.deal && save.cash - stakeOf(save) >= keep) {
      const kind: DealKind = [...lastPlaces].every((p) => Number(p) <= 3)
        ? 'podium'
        : lastFines === 0
          ? 'clean'
          : 'kos';
      const st = stakeOf(save);
      if (sign(save, kind)) {
        inPit(`deal ${kind}`, 1);
        inPit('staked', st);
      }
    }
    if (lastFines > 0 && can(save, 'insure') && save.cash - price(save, 'insure') >= keep) {
      inPit('insurance', price(save, 'insure'));
      buy(save, 'insure');
    }
    // nothing left to buy outside the pit: every upgrade capped, the last ride owned, the tune-up full
    const shopDone =
      (['top', 'steer', 'hp'] as UpKey[]).every((k) => upgradePrice(save, k) === null) &&
      L.VEHICLES.every((_, i) => rideState(save, i) !== 'buy') &&
      (['top', 'steer', 'hp'] as UpKey[]).every((k) => save.tune[k] >= TUNE_MAX);
    if (shopDone && save.cash > 0) idle++;
    // 3.3.79: the looks have a purse of their own now and nothing else can spend it, so the bot buys like a
    // collector -- the cheapest thing on sale it can afford, every race, for as long as the purse reaches.
    for (;;) {
      const buy = LOOKS.find(([k, i]) => wearState(save, k, i) === 'buy' && save.show >= wearPrice(k, i));
      if (!buy || !wear(save, buy[0], buy[1])) break;
      show('spent on looks', -wearPrice(buy[0], buy[1]));
      looks++;
    }
    // S13: the wardrobe bought, the show purse rents: fireworks and the entrance every race, the plate weekly
    if (!LOOKS.some(([k, i]) => wearState(save, k, i) === 'buy')) {
      for (const k of ['fx', 'intro'] as const) {
        const p = price(save, k);
        if (buy(save, k)) show(`rent ${k}`, -p);
      }
      if (day >= plateTill && save.show >= price(save, 'plate')) {
        show('rent plate', -price(save, 'plate'));
        save.show -= price(save, 'plate');
        plateTill = day + 7;
      }
    }
    if (s.end) {
      const e = s.end;
      console.log(
        `${at.padEnd(22)} cup ${e.rank}${e.promoted ? ' ↑' : e.champion ? ' ★' : '  '} [${cupPlaces}] edge ${edge.toFixed(1).padStart(4)} max ${raceSecs.toFixed(0)}s ${cupMins.toFixed(0).padStart(3)} min | total ${save.races} races ${mins.toFixed(0)} min | $${save.cash} up ${save.up.top}/${save.up.steer}/${save.up.hp} ride ${L.VEHICLES[save.garage.cur].name} | nemeses broken ${save.feud.broken}`,
      );
      cupMins = 0;
      cupPlaces = '';
      raceSecs = 0;
      if (e.champion && !e.nextTier && save.reborn >= rebuilds) done = true;
    }
    if (save.reborn < rebuilds && examDue(save)) {
      // G10: the exam itself is not ridden here (scripts/grow-sim.ts has it); this is what comes after it
      const r = promote(save);
      if (!r) throw new Error('the exam was due, the promotion said no');
      const at = `career ${run + 1} class ${r.n}: race ${save.races}, ${mins.toFixed(0)} min, day ${day - 1000}, pays x${r.pay.toFixed(2)}`;
      rebuiltAt.push(`${at} | ${lifeLine(save)}`);
      console.log(`=== ${at}`);
    }
  }
  totals.push(mins);
  console.log(`career ${run + 1} end | ${lifeLine(save)}`);
  console.log(
    `career ${run + 1}: ${save.races} races, ${mins.toFixed(0)} min${done ? '' : ' (not finished)'}, ${day - 1000} days; looks bought ${looks}/${LOOKS.length} of the $${WARDROBE} wardrobe, $${save.show} show money left over`,
  );
}
const all = Object.values(src).reduce((a, b) => a + b, 0);
for (const [k, v] of Object.entries(src).sort((a, b) => b[1] - a[1]))
  console.log(
    `${k.padEnd(16)} ${String(Math.round(v / careers)).padStart(8)}  ${((v / all) * 100).toFixed(1).padStart(5)}%`,
  );
console.log('-- the show purse, which only the looks and the rentals can spend:');
for (const [k, v] of Object.entries(shown).sort((a, b) => b[1] - a[1]))
  console.log(`${k.padEnd(16)} ${String(Math.round(v / careers)).padStart(8)}`);
console.log('-- the pit (S13), per career:');
for (const [k, v] of Object.entries(pit)) console.log(`${k.padEnd(16)} ${String(Math.round(v / careers)).padStart(8)}`);
console.log(
  `races ended with money and nothing outside the pit to buy: ${idle} of ${racesAll} (${((idle / Math.max(1, racesAll)) * 100).toFixed(1)}%)`,
);
for (const r of rebuiltAt) console.log(r);
console.log(`average ${(totals.reduce((a, b) => a + b, 0) / totals.length).toFixed(0)} min`);
