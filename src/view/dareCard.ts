// S15 (§3.3.112): what a free race's or daily's results card says about the ghost and a friend's dare, and
// its "challenge a friend" button. They go in under the card's subtitle line and after its buttons, put in
// after the card is drawn (src/view/resultsScreen.ts), so src/view/sideResults.ts stays as it was.
//
// The button copies a line of text with the race's code in it and, on Playgama, a link that brings the
// friend in with it (§3.3.177). Playgama has no share sheet, so the line is copied (the Bridge's clipboard,
// or the browser's) and shown on the card as well, for a player whose copy did not take to select by hand.

import { tl } from '../i18n/late';
import { num } from '../i18n';
import { dareLink, ghostNews, secs, type News } from '../challenge';
import { live } from '../platform';
import { ghostStore } from '../ghostStore';
import '../style.ghost.css';

/** The line under the subtitle: the run against the ghost, and against a dare. */
function line(n: News): string {
  const out: string[] = [];
  const st = ghostStore();
  if (st.stale) out.push(tl('ghostStale')); // the free race page says it too; whichever comes first
  st.stale = false;
  if (n.was !== null && n.s > 0) {
    // ahead is more points on the day, and fewer ticks on a free race
    const d = n.daily ? n.s - n.was : n.was - n.s;
    const by = n.daily ? num(Math.abs(d)) : tl('unitS', { n: secs(Math.abs(d)) });
    out.push(d === 0 ? tl('ghostTie') : tl(d > 0 ? 'ghostAhead' : 'ghostBehind', { v: by }));
  } else if (n.s > 0) out.push(tl('ghostKept'));
  if (n.daily && n.top != null && n.s > 0) {
    // T12: the run it chased was another player's, one of the day's best (src/netGhost.ts)
    const d = n.s - n.top;
    out.push(d === 0 ? tl('topTie') : tl(d > 0 ? 'topAhead' : 'topBehind', { v: num(Math.abs(d)) }));
  }
  if (n.dare) {
    const v = n.daily ? num(n.dare.val) : tl('unitS', { n: secs(n.dare.val) });
    out.push(tl(n.dare.beat ? 'dareBeat' : 'dareShort', { v }));
  }
  return out.join(' · ');
}

async function copy(text: string): Promise<boolean> {
  try {
    const b = live();
    if (b?.clipboard?.write) {
      await b.clipboard.write(text);
      return true;
    }
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** Put the ghost's line and the challenge button on a drawn free (`name`: the stage) or daily card. */
export function addDare(card: HTMLElement, name: string): void {
  const n = ghostNews.last;
  ghostNews.last = null; // one card's news
  if (!n) return;
  const said = line(n);
  if (said) {
    const p = document.createElement('div');
    p.className = 'sub gline';
    p.textContent = said;
    card.querySelector('.sub')?.after(p);
  }
  if (!n.code) return;
  const code = n.code;
  const text =
    (n.daily ? tl('dareTextDaily', { n: num(n.s), code }) : tl('dareTextFree', { t: secs(n.s), stage: name, code })) +
    dareLink(code);
  const btn = document.createElement('button');
  btn.className = 'shift dareme';
  btn.textContent = tl('dareMe');
  const out = document.createElement('p');
  out.className = 'dareout';
  btn.onclick = () => {
    void copy(text).then((ok) => {
      btn.textContent = ok ? tl('dareCopied') : tl('dareCopyHand');
      out.textContent = text;
    });
  };
  (card.querySelector('.acts') ?? card).append(btn, out);
}
