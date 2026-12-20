// What scripts/ui_audit/measure.mjs reads off one screen (U01, §3.3.149). `probe` runs in the page: it is
// sent over as its own source text, so it may use nothing from this file but itself.
//
// The screen is the layer on top at the middle of the page (a page over the card, the card, the launch;
// the race's HUD when nothing is over it), and everything is counted inside that layer only -- the title card
// under an open page is not the screen the player is looking at.

/**
 * One screen's numbers:
 *  - `primary`: the main button's box (CSS px) and whether all of it is on the first screen, unscrolled;
 *  - `out`: buttons that cannot be brought whole into view -- scrolled to, they are still cut by the page's
 *    edge or by a box that clips them (a button under the fold of a list that scrolls is not out);
 *  - `small`: buttons whose short side is under 44 px;
 *  - `font`: the smallest font size of any text that shows, and that text;
 *  - `squeezed`: blocks of text of three lines or more with one word on every line but at most one ("Fahre 3 /
 *    freie / Rennen / zum / Thema" is one);
 *  - `overlap`: blocks of text that a button, another block of text or a small painted box lies over -- in
 *    the part of them that shows, and not counting what scrolls under a bar that stays put by design;
 *  - `scroll`: whether the page or anything on the screen scrolls up and down;
 *  - `green` (U02, §3.3.150): buttons painted solid in the guide sign's green -- a screen has one way on;
 *  - `yellow`: buttons with the yellow anywhere in their background -- yellow is state, never a button;
 *  - `things` (U03, §3.3.151): the separate things the first screen shows, unscrolled -- a button, a small
 *    painted box (a plate, a sign, a chip) or a block of text, counted once with all it holds. A box that
 *    holds two buttons or more is a board, not a thing: what is on it is counted instead.
 *  - `sub` (U05, §3.3.153): the lines the main button's sub-line runs to -- its `<small>`, or (the title before
 *    U05) the `.sub` line under it; 0 where it has none or it is empty;
 *  - `unnamed`: buttons with no words in them and no aria-label or title -- a sign nobody can read out.
 */
