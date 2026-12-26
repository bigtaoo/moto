// One player's life (G00): pick a mode, draw a race, settle it, spend the money, again. The same for every
// player and every set of departments; what differs is in the departments' own files.

import { stream } from '../../src/dice';
import { steep } from '../../src/lab/core/build';
import { CUP_RACES } from '../../src/cup';
import { shareOf } from '../../src/lab/core/run';
import { ROOKIE } from '../../src/sim/config';
import { LAB_TOP } from '../../src/sim/classes';
import { DIVISIONS } from '../../src/sim/ladder';
import { BASE, DEPTS } from './depts';
import { dressed } from './garage';
import { FAIR, ladder, mainRace, next, watch } from './licence';
import {
  bonus,
  type Buy,
  type Dept,
  earn,
  type Kind,
  type Mode,
  news,
  type Offer,
  type Player,
  PRIZE,
  power,
  type Race,
  type State,
  spend,
  strength,
  watchAd,
} from './model';
import { Outcomes } from './outcome';
import { season } from './season';
import { cellPrize, cupPay, dailyPay, freePay, newToday } from './pay';

/** Share of the play that goes to the career's cups, class by class (§6.1); the modes split the rest. An assumption,
 *  not a measurement: nobody had played the classes above D when it was written down. Once the lab is live, the
 *  report of P03 gives the real shares: put them here and tune again. */
const MAIN = [0.97, 0.75, 0.44, 0.3, 0.22, 0.18, 0.2];
/** Daily race, launcher, night shift, old cups again: hours of the hundred (§6.7), and how much of it is old cups. */
const FREE = { share: 27, again: 0.5 };
/** Races it takes to ride like the bot the ladder was tuned with, and where a player starts and ends. */
const SKILL = { from: 0.4, to: 0.9, over: 220 };
/** Share of a race's pay put by while there is a ride to buy or a crew member to sign. */
const PUT_BY = 0.35;
const SHOTS = [4, 18, 90, 360, 900, 1800, 5400];

const skill = (s: State): number => SKILL.from + (SKILL.to - SKILL.from) * Math.min(1, s.races / SKILL.over);

function start(who: Player, has: ReadonlySet<string>, outcomes: Outcomes, seed: number): State {
  const s: State = {
    who,
    rng: stream(seed),
    outcomes,
    depts: [...BASE, ...DEPTS.filter((d) => has.has(d.dir))],
    has,
    at: {},
    runs: 0,
    cups: 0,
    races: 0,
    day: 0,
    today: newToday(0),
    cash: 0,
    jar: 0,
    data: 0,
    cls: 0,
    tier: 0,
    div: 0,
    plus: 0,
    book: {
      news: [],
      seen: new Set(),
      earned: PRIZE.map(() => 0),
      spent: PRIZE.map(() => ({})),
      reached: [0],
      ends: [],
      gifts: 0,
      got: {},
      log: [],
      shots: [],
    },
  };
  for (const d of s.depts) d.start(s);
  return s;
}

interface Pick {
  kind: Kind;
  offer: Offer;
  one: Race['one'];
  mode?: Mode;
}

/** What to play now: a rally under way goes on; else by habit, and never a cup that is a wall while there is a choice. */
function pick(s: State, open: Dept[]): Pick {
  const n = next(s);
  const main: Pick = {
    kind: 'main',
    one: n.one,
    offer: { weight: 1, share: shareOf('cup'), cls: n.cls, tier: n.tier, div: n.div, foe: n.road },
  };
  if (s.who.cups) return main;
  const rally = s.at.rally as { playing: number } | undefined;
  const modes = open.flatMap((d) => (d.mode ? [d.mode] : []));
  if (rally?.playing) {
    const mode = modes.find((m) => m.kind === 'rally');
    const offer = mode?.offer(s);
    if (mode && offer) return { kind: 'rally', offer, mode, one: '' };
  }
  if (!modes.length) return main;
  const wall = strength(power(s)) / n.foe < FAIR;
  // The rally rolls its run when asked, so ask only for what is picked.
  const side = 1 - MAIN[s.cls];
  const pool = modes.map((m) => ({ mode: m as Mode | undefined, share: m.share / m.length }));
  pool.push({ mode: undefined, share: FREE.share });
  const total = pool.reduce((a, p) => a + p.share, 0);
  const free: Pick = {
    ...main,
    kind: 'free',
    one: '',
    offer: { ...main.offer, foe: main.offer.foe / (wall ? 1.15 : 1) },
  };
  if (!wall && s.rng() < MAIN[s.cls]) return main;
  if (side <= 0) return main;
  let u = s.rng() * total;
  for (const p of pool) {
    u -= p.share;
    if (u >= 0) continue;
    const offer = p.mode?.offer(s);
    if (p.mode && offer) return { kind: p.mode.kind, offer, mode: p.mode, one: '' };
    break;
  }
  return free;
}

