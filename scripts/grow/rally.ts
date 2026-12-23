// Rally: runs of eight stages, thirty levels (docs/养成系统方案.md §6.2). First numbers.

import { foeOf } from './licence';
import { type Dept, give, news, own, power, strength } from './model';

const STAGES = 8;
const WEIGHT = 0.6;
const LEVELS = 30;
const PER_CLASS = 4;
const SLIPS = 2;
/** The mod picked after each stage: this much stronger until the run ends. */
const MOD = 0.03;
/** A run is eight stages on two repairs: the next level is tried from this ratio on. */
const READY = 1;
/** A level's rivals next to the cup cell of its class: the run's mods pay for this. */
const HARDER = 1.1;

interface Mine {
  /** Levels cleared. */
  cleared: number;
  playing: number;
  stage: number;
  slips: number;
}

/** Class and season a level fights at. */
export const rallyCell = (level: number): { cls: number; tier: number } => {
  const cls = Math.min(6, Math.floor((level - 1) / PER_CLASS));
  const span = cls === 6 ? LEVELS - 6 * PER_CLASS : PER_CLASS;
  return { cls, tier: Math.min(2, Math.floor(((level - 1 - cls * PER_CLASS) / span) * 3)) };
};
const foe = (level: number): number => {
  const c = rallyCell(level);
  return foeOf(c.cls, c.tier) * HARDER;
};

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
        m.playing = strength(power(s)) / foe(next) >= READY ? next : m.cleared;
        if (!m.playing) return undefined;
        m.stage = 0;
        m.slips = SLIPS;
      }
      const { cls, tier } = rallyCell(m.playing);
      return { weight: WEIGHT, cls, tier, div: (m.playing + m.stage) % 5, foe: foe(m.playing) / (1 + MOD * m.stage) };
    },
    done(s, r) {
      const m = own<Mine>(s, 'rally');
      if (r.place > 3) m.slips--;
      m.stage++;
      if (m.stage === 4 || m.stage === 8) give(s, '拉力', { gear: 1, cls: r.cls });
      if (m.stage < STAGES && m.slips > 0) return;
      if (m.stage === STAGES) {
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
