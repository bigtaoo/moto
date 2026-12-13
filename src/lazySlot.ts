// T02 (§3.3.118): one thing that lives in a chunk of its own and is made once it is in -- the garage screen,
// the pause menu. `get` fetches it through src/lazy.ts (once more on a failure, then the note), keeps it
// once made, and after a failure starts afresh on the next ask, so a race start that could not fetch the
// garage tries again at the next one. Never rejects: null is "not here, the player stays where they were".

import { load } from './lazy';

export class LazySlot<T> {
  /** The thing, once made. */
  value: T | null = null;
  private wait: Promise<T | null> | null = null;

  /** `what`: its name in the failure report. `make`: fetch the chunk and make the thing. */
  constructor(
    private readonly what: string,
    private readonly make: () => Promise<T>,
  ) {}

  /** The thing, fetched and made the first time. `loud`: a failure is told on screen (the player asked);
   *  `retry`: what its "try again" does. A fetch already on its way is shared, with its own say on both. */
  get(loud = true, retry?: () => void): Promise<T | null> {
    this.wait ??= load(this.what, this.make, { loud, retry }).then((v) => {
      if (v === null)
        this.wait = null; // the next ask tries again
      else this.value ??= v;
      return this.value;
    });
    return this.wait;
  }
}
