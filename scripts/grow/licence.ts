// The ladder: seasons, cups, and with the licence office built, the seven classes (docs/养成系统方案.md §6.1).
// Which cell comes next, what winning it takes and pays. First numbers.

import { SKIP_PAY } from '../../src/career';
import { CUP_BONUS, CUP_RACES, FIRST_CUP, GATE_AT, POINTS } from '../../src/cup';
import { licencePieces, titlePieces, titleQuality } from '../../src/lab/box/table';
import { ENDLESS, hard, SKIP_AT } from '../../src/lab/licence/numbers';
import { rules } from '../../src/lab/licence/rules';
import type { LabSave } from '../../src/lab/core/dept';
import { CLASSES } from '../../src/sim/classes';
import { DIVISIONS, PROMOTE, TIERS } from '../../src/sim/ladder';
import { classUp } from './garage';
import { bonus, type Dept, earn, give, leave, news, own, PRIZE, power, type Race, type State, strength } from './model';
import { measured } from './stamp';
import { cellPrize } from './pay';

const RIVALS = 7;
/** How often the examiner is behind a rider in each place, all six exams of the bot together (./examRace.ts). */
const AHEAD = measured(58, 'scripts/grow/examRace.ts', [1, 0.76, 0.56, 0.41, 0.31, 0.18, 0.09, 0]);
/** The exam is passed in front of him, wherever that is (src/lab/licence/rules.ts). */
export const passes = (place: number, u: number): boolean => u < AHEAD[place - 1];
/** The game's own: past this much more strength than a cup asks for, one race settles it, for this share of the pay. */
export const SKIP = { at: SKIP_AT, pay: SKIP_PAY };

/** Share of titles won with two falls or fewer in the whole cup. */
const CLEAN = 0.3;

interface Mine {
  race: number;
  pts: number[];
  /** Podium cups in a row at a season's last division (src/cup.ts). */
  gate: number;
  /** The season is won and the examiner of the next class is waiting. */
  exam: boolean;
  /** Medals of each class and road: podium, title, a title with two falls at most (§5.8). */
  medals: Record<string, number>;
  /** Every cup won: when, how long the player waited to be strong enough, and the ratio then. */
  cups: { at: number; cls: number; tier: number; div: number; ready: number }[];
  /** When the cup now running could first be fought (the ratio passed `FAIR`), or -1. */
  ready: number;
  tries: number;
}
/** From here a cup is a fight and not a wall. */
export const FAIR = 0.9;
export const ladder = (s: State): Mine => own<Mine>(s, 'ladder');

/** The class whose road and weapons the probe's table for C and up was measured on (scripts/grow/measure.ts, `up`). */
const TABLE_AT = 3;

/** The rivals' multiplier in a cell. */
export const foeOf = (cls: number, tier: number, plus = 0): number => (CLASSES[cls].foe[tier] / 1000) * ENDLESS ** plus;
/** The player's strength over the rivals' in the cell the career is at. */
export const ratioNow = (s: State): number => strength(power(s)) / foeOf(s.cls, s.tier, s.plus);

/** The bonus for place `rank` of the cup now running; what the lab adds to cash counts for it too. */
const cupBonus = (s: State, rank: number): number =>
  (CUP_BONUS[rank - 1] ?? 0) * cellPrize(s.div, s.tier, s.plus) * PRIZE[s.cls] * (1 + bonus(s).cash);

const cupOf = (s: State): number => (s.cls + s.tier + s.div === 0 ? FIRST_CUP : CUP_RACES);

/** The rivals' places fall at random round a pecking order: the first of them is nearly always up there. */
function score(s: State, m: Mine, place: number, last: boolean): void {
  const order = Array.from({ length: RIVALS }, (_, i) => ({ i, at: i + s.rng() * 9 })).sort((a, b) => a.at - b.at);
  let next = 1;
  const by = last ? 2 : 1;
  m.pts[0] += POINTS[place - 1] * by;
  for (const { i } of order) {
    if (next === place) next++;
    m.pts[i + 1] += POINTS[next - 1] * by;
    next++;
  }
}

function medal(s: State, m: Mine, n: number): void {
  const at = `${s.cls},${s.div}`;
  m.medals[at] = Math.max(m.medals[at] ?? 0, n);
}

function won(s: State, m: Mine): void {
  m.cups.push({ at: s.races, cls: s.cls, tier: s.tier, div: s.div, ready: m.ready });
  m.ready = -1;
  m.tries = 0;
}

