// What the checks found, held against their limits (§3.3.220): the worst life of each player, how much room is left
// there, and how many of the lives are over.

import { CHECKS, type Mark } from './checks';
import { type Cast, JUDGED } from './lives';

export interface Verdict {
  id: number;
  name: string;
  who: string;
  /** False: a department it needs is not built, so it is answered and not judged. */
  asked: boolean;
  /** The check is about this player: over the limit turns it red. The others are answered and only looked at. */
  binds: boolean;
  ok: boolean;
  /** One a mark. */
  found: string[];
}

/** Room left before the nearer limit; below 0 it is over. */
export const room = (m: Mark): number =>
  Math.min((m.most ?? Number.POSITIVE_INFINITY) - m.have, m.have - (m.least ?? Number.NEGATIVE_INFINITY));

const short = (n: number): string => (Number.isInteger(n) ? `${n}` : n.toFixed(Math.abs(n) < 10 ? 2 : 1));

function worst(lives: Mark[][], k: number): { ok: boolean; line: string } {
  const of = lives.map((l) => l[k]);
  const m = of.reduce((a, b) => (room(b) < room(a) ? b : a));
  const over = of.filter((x) => !(room(x) >= 0)).length;
  const some = lives.length > 1 ? `，${lives.length} 次里 ${over} 次过线` : '';
  const at = m.at && (over || m.have) ? `（${m.at}）` : '';
  return { ok: !over, line: `${over ? '✗ ' : ''}${m.what} ${short(m.have)}${at}，余 ${short(room(m))}${some}` };
}

/** Every check asked of one player. A check that is not about this player is left out. */
export function judge(c: Cast, has: ReadonlySet<string>): Verdict[] {
  return CHECKS.filter((q) => !q.only || q.only === c.who).map((q) => {
    const lives = q.marks(c);
    const found = lives[0].map((_, k) => worst(lives, k));
    return {
      id: q.id,
      name: q.name,
      who: c.who,
      asked: q.needs.every((n) => has.has(n)),
      binds: c.who === (q.only ?? JUDGED) || c.who === q.also,
      ok: found.every((f) => f.ok),
      found: found.map((f) => f.line),
    };
  });
}
