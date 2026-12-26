// X06: a number with a digit or two after the point, as the player's language writes it. A formatter costs far more to
// make than to use, and the lab's pages made one for every number on them: they are kept here.

import { getLang } from '../../i18n';

const made = new Map<string, Intl.NumberFormat>();

/** `n` with at most `digits` after the point; `signDisplay`: whether a plus is said. */
export function most(n: number, digits: number, signDisplay: 'auto' | 'always' = 'auto'): string {
  const key = `${getLang()} ${digits} ${signDisplay}`;
  let f = made.get(key);
  if (!f) {
    f = new Intl.NumberFormat(getLang(), { maximumFractionDigits: digits, signDisplay });
    made.set(key, f);
  }
  return f.format(n);
}

export const one = (n: number): string => most(n, 1);
