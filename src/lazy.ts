// T02 (§3.3.118): every chunk the game fetches on demand comes through `load`. Before this there were five
// ways of handling a failed fetch (§3.3.117), and the title card's pages had none: a failed tap was an
// unhandled rejection and the button did nothing. Now a fetch that fails is tried once more; failing again
// it counts in `loadErrors` (telemetry's asset_load_error_count), is reported once as `error_report
// {kind: 'lazy_load', what}` and, when it was something the player asked for, says so on screen
// (src/view/loadNote.ts). `load` never rejects: it resolves null, the caller stays where it was, and the
// button that asked can be tapped again. No view and no telemetry in here (main.ts wires `onLazyFail`),
// so the sim-free modules that fetch chunks (src/raceEnd.ts, src/platform.ts, src/i18n/) can use it.

import { loadErrors } from './loadErrors';

/**
 * What a chunk that failed twice does beyond the count. `loud`: the player asked for it (a page, a screen)
 * and is told; quiet ones (an extra the game does without: scenery, a podium, a language's words) are
 * only reported. `retry`: a way to try again where there is no button to tap (the results screen).
 */
export type LazyFail = (what: string, loud: boolean, retry?: () => void) => void;

let failed: LazyFail = () => {};

/** Set what a failed chunk does (main.ts: report it, and show the note when loud). */
export function onLazyFail(f: LazyFail): void {
  failed = f;
}

export interface LoadOpts {
  /** Show the note (default). False: an extra the game does without; reported, not shown. */
  loud?: boolean;
  /** The note's "try again", where nothing else on screen can ask again. */
  retry?: () => void;
}

/** §3.3.216: how long a chunk may take, both attempts together, ms. A stalled request would otherwise hold whoever
 *  waits for it for as long as the browser does. What comes later is there for the next ask. */
const LATE = 8000;
/** The pause before the second attempt, and after a failure the first of the growing rests, ms. */
const AGAIN = 500;
const REST = 1000;
const MOST = 30_000;
/** §3.3.216: the chunks that failed, by name: how often in a row, and until when a quiet ask is not worth a request
 *  (a race asks for its words at every line). A tap always asks. Emptied by the player's own "try again". */
export const cold = new Map<string, { n: number; until: number }>();

/** X02: the chunks nobody has answered for in `LATE` ms. The browser keeps one request for all who import a chunk, so
 *  asking again for one of these sends nothing. */
const hung = new Set<string>();

/** X02: the quiet fetches under way: all who ask for one share it, until the player lets go of it (`renew`). */
const flying = new Map<string, Promise<unknown>>();

/** Whether a chunk is `hung`: the next tap that needs a chunk lets go first. */
export const stuck = (): boolean => hung.size > 0;

/** X02: let go of every request under way, so that the next ask is a new one on the wire: `stop` is the only way to
 *  end a hung import (docs/轮次, X02). What else was loading asks again by itself. For the player's own tap only. */
export function renew(): void {
  cold.clear();
  flying.clear();
  hung.clear();
  globalThis.stop?.();
}

const wait = (ms: number): Promise<void> => new Promise((ok) => setTimeout(ok, ms));

/** Fetch `imp` (a dynamic import, or several), once more if it fails; null if both fail, or in `LATE` ms.
 *  Never rejects. */
export function load<T>(what: string, imp: () => Promise<T>, opts: LoadOpts = {}): Promise<T | null> {
  const loud = opts.loud ?? true;
  if (loud && stuck()) renew();
  const on = loud ? null : flying.get(what);
  if (on) return on as Promise<T | null>;
  if (!loud && Date.now() < (cold.get(what)?.until ?? 0)) return Promise.resolve(null);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const got = imp()
    .catch(() => wait(AGAIN).then(imp))
    .then((m) => {
      cold.delete(what); // late or not
      return m;
    })
    .finally(() => {
      clearTimeout(timer);
      hung.delete(what);
    });
  const late = new Promise<never>((_, no) => {
    timer = setTimeout(() => {
      hung.add(what);
      no();
    }, LATE);
  });
  const p = Promise.race([got, late]).catch(() => {
    const n = (cold.get(what)?.n ?? 0) + 1;
    cold.set(what, {
      n,
      until: Date.now() + Math.min(MOST, REST * 2 ** (n - 1)),
    });
    loadErrors.n++;
    try {
      failed(what, loud, opts.retry);
    } catch {
      // telling about it must not turn into the rejection this is here to stop
    }
    return null;
  });
  if (!loud) {
    flying.set(what, p);
    void p.then(() => flying.get(what) === p && flying.delete(what));
  }
  return p;
}
