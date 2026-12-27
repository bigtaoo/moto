// §3.3.210: the one thing the lobby asks for, on the line over the departments. A career older than the lab
// finds a dozen doors open at once, each with a ring and most with a dot: one of them is ringed, the next in the
// registry's order, and a blue sign names it until four have been through. From then on the line says
// where the money goes next: of the steps in reach (src/lab/core/gap.ts) the one that raises power most for its
// cash (§3.3.260), its price and the power it leads to. Both are read from what is there already; nothing is stored for them.

import { num } from '../../i18n';
import { coreWord, loadWords, wordsOf } from '../../i18n/lab';
import type { LobbyKey } from '../../i18n/lab/lobby/en.lobby';
import type { DeptId, Host } from '../../lab/core/dept';
import { doorsOf } from '../../lab/core/doors';
import { waysOf, type Way } from '../../lab/core/gap';
import { power } from '../../lab/core/power';
import type { Lab } from '../../lab/core/run';
import type { Save } from '../../meta';
import { DEPT_AT } from '../../opens';
import { deptOn } from '../../remote';
import { icon } from '../icons';
import { deptIcon } from './deptIcons';
import { price } from './gapRow';

const w = wordsOf<LobbyKey>('lobby');

/** The most doors ringed at once: what a race opens at the most (`MOST_NEW`, src/lab/lobby/rules.ts). */
const RINGS = 2;
/** The tour is over once so many doors have been through: the player knows what a plate is. */
const TOUR = 4;

const unseen = (open: readonly DeptId[], seen: readonly DeptId[]): DeptId[] => open.filter((id) => !seen.includes(id));

/** Each open plate's mark: a ring on a door not been through yet, a dot where something waits behind a known one. */
export function marks(
  open: readonly DeptId[],
  seen: readonly DeptId[],
  dot: (id: DeptId) => number,
): Map<DeptId, string> {
  const left = unseen(open, seen);
  const ringed = left.length > RINGS ? left.slice(0, 1) : left;
  return new Map(
    open.map((id) => [id, ringed.includes(id) ? ' fresh' : seen.includes(id) && dot(id) > 0 ? ' has' : '']),
  );
}

/** The door to go through next, while most are still new. */
export function tour(
  open: readonly DeptId[],
  seen: readonly DeptId[],
): { id: DeptId; seen: number; all: number } | null {
  const left = unseen(open, seen);
  const been = open.length - left.length;
  return left.length > RINGS && been < TOUR ? { id: left[0], seen: been, all: open.length } : null;
}

/** The race that opens the next door, or 0 when no more will by a count of races (the licence and the training ground
 *  go by rules of their own). */
export function nextDoor(races: number): number {
  const at = (Object.keys(DEPT_AT) as DeptId[]).filter(deptOn).map((id) => DEPT_AT[id] ?? 0);
  const next = at.filter((n) => n > races);
  return next.length ? Math.min(...next) : 0;
}

/** The step to spend on next: of those that take cash and are in reach the one with the most power for the cash, the
 *  cheaper of two alike; or else the first of any. The cheapest is a poor buy late on: from 70 hours the same cash
 *  gave 5 to 25 times the power elsewhere (§3.3.260). */
export function best(lab: Lab, save: Save, now: number): Way | null {
  const ways = waysOf(lab, save, now);
  const mine = power(lab, save, now);
  let top: Way | null = null;
  let most = 0;
  for (const x of ways) {
    const { cash } = x.step.cost;
    if (x.short || !cash) continue;
    const gain = (x.after - mine) / cash;
    if (gain > most) [top, most] = [x, gain];
  }
  return top ?? ways[0] ?? null;
}

/** The line, or null when there is nothing to say. Waits for the words of the department it names. */
export async function nextLine(lab: Lab, host: Host, now: number): Promise<HTMLElement | null> {
  const { save } = host;
  const el = document.createElement('button');
  const t = tour(
    lab.doors(save, now).map((s) => s.id),
    doorsOf(save).seen,
  );
  if (t) {
    el.className = 'labtour';
    el.innerHTML = `${deptIcon(t.id)}<b>${w('tour', { dept: w(t.id as LobbyKey) })}</b><em>${t.seen}/${t.all}</em>${icon('play')}`;
    el.onclick = () => host.go(t.id);
    return el;
  }
  const x = best(lab, save, now);
  if (!x) return null;
  await loadWords(x.id);
  el.className = 'labspend';
  el.innerHTML =
    `<small>${w('spend')}</small><span>${deptIcon(x.id)} ${x.step.name()}</span>` +
    `<b>${coreWord('power')} ${num(power(lab, save, now))} → ${num(x.after)}</b><em${x.short ? '' : ' class="can"'}>${price(x.step.cost)}</em>`;
  el.onclick = () => host.go(x.id);
  return el;
}