export function probe() {
  const W = innerWidth;
  const H = innerHeight;
  const hit = document.elementFromPoint(W / 2, H / 2);
  const root = hit?.closest('.launch, .overlay') ?? document.getElementById('hud') ?? document.body;
  const seen = new Map();
  const shows = (el) => {
    if (seen.has(el)) return seen.get(el);
    // checkVisibility also sees what a closed <details> holds: it keeps its boxes, under the rows after it
    let ok = el.getClientRects().length > 0 && el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    for (let e = el; ok && e && e !== root.parentElement; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.display === 'none' || Number(cs.opacity) < 0.05) ok = false;
    }
    seen.set(el, ok);
    return ok;
  };
  const box = (r) => ({ x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) });
  const words = (s) => s.trim().replace(/\s+/g, ' ').slice(0, 40);
  // two boxes cross when they share more than 2 px across and 40% of the shorter one's height (lines set
  // tight, like a calendar's day over its date, touch by a few px and are not counted)
  const cut = (a, b) =>
    Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 &&
    Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.4 * Math.min(a.bottom - a.top, b.bottom - b.top);
  // the part of the page an element can show in: the viewport, cut by every box above it that clips (and, for
  // a block's own lines, by the block itself: an ellipsis row hides what runs past its end, U03)
  const view = (el, self = false) => {
    let v = { left: 0, top: 0, right: W, bottom: H };
    // a fixed box (the title's corner, U05) is not clipped by the boxes it sits in, up to one that holds it
    let fixed = !self && getComputedStyle(el).position === 'fixed';
    for (let e = self ? el : el.parentElement; e && e !== document.documentElement; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (fixed && cs.transform === 'none' && cs.filter === 'none' && cs.contain === 'none') continue;
      fixed = cs.position === 'fixed';
      if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue;
      const c = e.getBoundingClientRect();
      v = {
        left: Math.max(v.left, c.left),
        top: Math.max(v.top, c.top),
        right: Math.min(v.right, c.right),
        bottom: Math.min(v.bottom, c.bottom),
      };
    }
    return v;
  };
  const clip = (r, v) => {
    const c = {
      left: Math.max(r.left, v.left),
      top: Math.max(r.top, v.top),
      right: Math.min(r.right, v.right),
      bottom: Math.min(r.bottom, v.bottom),
    };
    return c.right > c.left && c.bottom > c.top ? c : null;
  };
  // the bar a thing rides in that stays put while the rest scrolls under it (a sticky main button)
  const pinned = (el) => {
    for (let e = el; e && e !== root; e = e.parentElement)
      if (/sticky|fixed/.test(getComputedStyle(e).position)) return e;
    return null;
  };
  // ---- buttons
  const buttons = [...root.querySelectorAll('button, a[href], [role=button], summary, select, input')].filter(
    (b) => shows(b) && b.getBoundingClientRect().width > 0,
  );
  const pb = buttons.find((b) => b.matches('button.primary, .again'));
  let primary = null;
  if (pb) {
    const r = pb.getBoundingClientRect();
    primary = { ...box(r), in: r.top >= -1 && r.left >= -1 && r.bottom <= H + 1 && r.right <= W + 1 };
  }
  // the main button's one sub-line, and how many lines it takes (words whose boxes start on a new row)
  const subEl =
    pb && (pb.querySelector('small') ?? (pb.nextElementSibling?.matches('.sub') ? pb.nextElementSibling : null));
  let sub = 0;
  if (subEl?.textContent.trim() && shows(subEl)) {
    const rg = document.createRange();
    rg.selectNodeContents(subEl);
    const tops = [];
    for (const r of rg.getClientRects())
      if (r.width > 0 && !tops.some((t) => Math.abs(t - r.top) < r.height / 2)) tops.push(r.top);
    sub = tops.length;
  }
  const unnamed = buttons.filter(
    (b) => !b.textContent.trim() && !b.getAttribute('aria-label') && !b.getAttribute('title'),
  );
  const small = buttons.filter((b) => {
    const r = b.getBoundingClientRect();
    return Math.min(r.width, r.height) < 44;
  });
  // the road signs' two rules (docs/界面审計/落地方案.md §2.2); the token values, as computed styles give them
  const GREEN = 'rgb(31, 122, 58)';
  const YELLOW = 'rgb(242, 194, 48)';
  const green = buttons.filter((b) => getComputedStyle(b).backgroundColor === GREEN);
  const yellow = buttons.filter((b) => {
    const cs = getComputedStyle(b);
    return cs.backgroundColor === YELLOW || cs.backgroundImage.includes(YELLOW);
  });
  // every scroll position, to put back after the buttons have been scrolled to one by one
  const up = [];
  for (let e = root; e; e = e.parentElement) up.push(e);
  const scrollers = [document.scrollingElement, ...up, ...root.querySelectorAll('*')].filter(
    (e) => e && (e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1),
  );
  const kept = scrollers.map((e) => [e, e.scrollLeft, e.scrollTop]);
  const out = buttons.filter((b) => {
    b.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
    const r = b.getBoundingClientRect();
    const v = view(b);
    return v.left > r.left + 1 || v.top > r.top + 1 || v.right < r.right - 1 || v.bottom < r.bottom - 1;
  });
  for (const [e, x, y] of kept) {
    e.scrollLeft = x;
    e.scrollTop = y;
  }

  // ---- text: every shown text node, its words as boxes, gathered by the block that lays them out
  const blocks = new Map();
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let font = null;
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const el = n.parentElement;
    if (!el || !n.data.trim() || el.closest('svg, script, style') || !shows(el)) continue;
    const size = parseFloat(getComputedStyle(el).fontSize);
    if (!font || size < font.px) font = { px: size, text: words(n.data) };
    let blk = el;
    while (blk !== root && /^inline/.test(getComputedStyle(blk).display)) blk = blk.parentElement;
    if (!blocks.has(blk)) blocks.set(blk, []);
    // a word is a run of letters between spaces; in Chinese, Japanese and Thai every character is one
    const re = /[　-鿿가-힯฀-๿]|[^\s　-鿿가-힯฀-๿]+/g;
    for (let m = re.exec(n.data); m; m = re.exec(n.data)) {
      const range = document.createRange();
      range.setStart(n, m.index);
      range.setEnd(n, m.index + m[0].length);
      const r = range.getClientRects()[0];
      if (r && r.width > 0) blocks.get(blk).push(r);
    }
  }
  const lines = new Map();
  let squeezed = 0;
  const squeezedEx = [];
  for (const [blk, ws] of blocks) {
    const ls = [];
    for (const r of [...ws].sort((a, b) => a.top - b.top || a.left - b.left)) {
      const l = ls.at(-1);
      if (l && r.top < l.bottom - 2) {
        l.n++;
        l.left = Math.min(l.left, r.left);
        l.right = Math.max(l.right, r.right);
        l.bottom = Math.max(l.bottom, r.bottom);
      } else ls.push({ n: 1, left: r.left, right: r.right, top: r.top, bottom: r.bottom });
    }
    lines.set(blk, ls);
    if (ls.length >= 3 && ls.filter((l) => l.n > 1).length <= 1) {
      squeezed++;
      squeezedEx.push(words(blk.textContent));
    }
  }
  // what text must not lie under: buttons, other blocks' lines, small painted boxes (a meter, a badge)
  const painted = [...root.querySelectorAll('*')].filter((e) => {
    if (!shows(e) || e.closest('svg')) return false;
    const r = e.getBoundingClientRect();
    if (r.width * r.height > 0.25 * W * H || r.width < 4 || r.height < 4) return false;
    const cs = getComputedStyle(e);
    return cs.backgroundColor !== 'rgba(0, 0, 0, 0)' || parseFloat(cs.borderTopWidth) > 0;
  });
  let overlap = 0;
  const overlapEx = [];
  // hit-testing skips what lets taps through (the launch's meter and hint both do): let it all be hit
  const tapAll = document.createElement('style');
  tapAll.textContent = '* { pointer-events: auto !important; }';
  document.head.append(tapAll);
  // an empty or faded-out layer (the launch's judge and pop holders, a vignette at opacity 0) is not what the
  // eye lands on
  const solid = (e) => {
    if (!e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
    if (
      e.matches('button, img, canvas, svg, input, select') ||
      [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim())
    )
      return true;
    const cs = getComputedStyle(e);
    return (
      cs.backgroundColor !== 'rgba(0, 0, 0, 0)' || cs.backgroundImage !== 'none' || parseFloat(cs.borderTopWidth) > 0
    );
  };
  const shown = new Map();
  for (const [blk, ls] of lines) shown.set(blk, ls.map((l) => clip(l, view(blk, true))).filter(Boolean));
  for (const [blk, ls] of shown) {
    const mine = pinned(blk);
    const apart = (e) => !e.contains(blk) && !blk.contains(e) && (!pinned(e) || pinned(e) === mine);
    const others = [
      ...[...buttons, ...painted]
        .filter(apart)
        .map((e) => [e, [clip(e.getBoundingClientRect(), view(e))].filter(Boolean)]),
      ...[...shown].filter(([o]) => o !== blk && apart(o)),
    ];
    // and only where one of the two is what the page shows on top (not both under a third thing)
    const seenAt = (o, l, r) => {
      const at = document.elementsFromPoint(
        (Math.max(l.left, r.left) + Math.min(l.right, r.right)) / 2,
        (Math.max(l.top, r.top) + Math.min(l.bottom, r.bottom)) / 2,
      );
      const t = at.find(solid);
      return !!t && (blk.contains(t) || o.contains(t));
    };
    const over = others.find(([o, rs]) => rs.some((r) => ls.some((l) => cut(l, r) && seenAt(o, l, r))));
    if (over) {
      overlap++;
      overlapEx.push(`${words(blk.textContent)} / ${words(over[0].textContent) || over[0].className}`);
    }
  }
  tapAll.remove();

  // ---- separate things on the first screen
  const inView = (e) =>
    !!clip(e.getBoundingClientRect(), view(e)) &&
    !!clip(e.getBoundingClientRect(), { left: 0, top: 0, right: W, bottom: H });
  const cands = [...new Set([...buttons, ...painted, ...blocks.keys()])].filter((e) => e !== root && inView(e));
  const isBtn = (e) => buttons.includes(e);
  const board = (e) => !isBtn(e) && buttons.filter((b) => b !== e && e.contains(b)).length >= 2;
  const things = cands.filter((e) => !board(e) && !cands.some((o) => o !== e && !board(o) && o.contains(e)));

  const scrolls = (e) => {
    const cs = getComputedStyle(e);
    return /auto|scroll/.test(cs.overflowY) && e.scrollHeight > e.clientHeight + 1;
  };
  const scroll =
    document.scrollingElement.scrollHeight > H + 1 ||
    [root, ...root.querySelectorAll('*')].some((e) => shows(e) && scrolls(e));
  return {
    layer: root.id || root.className,
    primary,
    out: out.length,
    outEx: out.map((b) => words(b.textContent)),
    small: small.length,
    smallEx: small.map((b) => `${words(b.textContent) || b.className} ${b.offsetWidth}x${b.offsetHeight}`),
    font,
    squeezed,
    squeezedEx,
    overlap,
    overlapEx,
    scroll,
    green: green.length,
    greenEx: green.map((b) => words(b.textContent)),
    yellow: yellow.length,
    yellowEx: yellow.map((b) => words(b.textContent)),
    things: things.length,
    thingsEx: things.map((e) => words(e.textContent) || e.className),
    sub,
    subEx: sub ? words(subEl.textContent) : '',
    subCut: !!sub && subEl.scrollWidth > subEl.clientWidth + 1,
    unnamed: unnamed.length,
    unnamedEx: unnamed.map((b) => b.className),
  };
}
