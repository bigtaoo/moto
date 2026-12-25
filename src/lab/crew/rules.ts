// G13: the crew's rules. A rival the player has settled three scores with puts a contract on the table; signed,
// he can ride as the wingman or work in support. On race days he is still a rival: whoever rides beside the
// player is his twin brother, and wears the crew's bib to prove it.
//
// The wingman himself is the sim's own (src/sim/wingman.ts), hired by the race in the pit as he always was
// (src/pit.ts). What a mate brings is his toughness and his blow, as numbers in the race's block, and his number:
// each of them rides as he does as a rival, and that is the sim's to know (HABITS there, G18b).

import { event } from '../../funnel';
import { t } from '../../i18n';
import { wordsOf } from '../../i18n/lab';
import type { CrewKey } from '../../i18n/lab/crew/en.crew';
import type { Save } from '../../meta';
import { riderLabel } from '../../names';
import { ROSTER } from '../../sim/config';
import { VEHICLES } from '../../sim/ladder';
import { foeNow, raceClass } from '../core/build';
import { ahead, type Bulk } from '../core/bulk';
import type { Add, Adds, Finish, LabSave, Rules, Step } from '../core/dept';
import { price } from '../core/price';
import { lab } from '../core/run';
import { type CardId, isRec, part } from '../core/state';
import { can, give, type Purse, spend } from '../core/wallet';
import { MOST_STARS, STAR_CARDS, starsOf } from '../mods/stars';
import { SECOND, STAR_CASH } from '../mods/table';
import { type Crew, crewOf, mateIn, memberOf, type Post, waits, write } from './record';
import {
  cardOf,
  CREW,
  CUP_CARDS,
  MATE,
  RIVALS,
  RODE_CARDS,
  SETTLED,
  SIGN_CASH,
  STYLE,
  SUPPORT,
  WELCOME,
  WING_STAR,
} from './table';

const w = wordsOf<CrewKey>('crew');

/** What a mate is called off the road; on it, a rival's twin is told from him (./record.ts `twinName`). */
export const nameOf = (id: number): string => (id ? riderLabel(ROSTER[id - 1].name) : t('mateName'));
export const starsAt = (save: LabSave, id: number): number => starsOf(save as Save, cardOf(id));

// ---- signing ----

/** What the next signature costs: more for each one signed, and more in a better-paid career. */
export const signCost = (save: LabSave): number =>
  price(save as Save, SIGN_CASH[Math.min(SIGN_CASH.length - 1, crewOf(save).signed.length)]);
export const signable = (save: LabSave, id: number): boolean =>
  waits(save, id) && can(save as Save, { cash: signCost(save) });

/** Sign `id`: his contract is paid, he brings his first cards, and takes a free spot in support if there is one.
 *  The caller stores the save. */
export function sign(save: LabSave, id: number): boolean {
  const cash = signCost(save);
  if (!waits(save, id) || !spend(save as Save, { cash }, 'crew.sign')) return false;
  const c = crewOf(save);
  const free = c.sup.indexOf(0);
  if (free >= 0) c.sup[free] = id;
  write(save, { signed: [...c.signed, id], sup: c.sup });
  give(save as Save, { cards: { [cardOf(id)]: WELCOME } }, 'crew.sign');
  event('crew_signed', { id, n: c.signed.length + 1, cash });
  return true;
}

/** Give `id` a post, or take him off his (null). Whoever had it is off duty; the wing without anyone is Mate's. */
export function assign(save: LabSave, id: number, post: Post | null): boolean {
  if (!memberOf(save, id) || (id === MATE && post !== 'wing')) return false;
  const c = crewOf(save);
  if (c.wing === id) c.wing = MATE;
  c.sup = c.sup.map((x) => (x === id ? 0 : x)) as Crew['sup'];
  if (post === 'wing') c.wing = id;
  else if (post) c.sup[post === 'sup0' ? 0 : 1] = id;
  write(save, { wing: c.wing, sup: c.sup });
  event('crew_post', { id, post: post === null ? 'off' : post === 'wing' ? 'wing' : 'support' });
  return true;
}

// ---- stars ----

export const starCost = (save: LabSave, id: number, to: number): Purse => ({
  cash: price(save as Save, STAR_CASH[to - 2]),
  cards: { [cardOf(id)]: STAR_CARDS[to - 2] },
});
export const raisable = (save: LabSave, id: number): boolean => {
  const n = starsAt(save, id);
  return memberOf(save, id) && n < MOST_STARS && can(save as Save, starCost(save, id, n + 1));
};

