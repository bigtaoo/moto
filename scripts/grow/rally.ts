// Rally: runs of eight stages, thirty levels (docs/养成系统方案.md §6.2), by the game's own numbers
// (src/lab/rally/table.ts). What a mod is worth is this file's: the bot's runs (./rallyClear.ts) come out at about
// even at the power a level asks for, and these clear the thirty levels in some fifty runs.

import { cellOf, askedFor, GEAR_AT, LEVELS, OK, PART, rivalsAt, SLIPS, STAGES } from '../../src/lab/rally/table';
import { type Dept, give, news, own, power, strength } from './model';

/** The mod picked after each stage: this much stronger until the run ends. */
const MOD = 0.03;
/** The next level is tried from this part of the power it asks for on. */
const READY = 1;

interface Mine {
  /** Levels cleared. */
  cleared: number;
  playing: number;
  stage: number;
  slips: number;
}

export const rally: Dept = {
  dir: 'rally',
  start(s) {
    s.at.rally = { cleared: 0, playing: 0, stage: 0, slips: SLIPS } satisfies Mine;
  },
  open: (s) => s.races >= 25,
  mode: {
    kind: 'rally',
    share: 24,
    length: 4.5,
    offer(s) {
      const m = own<Mine>(s, 'rally');
      if (!m.playing) {
        const next = Math.min(LEVELS, m.cleared + 1);
        // the next level if it is a fight, else the best one already cleared
        m.playing = (strength(power(s)) * 1000) / askedFor(next) >= READY ? next : m.cleared;
        if (!m.playing) return undefined;
        m.stage = 0;
        m.slips = SLIPS;
      }
      const { cls, tier } = cellOf(m.playing);
      const foe = rivalsAt(m.playing) / 1000 / (1 + MOD * m.stage);
      return { weight: PART, cls, tier, div: (m.playing + m.stage) % 5, foe };
    },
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
          give(s, '拉力', { box: 'safe', cls: r.cls });
          if (m.cleared % 5 === 0 || m.cleared === 1) news(s, `拉力 ${m.cleared} 级`);
        }
      }
      m.playing = 0;
    },
  },
  lines: (s) => [{ name: '拉力（级）', done: own<Mine>(s, 'rally').cleared, of: LEVELS }],
};
