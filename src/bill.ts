// What the results card's bill shows with its details closed (S09). The whole bill used to come up at
// once -- eight or nine rows of numbers -- whatever the race had been. Now the closed card shows the
// prize, the two lines that paid the most besides it, and the total; every line stays in the details.

import type { RaceResult } from './view/results';

export type LineKey = 'prize' | 'kos' | 'shoves' | 'grudgeKos' | 'fines' | 'bounty' | 'adBonus' | 'firstWin';

export interface BillLine {
  key: LineKey;
  /** What the line paid; fines are negative. */
  pay: number;
}

/** How many lines besides the prize the closed bill shows. */
export const HIGHLIGHTS = 2;

/** How long the total takes to count up, in ms. */
export const ROLL_MS = 900;

/**
 * Every money line of the race's bill, in the order the full bill lists them. The prize and the KOs are
 * always there (a zero says something); the rest only when the race had any.
 */
export function billLines(res: RaceResult): BillLine[] {
  const out: BillLine[] = [
    { key: 'prize', pay: res.prize },
    { key: 'kos', pay: res.koBonus },
  ];
  if (res.shoves) out.push({ key: 'shoves', pay: res.shoveBonus });
  if (res.grudgeKos) out.push({ key: 'grudgeKos', pay: res.grudgeBonus });
  if (res.fines) out.push({ key: 'fines', pay: -res.fines });
  if (res.feud.out.cash) out.push({ key: 'bounty', pay: res.feud.out.cash });
  if (res.doubled) out.push({ key: 'adBonus', pay: res.earned / 2 });
  if (res.daily.firstWin) out.push({ key: 'firstWin', pay: res.daily.firstWin });
  return out;
}

/** The prize and the `n` biggest earners after it, in the bill's own order: the closed card's lines. */
export function highlights(lines: BillLine[], n = HIGHLIGHTS): BillLine[] {
  const top = lines
    .filter((l) => l.key !== 'prize' && l.pay > 0)
    .sort((a, b) => b.pay - a.pay)
    .slice(0, n);
  return lines.filter((l) => l.key === 'prize' || top.includes(l));
}

/** The total as it counts up from `from` to `to`, `ms` into the roll: fast at first, settling on the end. */
export function rollAt(from: number, to: number, ms: number, dur = ROLL_MS): number {
  if (ms >= dur) return to;
  const k = Math.max(0, ms) / dur;
  return Math.round(from + (to - from) * (1 - (1 - k) * (1 - k) * (1 - k)));
}