/** The next stars of `id` there is cash and cards for, `most` at most (P12). */
export function starsAhead(save: LabSave, id: number, most = MOST_STARS): Bulk {
  const has = starsAt(save, id);
  return ahead(save as Save, memberOf(save, id) ? Math.min(most, MOST_STARS - has) : 0, (k) =>
    starCost(save, id, has + k),
  );
}

/** Buy `id` his next `n` stars. They are kept with the rides' and the weapons' (src/lab/mods/stars.ts). */
export function raise(save: LabSave, id: number, n = 1): boolean {
  const { n: got, cost } = starsAhead(save, id, n);
  if (!got || got < n || !spend(save as Save, cost, 'crew.star')) return false;
  const to = starsAt(save, id) + n;
  const mods = part(save as Save, 'mods');
  mods.stars = { ...(isRec(mods.stars) ? mods.stars : {}), [cardOf(id)]: to };
  event('star_up', {
    id: cardOf(id),
    to,
    cash: cost.cash ?? 0,
    cards: cost.cards?.[cardOf(id)] ?? 0,
    ...(n > 1 && { n }),
  });
  return true;
}

// ---- the numbers ----

/** What the wingman hits with and stands up to, against the season's rivals: 1 is one of them. */
export const wingPower = (id: number, stars: number): [number, number] => {
  const k = 1 + WING_STAR * (stars - 1);
  return [STYLE[id][0] * k, STYLE[id][1] * k];
};

/** Whether the ride already has a second weapon in its basket, or a second knack that must not be put out. */
export function basket(save: LabSave): 'own' | 'taken' | 'free' {
  const { cur } = save.garage;
  if (VEHICLES[cur].perk === 'two') return 'own';
  return starsOf(save as Save, `r${cur}`) >= SECOND ? 'taken' : 'free';
}

/** What `id` adds from support with `stars` stars. */
export function supportOf(save: LabSave, id: number, stars: number): Add {
  const out: Add = Object.fromEntries(Object.entries(SUPPORT[id] ?? {}).map(([k, n]) => [k, (n as number) * stars]));
  if (id !== 4) return out;
  // Sticker's pan: over the plain knack, a ride with the big basket starts with one (src/sim/field.ts). A ride
  // without is given the basket too, unless its own five stars have put another knack there already
  const has = basket(save);
  return has === 'taken' ? out : { ...out, knack: { two: 100 }, ...(has === 'free' ? { perk2: 'two' } : {}) };
}

function add(save: LabSave): Adds {
  const { wing, sup } = crewOf(save);
  const [a, b] = sup.map((id) => (id ? supportOf(save, id, starsAt(save, id)) : {}));
  // §3.3.207: by the rivals he will meet, not by the sim's table, which the harder classes are above: a star is the
  // same star in every one of them
  const foe = foeNow(save as Save, raceClass(lab, save as Save), save.tier);
  const [hit, tough] = wingPower(wing, starsAt(save, wing));
  return {
    ...a,
    ...b,
    wingAttack: Math.round(foe * hit) - 1000,
    wingDefence: Math.round(foe * tough) - 1000,
    ...(wing ? { mate: wing } : {}),
  };
}

/** Whether `a` is a thing the player's power is made of. */
const strong = (a: Add): boolean => !!(a.attack || a.defence || a.top || a.push);

/** What of the crew makes the player stronger today: a signature that fills a free spot, a supporter's star. */
function steps(save: LabSave): Step[] {
  const { sup } = crewOf(save);
  const out: Step[] = [];
  const one = (key: string, name: () => string, cost: Purse, gain: Add): void => {
    if (strong(gain)) out.push({ key, name, cost, add: gain, open: true });
  };
  for (const id of RIVALS)
    if (sup.includes(0) && waits(save, id))
      one(`${cardOf(id)}.sign`, () => w('stepSign', { name: nameOf(id) }), { cash: signCost(save) }, SUPPORT[id]);
  for (const id of sup) {
    const to = starsAt(save, id) + 1;
    if (id && to <= MOST_STARS)
      one(`${cardOf(id)}.${to}`, () => w('stepStar', { name: nameOf(id), n: to }), starCost(save, id, to), SUPPORT[id]);
  }
  return out.sort((a, b) => (a.cost.cash ?? 0) - (b.cost.cash ?? 0));
}

