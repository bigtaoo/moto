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
 *  - `spill` (§3.3.254): words that run out over the edge of the painted box they are written on (a plate, a
 *    button; its edge is the inside of its frame), or that a box without an ellipsis cuts off. What a list scrolls away is not counted, nor what is
 *    there for a screen reader only (a box of a pixel or two, or words indented out of their own box).
 *  - `kinsoku` (§3.3.263): lines that start with what may not start one in Japanese or Chinese: a small kana, the
 *    long mark, a closing mark or a full stop.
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
      // each way on its own: the title's column cuts at its foot only (overflow: visible clip), and a plate
      // that bobs (.nudge) may lean out of its side (§3.3.254)
      if (cs.overflowX !== 'visible') v = { ...v, left: Math.max(v.left, c.left), right: Math.min(v.right, c.right) };
      if (cs.overflowY !== 'visible') v = { ...v, top: Math.max(v.top, c.top), bottom: Math.min(v.bottom, c.bottom) };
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
  // the seconds of the results' countdown are indented out of their bar, for a screen reader only (§3.3.254)
  const unseen = (cs) => cs.overflowX !== 'visible' && parseFloat(cs.textIndent) >= 100 && cs.textIndent.endsWith('%');
  if (subEl?.textContent.trim() && shows(subEl) && !unseen(getComputedStyle(subEl))) {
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
  // the road signs' two rules (docs/设计.md §3.2); the token values, as computed styles give them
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
  // words that go on in the next line with no hyphen to say so (overflow-wrap: anywhere on a narrow plate)
  const broken = new Map();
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
      const [r, r2] = range.getClientRects();
      if (r && r.width > 0) blocks.get(blk).push(r);
      if (
        r2 &&
        r2.top > r.top + r.height / 2 &&
        /^[\p{L}\p{M}]+$/u.test(m[0]) &&
        getComputedStyle(el).hyphens !== 'auto'
      )
        broken.set(blk, m[0]);
    }
  }
  // ---- words past the edge of the plate they are on, or cut without an ellipsis
  const spillEx = [];
  for (const [blk, ws] of blocks) {
    let how = '';
    for (let e = blk; e && e !== root && !how; e = e.parentElement) {
      const cs = getComputedStyle(e);
      const q = e.getBoundingClientRect();
      if (q.width <= 2 || q.height <= 2 || cs.textOverflow === 'ellipsis' || unseen(cs)) break;
      if (cs.display.startsWith('inline') && !cs.display.includes('-')) continue;
      if (/auto|scroll/.test(cs.overflowX + cs.overflowY)) break;
      // a rotated sign's box is not its edge
      if (cs.transform !== 'none' && !/^matrix\(1, 0, 0, 1,/.test(cs.transform)) break;
      const clips = cs.overflowX !== 'visible';
      const rim =
        cs.backgroundColor !== 'rgba(0, 0, 0, 0)' ||
        cs.backgroundImage !== 'none' ||
        parseFloat(cs.borderRightWidth) > 0;
      if (!clips && !rim) continue;
      // the edge is the inside of the frame, and of the second line a sign or a button draws inside it
      const ring = [...cs.boxShadow.matchAll(/ 0px 0px 0px ([\d.]+)px inset/g)].map((m) => Number(m[1]));
      // a pill's ends are round: words flush with them lie on the curve; on a round sign the word crosses the middle,
      // where the curve is upright, and the room is the one hud.mjs gives it
      const round = parseFloat(cs.borderRightWidth) > 0 && parseFloat(cs.borderTopRightRadius) >= q.height / 2;
      const pill = !round ? 0 : Math.abs(q.width - q.height) < 1 ? 1.5 : 2.5;
      const into = rim ? Math.max(0, ...ring) - 0.5 + pill : -1;
      const right = q.right - parseFloat(cs.borderRightWidth) - into;
      // the band down the left of your own row or seat is an inset shadow pushed sideways
      const band = [...cs.boxShadow.matchAll(/ ([\d.]+)px 0px 0px 0px inset/g)].map((m) => Number(m[1]));
      const left = q.left + parseFloat(cs.borderLeftWidth) + (rim ? Math.max(into, ...band.map((b) => b - 0.5)) : into);
      const r = ws.find((w) => w.right > right || w.left < left);
      const low = ws.find((w) => (w.top + w.bottom) / 2 > q.bottom || (w.top + w.bottom) / 2 < q.top);
      if (r || low) how = clips ? 'cut' : 'over the edge';
      if (rim) break;
    }
    if (broken.has(blk)) how = `"${broken.get(blk)}" broken in two`;
    if (how) spillEx.push(`${words(blk.textContent)}: ${how}`);
  }
  // the hint inside an empty field has no box to read: its width is worked out in the field's own type
  for (const f of root.querySelectorAll('input[placeholder]')) {
    if (!shows(f) || f.value) continue;
    const box = getComputedStyle(f);
    const cs = getComputedStyle(f, '::placeholder');
    const pen = document.createElement('canvas').getContext('2d');
    pen.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    pen.letterSpacing = cs.letterSpacing === 'normal' ? '0px' : cs.letterSpacing;
    const hint = cs.textTransform === 'uppercase' ? f.placeholder.toUpperCase() : f.placeholder;
    const need = pen.measureText(hint).width;
    const edges = ['borderLeftWidth', 'borderRightWidth', 'paddingLeft', 'paddingRight'];
    const room = f.getBoundingClientRect().width - edges.reduce((sum, k) => sum + parseFloat(box[k]), 0);
    if (need > room + 0.5) spillEx.push(`${words(hint)}: hint ${Math.round(need - room)} px too long for its field`);
  }
  // the place sign is a square on its point, and hangs askew from the 4th place on: stood straight, no
  // letter's corner may reach the black line inside its edge
  for (const dia of root.querySelectorAll('.dia')) {
    if (!shows(dia)) continue;
    const was = dia.style.cssText;
    dia.style.cssText += '; rotate: none; animation: none';
    const q = dia.getBoundingClientRect();
    const half = ((q.width * 0.708) / 2 - 8) * Math.SQRT2;
    for (const blk of [...blocks.keys()].filter((e) => dia.contains(e)))
      for (const n of blk.childNodes) {
        if (n.nodeType !== 3 || !n.data.trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(n);
        const cap = parseFloat(getComputedStyle(blk).fontSize) * 0.35;
        const far = Math.max(
          ...[...range.getClientRects()].map((r) => {
            const dx = Math.max(q.left + q.width / 2 - r.left, r.right - q.left - q.width / 2);
            return dx + Math.abs((r.top + r.bottom) / 2 - q.top - q.height / 2) + cap;
          }),
        );
        if (far > half + 0.5) spillEx.push(`${words(n.data)}: ${Math.round(far - half)} px over the sign's line`);
      }
    dia.style.cssText = was;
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

  // ---- lines that start with what may not start one
  const kinsokuEx = [];
  const texts = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const at = document.createRange();
  const lineOf = (t, i) => {
    at.setStart(t, i);
    at.setEnd(t, i + 1);
    return at.getBoundingClientRect();
  };
  for (let t = texts.nextNode(); t; t = texts.nextNode())
    if (shows(t.parentElement))
      for (const m of t.data.matchAll(
        /(?<=\S)[ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶー々、。，．・：；？！％）」』】〉》〕…]/gu,
      )) {
        const [was, is] = [lineOf(t, m.index - 1), lineOf(t, m.index)];
        if (was.width && is.width && is.top > was.top + was.height / 2)
          kinsokuEx.push(`${t.data.slice(Math.max(0, m.index - 8), m.index)}/${t.data.slice(m.index, m.index + 4)}`);
      }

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
    outEx: out.map((b) => `${words(b.textContent)} ${Object.values(box(b.getBoundingClientRect()))}`),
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
    spill: spillEx.length,
    spillEx,
    kinsoku: kinsokuEx.length,
    kinsokuEx,
    unnamed: unnamed.length,
    unnamedEx: unnamed.map((b) => b.className),
  };
}
