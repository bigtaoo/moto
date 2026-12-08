// What the game flow wants heard, said without knowing how it sounds (S02): a purchase or a payout cues
// the coin, and the view's audio (src/view/audio.ts) is the one listening. The flow layer never reaches
// into the view for a sound.

export type Cue = 'coin';

const ears: ((c: Cue) => void)[] = [];

/** Listen for every cue (the view's sound does, once). */
export function hear(f: (c: Cue) => void): void {
  ears.push(f);
}

/** Say a cue to whoever listens; with nobody listening (a test, a script) it is dropped. */
export function cue(c: Cue): void {
  for (const f of ears) f(c);
}