// ---- the races ----

/** What a race was to the crew, for the results card. */
export interface Note {
  /** The rival a score was settled with in this race, and how many that makes. */
  settled: { id: number; n: number } | null;
  /** Mate signed on. */
  joined: boolean;
  /** The cup's cards, [whose, how many]. */
  cards: [number, number][];
}

/** The scores settled before the crew was there, spread over the ones the player has met on the road the most:
 *  nobody wrote down whose they were. */
function past(save: LabSave): number[] {
  const out = CREW.map(() => 0);
  const met = (id: number): number => (save.prof.ahead[id] ?? 0) + (save.prof.behind[id] ?? 0);
  let left = save.feud.broken;
  for (const id of [...RIVALS].sort((a, b) => met(b) - met(a) || a - b)) {
    out[id] = Math.min(SETTLED, left);
    left -= out[id];
  }
  return out;
}

/** The feuds since the last look: at most one is settled in a race. */
function feuds(save: LabSave, c: Crew): Note['settled'] {
  const { broken, nemesis } = save.feud;
  const id = broken > c.seen.n ? c.seen.id : 0;
  c.seen = { n: broken, id: nemesis?.id ?? 0 };
  if (!id) return null;
  c.feuds[id]++;
  if (c.feuds[id] === SETTLED) event('crew_contract', { id });
  return { id, n: c.feuds[id] };
}

/** The cup's own tally, and what it comes to when the cup is over. */
function cup(save: LabSave, c: Crew, f: Finish): Note['cards'] {
  if (f.kind !== 'cup' || !f.w) return [];
  // §3.3.207: the exam and a skipped cup are a cup of one race, and pay no cards, won or lost: a card for one race is
  // more than the three an ordinary cup pays for four. Whatever the cup it broke off had counted goes too. The
  // office marks the race: by now the career has put the next cup up
  if ((save.lab.licence as { done?: unknown } | undefined)?.done === (save as Save).races) {
    c.cup = { ko: CREW.map(() => 0), rode: false };
    return [];
  }
  // a cup dropped half way (a rebuilt career) leaves its tally behind
  if (save.cup.race === 1) c.cup = { ko: CREW.map(() => 0), rode: false };
  for (const r of f.w.riders)
    if (!r.thug && !r.ally && r.id && c.cup.ko[r.id] !== undefined) c.cup.ko[r.id] += r.koByPlayer;
  if (f.w.riders.some((r) => r.ally)) c.cup.rode = true;
  if (save.cup.race !== 0) return [];
  const off = c.signed.filter((id) => c.cup.ko[id]).sort((a, b) => c.cup.ko[b] - c.cup.ko[a]);
  const cards = new Map(off.slice(0, CUP_CARDS).map((id) => [id, 1]));
  if (c.cup.rode) cards.set(c.wing, (cards.get(c.wing) ?? 0) + RODE_CARDS);
  c.cup = { ko: CREW.map(() => 0), rode: false };
  give(
    save as Save,
    { cards: Object.fromEntries([...cards].map(([id, n]) => [cardOf(id), n])) as Record<CardId, number> },
    'crew.cup',
  );
  return [...cards];
}

function settle(save: LabSave, f: Finish): Note {
  const c = crewOf(save);
  const settled = feuds(save, c);
  // one who rode in this race was hired for it, and his hire is used up by now
  const joined = !c.mate && (mateIn(save) || (f.kind === 'cup' && !!f.w?.riders.some((r) => r.ally)));
  if (joined) welcome(save, c);
  const cards = cup(save, c, f);
  write(save, c);
  return { settled, joined, cards };
}

function welcome(save: LabSave, c: Crew): void {
  c.mate = true;
  give(save as Save, { cards: { m0: WELCOME } }, 'crew.sign');
}

export const rules: Rules = {
  first(save) {
    const c = crewOf(save);
    c.feuds = past(save);
    c.seen = { n: save.feud.broken, id: save.feud.nemesis?.id ?? 0 };
    for (const id of RIVALS) if (c.feuds[id] >= SETTLED) event('crew_contract', { id });
    if (mateIn(save)) welcome(save, c);
    write(save, c);
  },
  settle,
  add,
  next: steps,
  dot: (save) => RIVALS.filter((id) => signable(save, id)).length + CREW.filter((id) => raisable(save, id)).length,
};
