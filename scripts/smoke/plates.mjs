// §3.3.279: the race HUD's plates against each other on a phone held upright. Playgama's QA of r72 found the green
// division plate's corner on the money's: 2 px, and a required item of theirs.

/** The page sizes a phone held upright comes in; the HUD's own steps are at 359 and 559 px (src/style.hud.css). */
export const UPRIGHT = [
  [320, 568],
  [359, 640],
  [360, 640],
  [384, 636],
  [390, 844],
  [430, 932],
  [559, 900],
];

/**
 * In the page, in a race: the plates at their fullest (a seven-figure balance, nine health pips, three wanted stars) and
 * the division plate with `text` and its second line, then put back. `hits`: what lies on what; `gap`: the least room
 * between the division plate and the money; `low`: where its second line ends, as a share of the height.
 */
export function plates(text = '', extra = '') {
  const $ = (s) => document.querySelector(s);
  const keep = ['.cash', '.hp', '.heat', '.league'].map((s) => [$(`#hud ${s}`), $(`#hud ${s}`).innerHTML]);
  const [cash, hp, heat, league] = keep.map(([e]) => e);
  cash.textContent = '$9,876,543';
  hp.innerHTML = '<i class="on"></i>'.repeat(9);
  heat.innerHTML = `<i>${$('#hud .inc').innerHTML}</i>`.repeat(3);
  const line = text || league.firstChild?.textContent || '';
  const more = extra || league.querySelector('small')?.textContent || 'x';
  league.textContent = line;
  league.appendChild(document.createElement('small')).textContent = more;
  const anims = [league, ...league.children].flatMap((e) => e.getAnimations());
  const was = anims.map((a) => [a, a.playState, a.currentTime]);
  for (const a of anims) {
    a.pause();
    a.currentTime = 1000; // up, and the second line not folded yet
  }
  const names = ['.place b', '.place span', '.hp', '.pausebtn', '.prog', '.heat', '.cash', '.league', '.league small'];
  const at = [...names.map((n) => [n, $(`#hud ${n}`)]), ['.mutebtn', $('.mutebtn')]]
    .filter(([, e]) => e?.getClientRects().length)
    .map(([n, e]) => [n, e.getBoundingClientRect()]);
  const hits = [];
  at.forEach(([n, p], i) => {
    for (const [m, q] of at.slice(i + 1)) {
      const w = Math.min(p.right, q.right) - Math.max(p.left, q.left);
      const h = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top);
      if (w > 0.5 && h > 0.5) hits.push(`${n} on ${m} ${w.toFixed(0)}x${h.toFixed(0)}`);
    }
  });
  const by = Object.fromEntries(at);
  const out = {
    n: at.length,
    hits,
    gap: by['.league'].top - by['.cash'].bottom,
    low: by['.league small'].bottom / innerHeight,
    wide: Math.max(by['.league'].right, by['.league small'].right) - innerWidth,
  };
  for (const [a, state, time] of was) {
    a.currentTime = time;
    if (state === 'running') a.play();
  }
  for (const [e, html] of keep) e.innerHTML = html;
  return out;
}
