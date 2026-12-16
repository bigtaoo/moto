// T17 (§3.3.142): where the other humans are once they are out of sight. A human past the tags' draw range
// ahead, or behind the camera, gets a small chip on the edge of the screen on their side of the road -- the
// top of the edge for one ahead, the bottom for one behind -- with how far they are. Never in the middle of
// the road the player reads and never on their rider (CLAUDE.md); within sight the name tag says it all.

import type { RaceStart } from '../../server/mpProtocol';
import type { World } from '../sim/world';
import { gone, seatRider } from '../sim/seats';
import { icon } from '../view/icons';
import { tl } from '../i18n/late';

/** Ahead past this the rider is beyond their tag (src/view/hudtags.ts draws up to 45 m): the chip takes over. */
export const EDGE_AHEAD = 40;
/** Behind past this the rider is out of the camera's view. */
export const EDGE_BEHIND = -5;
/** The distance shown moves in steps this big, so the chip rewrites itself a few times a second at most. */
const STEP = 5;

interface Edge {
  seat: number;
  el: HTMLElement;
  /** What it says now and where it stands now, so an unchanged frame touches nothing. */
  shown: string;
  where: string;
}

export class Edges {
  private readonly box: HTMLElement;
  private readonly edges: Edge[];

  constructor(
    app: HTMLElement,
    private readonly world: () => World,
    private readonly start: RaceStart,
  ) {
    this.box = document.createElement('div');
    this.box.className = 'mpedges';
    this.edges = start.humans
      .filter((s) => s !== start.seat)
      .map((seat) => {
        const el = document.createElement('div');
        el.className = 'mpedge';
        this.box.appendChild(el);
        return { seat, el, shown: '', where: '' };
      });
    app.appendChild(this.box);
  }

  /** After each frame: which chips stand where, saying what. */
  update(): void {
    const w = this.world();
    const me = seatRider(w, this.start.seat);
    let ups = 0;
    let downs = 0;
    for (const e of this.edges) {
      const r = seatRider(w, e.seat);
      const dz = r.z - me.z;
      const show = !gone(r) && !r.finished && (dz > EDGE_AHEAD || dz < EDGE_BEHIND);
      let where = '';
      if (show) {
        const side = r.x < me.x ? 'l' : 'r';
        const ahead = dz > 0;
        // two on the same corner stack, the second a row further in
        const row = ahead ? ups++ : downs++;
        where = `${side}${ahead ? 'u' : 'd'}${row}`;
      }
      if (where !== e.where) {
        e.where = where;
        e.el.className = where ? `mpedge on ${where.slice(0, 2)} row${where.slice(2)}` : 'mpedge';
      }
      if (!show) continue;
      const m = Math.max(STEP, Math.round(Math.abs(dz) / STEP) * STEP);
      const text = `${e.seat}:${m}`;
      if (text !== e.shown) {
        e.shown = text;
        const name = tl('mpRider', { n: String(this.start.tags[e.seat] ?? 0) });
        e.el.innerHTML = `${icon('up')}<span><b></b><small>${tl('mpMeters', { n: m })}</small></span>`;
        (e.el.querySelector('b') as HTMLElement).textContent = name;
      }
    }
  }

  dispose(): void {
    this.box.remove();
  }
}
