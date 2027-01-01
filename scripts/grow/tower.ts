// The crash tower: two hundred floors of short tests and ten new ones a week past the top (docs/养成系统方案.md §6.3),
// by the game's own numbers (src/lab/tower). How often a floor's condition is met comes from the bot's climbs
// (./towerClear.ts): it clears a floor in some 59 rides of 100 at the power asked for.

import { type Floor, floorOf } from '../../src/lab/tower/floors';
import { floorPay, prizeOf } from '../../src/lab/tower/rules';
import { askedFor, BOSS_EVERY, crateAt, FLOORS, PART, rivalsAt, STAR_STEP, WEEKLY } from '../../src/lab/tower/table';
import { DEPT_AT } from '../../src/opens';
import { type Dept, give, news, own, power, type State, strength } from './model';
import { measured } from './stamp';

/** Of the rides that end high enough, those that met the condition too; a floor that only asks for a place has none. */
const MEETS = measured(59, 'scripts/grow/towerClear.ts', 0.63);
/** Of the floors cleared, those with few falls and those with enough riders down. */
const STARS = measured(59, 'scripts/grow/towerClear.ts', [0.62, 0.57]);
/** The next floor is tried from this part of the power it asks for on. */
const READY = 1;

interface Mine {
  floor: number;
  stars: number;
  /** The week's ten: how many are cleared, and in which week. */
  ten: number;
  week: number;
}

const weekOf = (s: State): number => Math.floor(s.day / 7);

/** The floor that is next: the tower's, past the top the week's, none when those are done. */
function nextOf(s: State): Floor | undefined {
  const m = own<Mine>(s, 'tower');
  if (m.floor < FLOORS) return floorOf(m.floor + 1);
  if (m.week !== weekOf(s)) Object.assign(m, { week: weekOf(s), ten: 0 });
  return m.ten < WEEKLY ? floorOf(FLOORS + m.ten + 1, m.week) : undefined;
}

export const tower: Dept = {
  dir: 'tower',
  start(s) {
    s.at.tower = { floor: 0, stars: 0, ten: 0, week: -1 } satisfies Mine;
  },
  open: (s) => s.cups >= (DEPT_AT.tower ?? 0),
  mode: {
    kind: 'tower',
    share: 9,
    length: PART,
    offer(s) {
      const f = nextOf(s);
      if (!f || (strength(power(s)) * 1000) / askedFor(f.no) < READY) return undefined;
      return { weight: PART, share: PART, cls: f.cls, tier: f.tier, div: f.div, foe: rivalsAt(f.no) / 1000 };
    },
    pay: (_, o, place) => floorPay(o, place),
    done(s, r) {
      const m = own<Mine>(s, 'tower');
      const f = nextOf(s);
      if (f) news(s, `塔的条件 ${f.kind}`);
      if (!f || r.place > f.place) return;
      const only = f.kind === 'first' || f.kind === 'heads';
      if (!only && s.rng() > MEETS) return;
      const p = prizeOf(f.no);
      give(s, '塔', { data: p.data, cards: p.cards || undefined, mine: true });
      if (p.gear) give(s, '塔', { gear: p.gear, cls: r.cls });
      for (let i = 0; i < (p.boxes.iron ?? 0); i++) give(s, '塔', { box: 'iron', cls: r.cls });
      if (f.no > FLOORS) {
        m.ten++;
        return;
      }
      m.floor++;
      const had = m.stars;
      m.stars += 1 + STARS.filter((c) => s.rng() < c).length;
      const at = Math.floor(m.stars / STAR_STEP) * STAR_STEP;
      if (at > had) give(s, '塔', { box: crateAt(at), cls: r.cls });
      if (m.floor % BOSS_EVERY === 0) news(s, `塔 ${m.floor} 层的头目`);
    },
  },
  lines: (s) => [{ name: '耐撞塔（层）', done: own<Mine>(s, 'tower').floor, of: FLOORS }],
};