function forward(s: State, m: Mine, champion: boolean): void {
  won(s, m);
  if (s.div < DIVISIONS.length - 1) {
    s.div++;
    if (s.cls === 0 && s.tier === 0) news(s, `路 ${s.div + 1}`);
    return;
  }
  if (!champion) return;
  give(s, '赛季冠军', { box: 'safe', gear: titlePieces(s.cls, s.tier), sure: titleQuality(s.cls) });
  s.div = 0;
  if (s.tier < TIERS.length - 1) {
    s.tier++;
    news(s, `${s.cls + 1} 档赛季 ${s.tier + 1}`);
  } else if (s.has.has('licence') && s.cls < CLASSES.length - 1) {
    s.div = DIVISIONS.length - 1;
    m.exam = true;
  } else {
    if (!s.plus) leave(s, foeOf(s.cls, s.tier));
    s.plus++;
    news(s, '无尽');
  }
}

/**
 * What the career has next: the examiner at the class above, or the cell it stands at. `foe` is what the page
 * recommends, `road` what the race puts there: every race but the exam has `hard` on top (src/lab/core/build.ts `foeNow`).
 * It is always the row of `TABLE_AT`: the rows of C, B and Legend also make up for the rain and the night of their own
 * roads, and the probe's table was measured on none of those.
 */
export function next(s: State): {
  foe: number;
  road: number;
  cls: number;
  tier: number;
  div: number;
  one: 'exam' | 'skip' | '';
} {
  const m = ladder(s);
  if (m.exam) {
    const foe = foeOf(s.cls + 1, 0);
    return { foe, road: foe, cls: s.cls, tier: s.tier, div: s.div, one: 'exam' };
  }
  const skip = s.cls > 0 && m.race === 0 && ratioNow(s) >= SKIP.at;
  const foe = foeOf(s.cls, s.tier, s.plus);
  return {
    foe,
    road: s.cls ? foe * hard(TABLE_AT, s.tier) : foe,
    cls: s.cls,
    tier: s.tier,
    div: s.div,
    one: skip ? 'skip' : '',
  };
}

/** Note the moment the next cup stops being a wall. */
export function watch(s: State): void {
  const m = ladder(s);
  if (m.ready < 0 && strength(power(s)) / next(s).foe >= FAIR) m.ready = s.races;
}

export function mainRace(s: State, r: Race, one: string): void {
  const m = ladder(s);
  m.tries++;
  if (one === 'exam') {
    if (!passes(r.place, s.rng())) return;
    m.exam = false;
    leave(s, foeOf(s.cls, 2));
    s.cls++;
    s.tier = 0;
    s.div = 0;
    s.book.reached[s.cls] = s.races;
    classUp(s);
    news(s, `执照 ${s.cls}`);
    give(s, '晋级', { box: 'safe', gear: licencePieces(s.cls), sure: titleQuality(s.cls) });
    return;
  }
  if (one === 'skip') {
    if (r.place !== 1) return;
    earn(s, '杯赛', cupBonus(s, 1) * SKIP.pay);
    medal(s, m, 2);
    give(s, '杯赛', { box: 'iron' });
    return forward(s, m, true);
  }
  m.race++;
  const last = m.race === cupOf(s);
  score(s, m, r.place, last);
  if (!last) return;
  const rank = 1 + m.pts.filter((p, i) => i && p > m.pts[0]).length;
  m.race = 0;
  m.pts = new Array(RIVALS + 1).fill(0);
  if (rank > PROMOTE) return;
  earn(s, '杯赛', cupBonus(s, rank));
  give(s, '杯赛', { box: 'iron' });
  medal(s, m, rank === 1 ? (s.rng() < CLEAN ? 3 : 2) : 1);
  if (s.div < DIVISIONS.length - 1) return forward(s, m, rank === 1);
  if (rank === 1 || ++m.gate >= GATE_AT) {
    m.gate = 0;
    forward(s, m, true);
  }
}

export const LADDER: Dept = {
  dir: 'ladder',
  start(s) {
    s.at.ladder = {
      race: 0,
      pts: new Array(RIVALS + 1).fill(0),
      gate: 0,
      exam: false,
      medals: {},
      cups: [],
      ready: 0,
      tries: 0,
    } satisfies Mine;
  },
  open: () => true,
};

/** The office itself only says that the classes above D exist; the ladder above asks for it by name. */
export const licence: Dept = {
  dir: 'licence',
  start(s) {
    s.at.licence = {};
  },
  // the game's own rule: the second season, or any class above D
  open: (s) => rules.open?.({ reborn: s.cls, tier: s.tier } as LabSave, 0) ?? true,
};
