import { describe, it, expect } from 'vitest';
import { World } from '../sim/world';
import { CODES } from '../i18n';
import type { SimEvent } from '../sim/types';
import type { Tags } from './hudtags';
import { GAP, PER, SHOW, Say, Talk, speaker } from './talk';

describe('the rivals’ lines (3.3.108)', () => {
  it('every language has seven rivals with three short lines each, and no emoji', async () => {
    for (const code of CODES) {
      const { LINES } = await import(`../i18n/talk.${code}.ts`);
      expect(LINES, code).toHaveLength(7);
      for (const row of LINES) {
        expect(row, code).toHaveLength(3);
        for (const s of row) {
          expect(typeof s).toBe('string');
          expect(s.trim().length, `${code}: ${s}`).toBeGreaterThan(0);
          expect([...s].length, `${code}: ${s}`).toBeLessThanOrEqual(32); // one tag's width, not a speech
          expect(/\p{Extended_Pictographic}/u.test(s), `${code}: ${s}`).toBe(false);
        }
      }
    }
  });
});

describe('the new weapons, knacks and boss cues (3.3.110)', () => {
  it('every language names all of them, short, with a {name} in the steal line and no emoji', async () => {
    const en = (await import('../i18n/talk.en.ts')).GEAR;
    for (const code of CODES) {
      const { GEAR } = await import(`../i18n/talk.${code}.ts`);
      const all: string[] = [GEAR.took];
      for (const k of Object.keys(en.weapon)) all.push(...GEAR.weapon[k]);
      for (const k of Object.keys(en.perk)) all.push(...GEAR.perk[k]);
      for (const k of Object.keys(en.cue)) all.push(GEAR.cue[k]);
      expect(all, code).toHaveLength(1 + 4 * 2 + 6 * 2 + 5);
      expect(GEAR.took, code).toContain('{name}');
      for (const s of all) {
        expect(typeof s, code).toBe('string');
        expect(s.trim().length, `${code}: ${s}`).toBeGreaterThan(0);
        expect([...s].length, `${code}: ${s}`).toBeLessThanOrEqual(72); // the knack line is the longest: one line under a garage card
        expect(/\p{Extended_Pictographic}/u.test(s), `${code}: ${s}`).toBe(false);
      }
    }
  });
});

/** A race just started, every rival a few metres ahead of the player. */
function raceNear(): World {
  const w = new World({ seed: 1 });
  while (w.countdown > 0) w.step();
  near(w);
  return w;
}
/** Every rival back on its bike a few metres ahead of the player. */
function near(w: World): void {
  for (const r of w.riders)
    if (!r.isPlayer && !r.thug) {
      r.z = w.player.z + 4;
      r.state = 'ride';
    }
}

const hit = (from: number, to: number, ko: boolean): SimEvent => ({
  type: 'hit',
  from,
  to,
  side: 1,
  dmg: 1,
  ko,
  counter: false,
  power: 1,
});

describe('who speaks', () => {
  it('a habit’s moment, a KO on the player, a hit from the player; nobody else, and nobody far off', () => {
    const w = raceNear();
    expect(speaker({ type: 'trait', rider: 3, trait: 'grudge' }, w)).toEqual({ who: 3, say: Say.Moment });
    expect(speaker(hit(2, 0, true), w)).toEqual({ who: 2, say: Say.Ko });
    expect(speaker(hit(2, 0, false), w)).toBeNull();
    expect(speaker(hit(0, 5, false), w)).toEqual({ who: 5, say: Say.Hit });
    expect(speaker(hit(4, 5, true), w)).toBeNull();
    const thug = w.riders.findIndex((r) => r.thug);
    expect(speaker(hit(0, thug, false), w)).toBeNull();
    w.riders[5].z = w.player.z + 60;
    expect(speaker(hit(0, 5, false), w)).toBeNull();
    w.riders[5].z = w.player.z - 30;
    expect(speaker(hit(0, 5, false), w)).toBeNull();
  });
});

/** A stand-in for the HUD's tags: one fake label per rider; each re-measure records [rider, line or '' for the name back]. */
function fakeTags() {
  const said: [number, string][] = [];
  const labels = Array.from({ length: 10 }, (_, i) => {
    const l = {
      textContent: `R${i}`,
      on: false,
      classList: { add: () => (l.on = true), remove: () => (l.on = false) },
    };
    return l;
  });
  const tags = {
    loud: -1,
    tag: (i: number) => labels[i],
    measure: (i: number) => said.push([i, labels[i].on ? labels[i].textContent : '']),
  };
  return { tags: tags as unknown as Tags, said, labels, loud: () => tags.loud };
}

/** Steps the world `secs` seconds, ticking the talk each tick. */
function run(w: World, talk: Talk, secs: number): void {
  const end = w.time + secs;
  while (w.time < end) {
    w.step();
    w.events.length = 0;
    talk.tick();
  }
}

describe('Talk', () => {
  it('one line at a time, the field quiet for a while after it, the same rival quieter for longer', async () => {
    const w = raceNear();
    const { tags, said, labels, loud } = fakeTags();
    const talk = new Talk(tags, w);
    await new Promise((r) => setTimeout(r, 50)); // the language's lines arrive
    // a moment beats a hit on the same tick
    talk.note(hit(0, 3, false));
    talk.note({ type: 'trait', rider: 3, trait: 'grudge' });
    talk.tick();
    expect(said).toHaveLength(1);
    expect(said[0][0]).toBe(3);
    expect(said[0][1]).toBe("You'll pay for that!");
    expect(loud()).toBe(3);
    // too soon for anyone
    talk.note(hit(0, 5, false));
    talk.tick();
    expect(said).toHaveLength(1);
    // the line is taken down when its time is up
    run(w, talk, SHOW + 0.1);
    expect(said[said.length - 1]).toEqual([3, '']);
    expect(labels[3].textContent).toBe('R3');
    expect(loud()).toBe(-1);
    // after the gap another rival may speak, but not the same one yet
    run(w, talk, GAP - SHOW);
    near(w);
    talk.note(hit(0, 3, false));
    talk.tick();
    expect(said.filter(([, l]) => l)).toHaveLength(1);
    talk.note(hit(0, 5, false));
    talk.tick();
    expect(said.filter(([, l]) => l).map(([i]) => i)).toEqual([3, 5]);
    // and the first rival again once its own wait is over
    run(w, talk, PER);
    near(w);
    talk.note(hit(0, 3, false));
    talk.tick();
    expect(said.filter(([, l]) => l).map(([i]) => i)).toEqual([3, 5, 3]);
  });
});
