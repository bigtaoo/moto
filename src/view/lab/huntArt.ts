// G21: the week's boss as the hunt's page shows it: a wanted poster with the rider's own face (./crewArt.ts) under a
// crown; the examiner with a whistle and a cap instead.

import { portrait } from './crewArt';

const crown =
  '<path d="M13 14l4 9h30l4-9-10 5-9-11-9 11z" fill="#ffd23c"/><path d="M17 23h30v5H17z" fill="#f2a51e"/><circle cx="32" cy="25.500" r="1.800" fill="#d23c3c"/>';
const cap =
  '<path d="M14 24q0-16 18-16t18 16z" fill="#2f5fb0"/><path d="M12 24h40l4 5H22z" fill="#1f3f78"/><circle cx="32" cy="16" r="3" fill="#ffd23c"/>';

/** The poster's picture: rider `who`, or the examiner in their place. */
export const poster = (who: number, judge: boolean): string =>
  `<span class="huposter"><i></i>${portrait(who, false)}<svg class="huhat" viewBox="0 0 64 34" aria-hidden="true"><g stroke="#1b1b1b" stroke-width="2.200" stroke-linejoin="round">${
    judge ? cap : crown
  }</g></svg></span>`;

/** The week's sum on its way over the three lines: a rail that ends at the last. */
export function rail(sum: number, lines: readonly number[]): string {
  const of = lines[lines.length - 1];
  const at = (n: number): string => `${Math.min(100, (100 * n) / of).toFixed(1)}%`;
  return `<div class="hurail"><i style="width:${at(sum)}"></i>${lines
    .map((l) => `<b class="${sum >= l ? 'ok' : ''}" style="left:${at(l)}"></b>`)
    .join('')}</div>`;
}
