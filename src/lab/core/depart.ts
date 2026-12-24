// §3.3.219: how the tower, the hunt and the league set off. Their results have had events of their own from the
// start, so a race left half way was in no number at all.
import { event } from '../../funnel';
import { type Free, freeHook } from '../../free';

/** Ride `f`; the game being elsewhere, or not there yet, is false and no race. */
export function depart(mode: 'tower' | 'hunt' | 'league', f: Free): boolean {
  const on = !!freeHook.go?.(f);
  if (on) event('side_start', { mode });
  return on;
}
