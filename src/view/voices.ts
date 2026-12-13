// The effects: which sound each moment of the game makes, and the voice budget that keeps a race's 300-450
// of them from piling up. T02 (3.3.118) moved this out of ./audio; it plays into whatever ./audio says is
// open right now (`Out`), so the mixing rules (holds, mutes, switches) stay in one place.

import { buffers, type Name } from './audioFiles';

/** Effects sounding at once. A race fires 300-450 of them and they were piling up 8 deep (doc 3.3.29). */
const MAX_VOICES = 6;
/** The same effect again inside this gap is one event heard twice: +6 dB and no more news. */
const DEDUPE = 0.04;

/** One effect on its way out: the times are the context's, and `stop` cuts it short. */
export interface Voice {
  n: Name;
  start: number;
  end: number;
  vol: number;
  /** How hard it holds its place when the budget is full; `vol` when unset. The dummy's voice gives way (0). */
  rank?: number;
  stop?: () => void;
}

/**
 * May this effect start? Refuses a repeat of a sound that began a moment ago, and once MAX_VOICES are
 * sounding refuses the new one unless it is louder than the quietest, which is then cut short to make room
 * -- so a crash is still heard over six whooshes, and six whooshes never become a wall.
 * Mutates `live` (it drops what has finished and appends what it admits); pure otherwise, hence testable.
 */
export function admit(live: Voice[], now: number, v: Voice, dedupe = DEDUPE, max = MAX_VOICES): boolean {
  for (let i = live.length - 1; i >= 0; i--) if (live[i].end <= now) live.splice(i, 1);
  if (live.some((o) => o.n === v.n && Math.abs(v.start - o.start) < dedupe)) return false;
  if (live.length >= max) {
    const rank = (o: Voice) => o.rank ?? o.vol;
    let worst = 0;
    for (let i = 1; i < live.length; i++) if (rank(live[i]) < rank(live[worst])) worst = i;
    if (rank(live[worst]) >= rank(v)) return false;
    live[worst].stop?.();
    live.splice(worst, 1);
  }
  live.push(v);
  return true;
}

/** Where an effect may sound right now, or null when it must not (no context yet, or a hold). */
export type Out = () => { ctx: AudioContext; bus: AudioNode } | null;

const pick = <T>(xs: readonly T[]): T => xs[Math.floor(Math.random() * xs.length)];
const TYRE_GAP = 1.5;
/** S08: the dummy's voice per moment (recorded squeaks and wobbles, no human voice), and how loud. */
const OUCH = {
  hit: [['vo_hit', 'vo_hit2'], 0.7],
  crash: [['vo_crash'], 0.75],
  taunt: [['vo_taunt'], 0.6],
  up: [['vo_up'], 0.6],
} as const;

/** The game's effects, played into `out`. */
export function effects(out: Out) {
  /** The effects sounding right now (see `admit`). */
  const live: Voice[] = [];
  let tyreAt = 0;

  /**
   * `dummy`: the dummy's voice -- a random pitch of 0.8-1.25 rather than 0.94-1.06, so no two "ow"s are the
   * same, and rank 0 in the budget: a full budget refuses it rather than cut the slap or crash it goes with.
   */
  function play(n: Name, vol = 1, rate = 1, delay = 0, dummy = false): void {
    const b = buffers.get(n);
    const o = out();
    if (!b || !o) return;
    const { ctx } = o;
    const at = ctx.currentTime + delay;
    const pitch = rate * (dummy ? 0.8 + Math.random() * 0.45 : 0.94 + Math.random() * 0.12);
    const src = ctx.createBufferSource();
    src.buffer = b;
    src.playbackRate.value = pitch;
    const g = ctx.createGain();
    g.gain.value = vol;
    const voice: Voice = {
      n,
      start: at,
      end: at + b.duration / pitch,
      vol,
      rank: dummy ? 0 : vol,
      stop: () => {
        try {
          src.stop();
        } catch {
          /* already over */
        }
      },
    };
    if (!admit(live, ctx.currentTime, voice)) return;
    src.onended = () => {
      const i = live.indexOf(voice);
      if (i >= 0) live.splice(i, 1);
    };
    src.connect(g).connect(o.bus);
    src.start(at);
  }

  return {
    /** The dummy's hollow plastic body taking a slap. */
    thunk(big: boolean): void {
      if (big) play('thunk_big', 1);
      else play(pick(['thunk1', 'thunk2', 'thunk3'] as const), 0.8);
    },
    /** Plastic decks grinding together. */
    scrape(loud: boolean): void {
      play('scrape', loud ? 0.6 : 0.25, 0.8);
    },
    whoosh(): void {
      play(pick(['whoosh1', 'whoosh2'] as const), 0.55);
    },
    crash(): void {
      play('crash', 0.9);
      play('thunk_big', 0.6, 0.8, 0.04);
    },
    siren(): void {
      play('siren', 0.5);
    },
    /** Rising alarm: someone is coming for the leader. */
    alarm(): void {
      play('alarm', 0.6);
    },
    /** Someone is winding up a swing at the player. */
    tell(): void {
      play('tell', 0.6);
    },
    /** Out of the way of a swing / a counter landing. */
    dodge(): void {
      play('dodge', 0.6, 1.3);
    },
    pickup(): void {
      play('pickup', 0.7);
    },
    beep(go: boolean): void {
      play(go ? 'go' : 'count', go ? 0.8 : 0.6);
    },
    coin(): void {
      play('cash', 0.8);
    },
    click(): void {
      play('click', 0.5);
    },
    /** A cow by the road, `near` 0..1 by how close. */
    moo(near: number): void {
      play('moo', 0.15 + 0.35 * near);
    },
    /** A burst hydrant coming on, `near` 0..1. */
    spray(near: number): void {
      play('spray', 0.15 + 0.4 * near);
    },
    /** Oil poured from the can. */
    glug(): void {
      play('glug', 0.7);
    },
    /** A rider's wheels gone on an oil slick. */
    slip(): void {
      play('slip', 0.5);
    },
    /** Riding into a tumbleweed. */
    rustle(): void {
      play('rustle', 0.7);
    },
    /** The taunt paying out. */
    boing(): void {
      play('boing', 0.6);
      play('cash', 0.4, 1.15, 0.12);
    },
    /** S08: the dummy's voice -- hit, crashing, taunting, back on its feet -- at `near` 0..1 of full. */
    ouch(kind: keyof typeof OUCH, near = 1): void {
      const [names, vol] = OUCH[kind];
      play(pick(names), vol * near, 1, 0, true);
    },
    /** S08: tyres on a sharp turn or a rub, `vol` 0..1; at most once in TYRE_GAP seconds, so a long rub isn't a drone. */
    tyre(vol: number): void {
      const o = out();
      if (!o || o.ctx.currentTime < tyreAt) return;
      tyreAt = o.ctx.currentTime + TYRE_GAP;
      play('tyre', vol);
    },
    /** The cup's boss is down. */
    fanfare(): void {
      play('fanfare', 0.55);
      play('cash', 0.6, 1, 0.3);
    },
    /** The tumbling body bowling a rider over. */
    pins(): void {
      play('pins', 0.8);
    },
    /** A launch prop smashed: crates crack, barrels clang, cars crunch. */
    smash(kind: 'crate' | 'barrel' | 'car'): void {
      if (kind === 'crate') {
        play('crack', 0.9);
        play('thunk2', 0.4);
      } else if (kind === 'barrel') {
        play('clang', 0.7);
        play('thunk_big', 0.4);
      } else {
        play('crash', 0.9);
        play('clang', 0.3, 0.6, 0.03);
      }
    },
  };
}
