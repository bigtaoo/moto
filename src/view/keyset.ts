// The second key preset (S11), in its own chunk: only a player who picked it loads it, at boot or on the
// settings' second page. It rewrites view/input.ts's key table in place.

import { CODES } from './input';

/**
 * S11: the key presets. 0: A/D, J, S, T as above. 1: Z slap, X brake, C taunt, and A/D/S/J/T do nothing.
 * The arrows, Space and P are in both, so every hint that names them is right whichever is picked.
 */
export function setKeyset(n: number): void {
  const z = n === 1;
  for (const [c, k] of [
    ['KeyA', 'a'],
    ['KeyD', 'd'],
    ['KeyS', 's'],
    ['KeyJ', 'j'],
    ['KeyT', 't'],
  ])
    CODES[c] = z ? '' : k;
  for (const [c, k] of [
    ['KeyZ', 'j'],
    ['KeyX', 's'],
    ['KeyC', 't'],
  ])
    if (z) CODES[c] = k;
    else delete CODES[c];
}
