import { describe, it, expect } from 'vitest';
import { compose, Renderer, TARGET_RMS, PEAK_CEIL, WHISTLE_FROM, ARP_FROM } from './composer';
import { LOBBY_TUNES } from './audio';

describe('race tunes made in code', () => {
  it('is the same tune for the same seed, and a different one for another', () => {
    expect(compose({ seed: 5 })).toEqual(compose({ seed: 5 }));
    expect(compose({ seed: 5 }).notes).not.toEqual(compose({ seed: 6 }).notes);
  });

  it('keeps every voice in a sane range, the lead singable and inside the loop', () => {
    for (let seed = 0; seed < 60; seed++) {
      for (const boss of [false, true]) {
        const s = compose({ seed, boss });
        expect(s.bpm).toBeGreaterThanOrEqual(boss ? 132 : 112);
        expect(s.bpm).toBeLessThanOrEqual(boss ? 148 : 128);
        expect(s.secs).toBeGreaterThan(25);
        expect(s.secs).toBeLessThan(36);
        const lead = s.notes.filter((n) => n.v === 'lead');
        expect(lead.length).toBeGreaterThan(10); // four bars of it since 3.3.256, not sixteen
        for (const n of s.notes) {
          expect(n.at).toBeGreaterThanOrEqual(0);
          expect(n.at).toBeLessThan(s.secs);
        }
        for (const n of lead) {
          expect(n.midi).toBeGreaterThanOrEqual(52); // E3
          expect(n.midi).toBeLessThanOrEqual(84); // C6
        }
        expect(s.notes.some((n) => (n.v as string) === 'bass')).toBe(false); // the tuba went in 3.3.74
        // no leap over an octave inside a phrase (across six bars of rest it is not a leap)
        const bar = s.secs / 16;
        for (let i = 1; i < lead.length; i++)
          if (lead[i].at - lead[i - 1].at < bar)
            expect(Math.abs(lead[i].midi - lead[i - 1].midi)).toBeLessThanOrEqual(12);
      }
    }
  });

  it('renders a slice at a time to finite samples, at the level it aims for and never clipping', () => {
    for (const boss of [false, true]) {
      const r = new Renderer(compose({ seed: 3, boss }), 22050);
      let slices = 0;
      while (!r.done) {
        r.step(24);
        slices++;
      }
      expect(slices).toBeGreaterThan(10);
      let m = 0;
      let sq = 0;
      let bad = 0;
      let hot = 0;
      for (const v of r.out) {
        if (!Number.isFinite(v)) bad++;
        m = Math.max(m, Math.abs(v));
        sq += v * v;
        if (Math.abs(v) > 0.7) hot++;
      }
      expect(bad).toBe(0);
      expect(m).toBeLessThanOrEqual(PEAK_CEIL + 0.01);
      // 3.3.74: the level is whichever of the two limits bites first, and for a band with this crest factor
      // it is the ceiling -- so the RMS lands well under TARGET_RMS, and that is the point. Loud enough to
      // carry (MUSIC_VOL makes up the rest), not so loud that the peaks have to be squashed to fit.
      const rms = Math.sqrt(sq / r.out.length);
      expect(rms).toBeGreaterThan(0.1);
      expect(rms).toBeLessThanOrEqual(TARGET_RMS + 0.01);
      // 3.3.67: only the peaks are rounded off. When the last pass was a tanh over everything, a twentieth
      // of the track sat up in the bend; a loop that spends a whole race in there is the thing that grates.
      // With the ceiling in the gain there is now next to nothing for the knee to catch at all.
      expect(hot / r.out.length).toBeLessThan(0.005);
    }
  });

  // 3.3.256: "annoying, or cloying". The piccolo was sounding for 81% of the loop and never rested longer
  // than 0.41 s; the player chose the render where it plays the two bars that close each half.
  it('rests the piccolo for six bars in every eight, in every tune there is', () => {
    const tunes = [
      ...Array.from({ length: 60 }, (_, seed) => ({ seed })), // the cups' races
      ...Array.from({ length: 15 }, (_, seed) => ({ seed, boss: true })),
      ...Array.from({ length: 8 }, (_, n) => ({ seed: 900 + n })), // the security shifts
      ...Array.from({ length: LOBBY_TUNES }, (_, n) => ({ seed: 777 + n })), // the lobby
    ];
    for (const t of tunes) {
      const s = compose(t);
      const bar = s.secs / 16;
      const lead = s.notes.filter((n) => n.v === 'lead');
      for (const n of lead) expect(Math.floor((n.at + 1e-6) / bar) % 8).toBeGreaterThanOrEqual(WHISTLE_FROM);
      // each half's two bars are both played, and each half ends on a held note
      for (const b of [6, 7, 14, 15]) expect(lead.some((n) => Math.floor((n.at + 1e-6) / bar) === b)).toBe(true);
      expect(lead.reduce((sum, n) => sum + n.len, 0) / s.secs).toBeLessThan(0.3);
      // the rests, round the loop's seam as well
      let longest = 0;
      for (let i = 0; i < lead.length; i++) {
        const next = i + 1 < lead.length ? lead[i + 1].at : lead[0].at + s.secs;
        longest = Math.max(longest, next - (lead[i].at + lead[i].len));
      }
      expect(longest).toBeGreaterThanOrEqual(bar * 5);
    }
  });

  it('strums the banjo under the rest: off the beat, above the bass, quieter than its arpeggio', () => {
    for (let seed = 0; seed < 20; seed++) {
      for (const boss of [false, true]) {
        const s = compose({ seed, boss });
        const eighth = s.secs / 128;
        const strum = s.notes.filter((n) => n.v === 'strum');
        expect(strum.length).toBe(ARP_FROM * 4 * 2); // two notes on each of a bar's four "and"s
        const arpVel = Math.min(...s.notes.filter((n) => n.v === 'arp').map((n) => n.vel));
        for (const n of strum) {
          const at = Math.round(n.at / eighth);
          expect(Math.abs(n.at / eighth - at)).toBeLessThan(1e-6);
          expect(at % 2).toBe(1); // never on a beat: the accent of 3.3.74 sat on 1 and 3
          expect(at).toBeLessThan(ARP_FROM * 8);
          expect(n.vel).toBeLessThan(arpVel);
          expect(n.midi).toBeGreaterThanOrEqual(57); // A3: there is still no bass
        }
      }
    }
  });

  it('leaves the loop somewhere to go: the arp waits for the climb', () => {
    for (let seed = 0; seed < 20; seed++) {
      const s = compose({ seed });
      const arp = s.notes.filter((n) => n.v === 'arp');
      expect(Math.min(...arp.map((n) => n.at))).toBeGreaterThan(s.secs * 0.6);
    }
  });
});
