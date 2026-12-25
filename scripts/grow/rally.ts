// Rally: runs of eight stages, thirty levels (docs/养成系统方案.md §6.2), by the game's own numbers
// (src/lab/rally/table.ts). What a mod is worth is this file's: the bot's runs (./rallyClear.ts) come out at about
// even at the power a level asks for, and these clear the thirty levels in some fifty runs.

import {
  askedFor,
  BACK,
  backFor,
  cellOf,
  GEAR_AT,
  LEVELS,
  OK,
  PART,
  rivalsAt,
  SLIPS,
  STAGES,
  STAKE_TOP,
} from '../../src/lab/rally/table';
import { stagePay } from '../../src/lab/rally/rules';
import type { Run } from '../../src/lab/rally/run';
import { DEPT_AT } from '../../src/opens';
import { type Dept, earn, give, news, own, power, type State, spend, strength } from './model';

/** The mod picked after each stage: this much stronger until the run ends. */
const MOD = 0.03;
/** What a player puts on a level not cleared yet, as a share of the cash there is: the middle of the three the page
 *  offers (`stakes`, src/free.ts). */
const STAKE = 0.1;
/** The next level is tried from this part of the power it asks for on. */
const READY = 1;

interface Mine {
  /** Levels cleared. */
  cleared: number;
  playing: number;
  stage: number;
  slips: number;
  stake: number;
  /** What the stake comes back as: the least the player was worth it at the start of any stage of the run. */
  back: number;
}

/** The player's power as the game shows it. */
const shown = (s: State): number => strength(power(s)) * 1000;
/** What a cleared level's stake pays over the stake itself. */
export const settle = (stake: number, back: number): number => Math.round(stake * back) - stake;

export const rally: Dept = {
  dir: 'rally',
  start(s) {
    s.at.rally = { cleared: 0, playing: 0, stage: 0, slips: SLIPS, stake: 0, back: BACK } satisfies Mine;
  },
  open: (s) => s.cups >= (DEPT_AT.rally ?? 0),
  mode: {
    kind: 'rally',
    share: 24,
    length: 4.5,
    offer(s) {
      const m = own<Mine>(s, 'rally');
      if (!m.playing) {
        const next = Math.min(LEVELS, m.cleared + 1);
        // the next level if it is a fight, else the best one already cleared
        m.playing = shown(s) / askedFor(next) >= READY ? next : m.cleared;
        if (!m.playing) return undefined;
        m.stage = 0;
        m.slips = SLIPS;
        m.stake = m.playing > m.cleared ? Math.min(STAKE_TOP, Math.floor(s.cash * STAKE)) : 0;
        m.back = BACK;
        s.cash -= m.stake;
      }
      m.back = Math.min(m.back, backFor(shown(s), m.playing));
      const { cls, tier } = cellOf(m.playing);
      const foe = rivalsAt(m.playing) / 1000 / (1 + MOD * m.stage);
      return { weight: PART, share: PART, cls, tier, div: (m.playing + m.stage) % 5, foe };
    },
    // The curse a player may take on is left out, both what it doubles and what it costs.
    pay: (s, o, place) => stagePay({ lv: own<Mine>(s, 'rally').playing, picks: [] } as unknown as Run, o.div, place),
    done(s, r) {
      const m = own<Mine>(s, 'rally');
      if (r.place > OK) m.slips--;
      m.stage++;
      if (GEAR_AT.includes(m.stage)) give(s, '拉力', { gear: 1, cls: r.cls });
      if (m.stage < STAGES && m.slips > 0) return;
      if (m.slips > 0) {
        give(s, '拉力', { box: 'iron', cls: r.cls });
        if (m.playing > m.cleared) {
          m.cleared = m.playing;
          earn(s, '拉力押注', settle(m.stake, m.back));
          s.cash += m.stake;
          m.stake = 0;
          give(s, '拉力', { box: 'safe', cls: r.cls });
          if (m.cleared % 5 === 0 || m.cleared === 1) news(s, `拉力 ${m.cleared} 级`);
        }
      }
      m.playing = 0;
      if (m.stake) {
        // lost: only now is it money spent
        s.cash += m.stake;
        spend(s, '拉力押注', m.stake);
        m.stake = 0;
      }
    },
  },
  lines: (s) => [{ name: '拉力（级）', done: own<Mine>(s, 'rally').cleared, of: LEVELS }],
};
