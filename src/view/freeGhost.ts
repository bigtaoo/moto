// S15 (§3.3.112): the ghost's part of the free race page (src/view/scenes.ts). A switch for "race your
// ghost" (the free races and the daily both), the best time on each stage that has a ghost, a line when the
// tracks were rebuilt under the old ones, and a box for a friend's challenge code.
//
// A code for a free race takes the player to that stage on the friend's road; one for the daily is taken
// on by riding today's daily. One for a stage the player has not reached yet, or a day gone by, says so.

import { tl } from '../i18n/late';
import { ghostStore, slotOf, trackOf } from '../ghostStore';
import { dareCode, ghostNews, payloadDare, readDare, secs, type Dare } from '../challenge';
import { today } from '../daily';
import { t } from '../i18n';
import '../style.ghost.css';
import { need } from './dom';

export interface Stage {
  div: number;
  tier: number;
  road?: number;
}

/** The best time on a stage, for its tile: '' when it has no ghost. */
export function ghostMark(s: Stage): string {
  const g = ghostStore().peek(slotOf(s, false));
  return g ? `<em class="gmark">${tl('ghostBest', { t: secs(g.s) })}</em>` : '';
}

/** A dare that came with the game (its payload) is put in the box once a page load. */
let offered = false;

export function ghostBlock(): string {
  const st = ghostStore();
  return `<div class="gbox">
    ${st.stale ? `<p class="ptip">${tl('ghostStale')}</p>` : ''}
    <button class="opt gon${st.on ? '' : ' off'}"><span>${tl('ghostRace')}</span><b>${t(st.on ? 'on' : 'off')}</b></button>
    <form class="dare"><input name="c" maxlength="40" autocomplete="off" spellcheck="false"
      placeholder="${tl('dareCode')}" aria-label="${tl('dareCode')}"><button class="bet">${tl('dareGo')}</button></form>
    <p class="ptip dmsg"></p>
  </div>`;
}

/** Wire the block: the switch, and the code box (`go`: off to a free race on the dared stage). */
export function wireGhost(el: HTMLElement, open: Stage[], go: (s: Stage) => void): void {
  const st = ghostStore();
  st.stale = false; // said once
  const sw = need<HTMLButtonElement>(el, '.gon');
  sw.onclick = () => {
    st.on = !st.on;
    sw.classList.toggle('off', !st.on);
    need(sw, 'b').textContent = t(st.on ? 'on' : 'off');
  };
  const form = need<HTMLFormElement>(el, '.dare');
  const input = need<HTMLInputElement>(form, 'input');
  const msg = need<HTMLElement>(el, '.dmsg');
  const take = (d: Dare | null): void => {
    if (!d) return void (msg.textContent = tl('dareBad'));
    if (d.daily) {
      if (d.seed !== today()) return void (msg.textContent = tl('dareOld'));
      ghostNews.dare = d;
      return void (msg.textContent = tl('dareDaily', { n: d.val }));
    }
    const at = open.find((s) => trackOf(s) === d.div && s.tier === d.tier);
    if (!at) return void (msg.textContent = tl('dareLocked'));
    ghostNews.dare = d;
    go(at);
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    take(readDare(input.value));
  };
  if (!offered) {
    offered = true;
    const d = payloadDare();
    if (d) {
      input.value = dareCode(d);
      msg.textContent = tl('dareIn');
    }
  }
}
