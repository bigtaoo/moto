// What the sound plays, and getting it ready: the recorded effects from public/audio (all CC0, see
// public/audio/CREDITS.txt), fetched once the game is ready (§3.3.131) and decoded once audio is unlocked; the engine bed's files,
// fetched when the first race frame asks; the tunes made in code (./tune) and the round-4 effects made in
// code (./synth). T02 (3.3.118) moved this out of ./audio, which mixes and plays, and fetches ./tune and
// ./synth on demand (`load`, quiet): neither is needed before the first tap, and they were 4 kB of the first
// screen. A tune or effect that fails to come is silence, not a stall.

import type { SynthName } from './synth';
import { loadErrors } from '../loadErrors';
import { load } from '../lazy';

/** A tune made in code (./tune) from a seed: `gen12`, or a boss race's faster minor one, `boss12`. */
export type Track = `gen${number}` | `boss${number}`;
export const SFX = [
  'thunk1',
  'thunk2',
  'thunk3',
  'thunk_big',
  'scrape',
  'whoosh1',
  'whoosh2',
  'dodge',
  'crash',
  'siren',
  'alarm',
  'tell',
  'pickup',
  'count',
  'go',
  'cash',
  'click',
  // S08: the dummy's voice and the tyres
  'vo_hit',
  'vo_hit2',
  'vo_crash',
  'vo_taunt',
  'vo_up',
  'tyre',
] as const;
/**
 * S08: what the engine bed (./engineBed) loops and scatters. Not fetched at boot with SFX, where it would
 * queue in front of the first screen: the first race frame asks for them (`bed`), and each loop starts once
 * its file is decoded. T08 (§3.3.124): an engine per ride, and only the player's ride and the rivals' near
 * enough to hear are ever fetched.
 */
const BED = [
  'eng_scooter',
  'eng_cart',
  'eng_chair',
  'eng_mobility',
  'eng_rocket',
  'eng_tub',
  'eng_fire',
  'eng_jet',
  'wind',
  'rattle',
  'casters',
] as const;
/** A recorded file the engine bed (./engineBed) may ask for. */
export type BedName = (typeof BED)[number];
/**
 * T08 (§3.3.124): the dummy's other takes, 3-4 per kind with the first ones in SFX. Fetched when the first
 * race starts (`late`), not at boot: until one is decoded the dummy just uses the takes it has.
 */
export const LATE = [
  'vo_hit3',
  'vo_hit4',
  'vo_crash2',
  'vo_crash3',
  'vo_taunt2',
  'vo_taunt3',
  'vo_up2',
  'vo_up3',
] as const;
export type Name = (typeof SFX)[number] | (typeof LATE)[number] | BedName | Track | SynthName;
const isMade = (n: Name): n is Track => n.startsWith('gen') || n.startsWith('boss');

const url = (n: Name) => `${import.meta.env.BASE_URL}audio/${n}.mp3`;

const raw = new Map<Name, Promise<ArrayBuffer | null>>();
/** Everything decoded or made so far, ready to play. */
export const buffers = new Map<Name, AudioBuffer>();
const decoding = new Map<Name, Promise<AudioBuffer | null>>();

const failed = () => (loadErrors.n++, null);

function fetchRaw(n: Name): Promise<ArrayBuffer | null> {
  let p = raw.get(n);
  if (!p) {
    p = fetch(url(n))
      .then((r) => (r.ok ? r.arrayBuffer() : failed()))
      .catch(failed);
    raw.set(n, p);
  }
  return p;
}

/** A tune made in code, in slices of about 4 ms between frames so the countdown doesn't hitch. */
async function made(t: Track, ctx: AudioContext): Promise<AudioBuffer | null> {
  const tune = await load('tune', () => import('./composer'), { loud: false });
  if (!tune) {
    decoding.delete(t); // asked again (the next screen's music), it is fetched again
    return null;
  }
  return new Promise((done) => {
    const boss = t.startsWith('boss');
    const r = new tune.Renderer(tune.compose({ seed: Number(t.slice(boss ? 4 : 3)), boss }), ctx.sampleRate);
    const slice = () => {
      const t0 = performance.now();
      do r.step(4);
      while (!r.done && performance.now() - t0 < 4);
      if (!r.done) return void setTimeout(slice, 0);
      const b = ctx.createBuffer(1, r.out.length, ctx.sampleRate);
      b.getChannelData(0).set(r.out);
      buffers.set(t, b);
      done(b);
    };
    slice();
  });
}

/** `n` ready to play: decoded (a file) or made (a tune), once; null if it can't be. */
export function decode(n: Name, ctx: AudioContext): Promise<AudioBuffer | null> {
  let p = decoding.get(n);
  if (!p && isMade(n)) {
    p = made(n, ctx);
    decoding.set(n, p);
  }
  if (!p) {
    p = fetchRaw(n).then(async (data) => {
      if (!data) return null;
      try {
        const b = await ctx.decodeAudioData(data.slice(0));
        buffers.set(n, b);
        return b;
      } catch {
        return null;
      }
    });
    decoding.set(n, p);
  }
  return p;
}

/** A decoded tune is ~13 MB of samples: only the one playing stays decoded (the seed makes it again). */
export function forget(t: Track): void {
  buffers.delete(t);
  decoding.delete(t);
}

/** Start downloading the effects, once the game is ready (§3.3.131: they were a fifth of the first screen). */
export function preloadAudio(): void {
  for (const n of SFX) void fetchRaw(n);
}

/** The first race: fetch and decode the dummy's other takes (`LATE`), once. */
export function late(ctx: AudioContext): void {
  for (const n of LATE) void decode(n, ctx);
}

/** Once audio is unlocked: decode the effects, and make the code-made ones a few frames apart (~50 ms of maths in all). */
export function prepare(ctx: AudioContext): void {
  for (const n of SFX) void decode(n, ctx);
  void load('synth', () => import('./synth'), { loud: false }).then((m) => {
    if (!m) return;
    (Object.entries(m.SYNTHS) as [SynthName, (sr: number) => Float32Array][]).forEach(([n, gen], k) =>
      setTimeout(
        () => {
          const data = gen(ctx.sampleRate);
          const b = ctx.createBuffer(1, data.length, ctx.sampleRate);
          b.getChannelData(0).set(data);
          buffers.set(n, b);
        },
        40 * (k + 1),
      ),
    );
  });
}
