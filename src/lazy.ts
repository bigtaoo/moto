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

/** Fetch `imp` (a dynamic import, or several), once more if it fails; null if both fail. Never rejects. */
export function load<T>(what: string, imp: () => Promise<T>, opts: LoadOpts = {}): Promise<T | null> {
  return imp()
    .catch(() => imp())
    .catch(() => {
      loadErrors.n++;
      try {
        failed(what, opts.loud ?? true, opts.retry);
      } catch {
        // telling about it must not turn into the rejection this is here to stop
      }
      return null;
    });
}

/**
 * `imp`, resolved only once the current language's late words are in too (src/i18n/late.ts): for a screen
 * whose text is in the late tables (since §3.3.118 the garage, the menu, the launch, the podium, the scenes,
 * the daily page), so it never draws in English first. The words come in by import, so the table stays out
 * of the first screen.
 */
export function withLate<T>(imp: () => Promise<T>): () => Promise<T> {
  return () => Promise.all([imp(), import('./i18n/late').then((l) => l.loadLate())]).then(([m]) => m);
}