/** Which race of its cup this is, from 0; a cup ridden again is at any of them. */
function raceOf(s: State, p: Pick): number {
  if (p.one || s.cups < ROOKIE.len.length) return -1;
  return p.kind === 'main' ? ladder(s).race : Math.floor(s.rng() * CUP_RACES);
}

function ride(s: State, p: Pick): Race {
  const { cls, tier, div, foe, weight } = p.offer;
  const have = power(s);
  const ratio = strength(have) / foe;
  const m = s.outcomes.means({
    ratio: steep(ratio), // as the race feels it (G03)
    cls,
    tier,
    div: Math.min(DIVISIONS.length - 1, div),
    lab: Math.min(1, (have.top * 1000) / LAB_TOP[cls]),
    skill: skill(s),
  });
  const bare = dressed(s);
  const here = season({ cls, tier }, ratio, (a) => s.outcomes.means(a));
  m.top3 = Math.min(1, m.top3 * bare * here.top3);
  m.wins = Math.min(m.top3, m.wins * bare * bare * here.wins);
  const some = (mean: number) => Math.floor(mean * weight * (0.5 + s.rng()) + s.rng());
  const place = Outcomes.place(m, s.rng());
  const kos = some(m.kos);
  const shoves = some(m.shoves);
  // The probe table has neither: a chain comes with a race full of knockdowns, and one in ten is a grudge.
  const chain = s.rng() < kos / 20 ? 3 : 0;
  const grudge = Math.round(kos / 10);
  const near = some(m.near);
  const { plus } = s;
  const cup = p.kind === 'main' || (p.kind === 'free' && s.today.raced && s.rng() < FREE.again);
  const leg = raceOf(s, p);
  const downs = some(m.downs);
  const paid = p.mode
    ? p.mode.pay(s, p.offer, place, ratio)
    : cup
      ? cupPay({ cls, tier, div, plus, place, kos, shoves, grudge, race: leg }) +
        dailyPay(s.today, { tier, div, plus, place, kos, shoves, near, chain, grudge })
      : freePay(s.today, cellPrize(div, tier, plus), s.rng);
  return {
    kind: p.kind,
    one: p.one,
    weight,
    share: p.kind === 'free' && !cup ? shareOf('shift') : p.offer.share,
    cls,
    tier,
    div,
    ratio,
    place,
    kos,
    falls: downs + some(m.crashes),
    downs,
    leg,
    near,
    shoves,
    cup,
    chain,
    grudge,
    pay: paid * (1 + bonus(s).cash),
  };
}

/** The buying rule: the cheapest first, a purchase of a later rank weighed as twice its price for each step; or the
 *  dearest of what there is the money for. */
const weigh = (b: Buy): number => b.cash * 2 ** b.rank;
export function choose(s: State, list: Buy[]): Buy | undefined {
  const has = s.cash - s.jar;
  if (!s.who.dear) {
    const b = list.reduce((a, c) => (weigh(c) < weigh(a) ? c : a));
    return b.cash <= has ? b : undefined;
  }
  return list.reduce<Buy | undefined>((a, c) => (c.cash <= has && c.cash > (a?.cash ?? -1) ? c : a), undefined);
}
/** What the departments ask, one list each. After one of `ALONE`, a price of its own department's is all that moved, so
 *  only that list is asked for again: it is most of what a life buys. */
