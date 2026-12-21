// The effects: which sound each moment of the game makes, and the voice budget that keeps a race's 300-450
// of them from piling up. T02 (3.3.118) moved this out of ./audio; it plays into whatever ./audio says is
// open right now (`Out`), so the mixing rules (holds, mutes, switches) stay in one place.

import { buffers, type Name } from './audioFiles';
import type { SynthName } from './synth';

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

/**
 * Where an effect may sound right now, or null when it must not (no context yet, or a hold). `duck`: T08
 * (§3.3.124), the engine bed and the music give way by `depth` (0..1) for `hold` seconds -- a crash or a
 * voice is heard by making room for it, not by squeezing the whole mix through a compressor.
 */
export type Out = () => { ctx: AudioContext; bus: AudioNode; duck?: (depth: number, hold: number) => void } | null;

const pick = <T>(xs: readonly T[]): T => xs[Math.floor(Math.random() * xs.length)];
const TYRE_GAP = 1.5;
/**
 * S08: the dummy's voice per moment (recorded squeaks and wobbles, no human voice), and how loud. T08
 * (§3.3.124): 3-4 takes each; the first is fetched at boot, the rest when the first race starts (LATE in
 * ./audioFiles), and a take is only picked once decoded.
 */
const OUCH = {
  hit: [['vo_hit', 'vo_hit2', 'vo_hit3', 'vo_hit4'], 0.7],
  crash: [['vo_crash', 'vo_crash2', 'vo_crash3'], 0.75],
  taunt: [['vo_taunt', 'vo_taunt2', 'vo_taunt3'], 0.6],
  up: [['vo_up', 'vo_up2', 'vo_up3'], 0.6],
} as const;
/** How far a crash, a big slap and the dummy's voice push the engine and the music down, and for how long (s). */
const DUCK = { crash: [0.5, 0.25], big: [0.4, 0.15], voice: [0.3, 0.12] } as const;

/** A decoded take of `names`, not `last` when there is another; undefined when none is decoded yet. */
export function take(names: readonly Name[], last: Name | undefined, has: (n: Name) => boolean): Name | undefined {
  let n = 0;
  for (const x of names) if (has(x) && x !== last) n++;
  if (!n) return names.find(has);
  let k = Math.floor(Math.random() * n);
  for (const x of names) if (has(x) && x !== last && k-- === 0) return x;
  return undefined;
}

/** The game's effects, played into `out`. */
export function effects(out: Out) {
  /** The effects sounding right now (see `admit`). */
  const live: Voice[] = [];
  let tyreAt = 0;
  const said: Partial<Record<keyof typeof OUCH, Name>> = {};
  const has = (n: Name) => buffers.has(n);

  /**
   * `dummy`: the dummy's voice -- a random pitch of 0.8-1.25 rather than 0.94-1.06, so no two "ow"s are the
   * same, and rank 0 in the budget: a full budget refuses it rather than cut the slap or crash it goes with.
   * `pan`: T08, -1 (left) .. 1 (right), where on screen it happened. True if it plays.
   */
  function play(n: Name, vol = 1, rate = 1, delay = 0, dummy = false, pan = 0): boolean {
    const b = buffers.get(n);
    const o = out();
    if (!b || !o) return false;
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
    if (!admit(live, ctx.currentTime, voice)) return false;
    // a StereoPannerNode only for a sound placed off-centre, and only where the browser has one
    const p = pan && typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
    if (p) p.pan.value = Math.max(-1, Math.min(1, pan));
    src.onended = () => {
      const i = live.indexOf(voice);
      if (i >= 0) live.splice(i, 1);
      src.disconnect();
      g.disconnect();
      p?.disconnect();
    };
    (p ? src.connect(g).connect(p) : src.connect(g)).connect(o.bus);
    src.start(at);
    if (dummy) o.duck?.(...DUCK.voice);
    return true;
  }

  return {
    /** The dummy's hollow plastic body taking a slap; `pan` where on screen (T08). */
    thunk(big: boolean, pan = 0): void {
      if (big) {
        if (play('thunk_big', 1, 1, 0, false, pan)) out()?.duck?.(...DUCK.big);
      } else play(pick(['thunk1', 'thunk2', 'thunk3'] as const), 0.8, 1, 0, false, pan);
    },
    /** Plastic decks grinding together; `pan` where on screen (T08). */
    scrape(loud: boolean, pan = 0): void {
      play('scrape', loud ? 0.6 : 0.25, 0.8, 0, false, pan);
    },
    whoosh(): void {
      play(pick(['whoosh1', 'whoosh2'] as const), 0.55);
    },
    crash(pan = 0): void {
      if (play('crash', 0.9, 1, 0, false, pan)) out()?.duck?.(...DUCK.crash);
      play('thunk_big', 0.6, 0.8, 0.04, false, pan);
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
    /** §3.3.163: an interface sound made in ./synth, `delay` s from now (./uiSounds times it to the animation). */
    ui(n: SynthName, vol: number, rate = 1, delay = 0): void {
      play(n, vol, rate, delay);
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
    /**
     * S08: the dummy's voice -- hit, crashing, taunting, back on its feet -- at `near` 0..1 of full; T08: a
     * decoded take, not the one it said last time, from `pan` on screen.
     */
    ouch(kind: keyof typeof OUCH, near = 1, pan = 0): void {
      const [names, vol] = OUCH[kind];
      const n = take(names, said[kind], has);
      if (n && play(n, vol * near, 1, 0, true, pan)) said[kind] = n;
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