const ALONE = new Set(['强化', '升级线', '研究']);
function forSale(s: State, open: Dept[], lists: Buy[][], after?: Buy): Buy[] {
  const only = after && ALONE.has(after.sink) ? lists.findIndex((l) => l.includes(after)) : -1;
  open.forEach((d, i) => {
    if (only < 0 || only === i) lists[i] = d.buys?.(s) ?? [];
  });
  return lists.flat().filter((b) => (b.data ?? 0) <= s.data);
}

function shop(s: State, open: Dept[], pay: number): { power: boolean; cheapest: number } {
  let got = false;
  const lists: Buy[][] = [];
  let list = forSale(s, open, lists);
  const goal = list.filter((b) => b.goal).sort((a, b) => a.cash - b.cash)[0];
  s.jar = goal ? Math.min(s.cash, s.jar + pay * PUT_BY) : 0;
  if (goal && s.jar >= goal.cash) {
    spend(s, goal.sink, goal.cash);
    goal.take();
    s.jar = 0;
    got = true;
    list = forSale(s, open, lists);
  }
  for (let n = 0; n < 400 && list.length; n++) {
    const b = choose(s, list);
    if (!b) break;
    spend(s, b.sink, b.cash);
    s.data -= b.data ?? 0;
    b.take();
    got ||= b.power;
    list = forSale(s, open, lists, b);
  }
  const powers = list.filter((b) => b.power);
  return {
    power: got || powers.some((b) => b.cash <= s.cash),
    cheapest: list.reduce((a, b) => Math.min(a, b.cash), Number.POSITIVE_INFINITY),
  };
}

export function play(
  who: Player,
  has: ReadonlySet<string>,
  seed = 1,
  outcomes = new Outcomes(),
  at: readonly number[] = SHOTS,
): State {
  const s = start(who, has, outcomes, seed);
  const shots = at.filter((x) => x <= who.races);
  while (s.races < who.races) {
    const open = s.depts.filter((d) => d.open(s));
    const day = Math.floor(s.races / who.perDay);
    while (s.day < day) {
      s.day++;
      s.today = newToday(s.day);
      for (const d of open) d.day?.(s);
    }
    const gifts = s.book.gifts;
    const p = pick(s, open);
    const r = ride(s, p);
    s.runs++;
    if (r.cup) s.cups++;
    s.races = Math.round((s.races + r.weight) * 10) / 10;
    earn(s, r.kind, r.pay);
    const cups = s.book.got.杯赛 ?? 0;
    if (p.mode) p.mode.done(s, r);
    else if (p.kind === 'main') mainRace(s, r, p.one);
    // the results card doubles what the race and the cup it ended came to
    if (r.cup && watchAd(s, 'double_cash')) earn(s, '广告翻倍', r.pay + (s.book.got.杯赛 ?? 0) - cups);
    if (r.kind !== 'main' && r.kind !== 'free') news(s, `赛制 ${r.kind}`);
    for (const d of s.depts) if (d.open(s)) d.race?.(s, r);
    const bought = shop(
      s,
      s.depts.filter((d) => d.open(s)),
      r.pay,
    );
    watch(s);
    const left = s.depts.reduce((n, d) => n + (d.open(s) ? (d.left?.(s) ?? 0) : 0), 0);
    s.book.log.push({ at: s.races, kind: r.kind, pay: r.pay, gifts: s.book.gifts - gifts, left, ...bought });
    while (shots.length && s.races >= shots[0]) {
      shots.shift();
      const pw = power(s);
      s.book.shots.push({
        at: s.races,
        cls: s.cls,
        tier: s.tier,
        plus: s.plus,
        ratio: strength(pw) / next(s).foe,
        power: pw,
        lines: s.depts.flatMap((d) => d.lines?.(s) ?? []),
        got: { ...s.book.got },
      });
    }
  }
  return s;
}
