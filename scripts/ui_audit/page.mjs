// What is wrong with a page of the lab as it lies: for depts.mjs and crate.mjs.

/** Read in the page: what is wrong with the page on top. */
export function read() {
  const page = [...document.querySelectorAll('.overlay')].at(-1);
  const card = page.querySelector('.card').getBoundingClientRect();
  // the unread dot and a piece's set badge sit on their plates' corners on purpose: not something that ran out
  const dots = document.createElement('style');
  dots.textContent = '.has::after, .gtile .gset { display: none !important; }';
  document.head.append(dots);
  const seen = [...page.querySelectorAll('.card *')].filter((e) => e.getClientRects().length);
  const over = seen.filter((e) => {
    const q = e.getBoundingClientRect();
    if (e.closest('svg, .crate')) return false; // a crate's lid is drawn wider than its box
    // squashed: words in a box that hides what does not fit
    if (
      e.scrollHeight > e.clientHeight + 3 &&
      e.clientHeight > 0 &&
      getComputedStyle(e).overflowY === 'hidden' &&
      e.innerText
    )
      return true;
    return (
      (e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0) || q.right > card.right + 1 || q.left < card.left - 1
    );
  });
  const taps = [...page.querySelectorAll('button, [role=button]')].filter(
    (e) => e.getClientRects().length && !e.matches('[role=button] button'),
  );
  const split = [];
  const texts = document.createTreeWalker(page.querySelector('.card'), NodeFilter.SHOW_TEXT);
  if (!/^(zh|ja|ko|th)/.test(document.documentElement.lang))
    for (let t = texts.nextNode(); t; t = texts.nextNode())
      for (const m of t.data.matchAll(/[\p{L}\p{M}]{3,}/gu)) {
        // the line a letter stands on: after a soft hyphen its range starts with a box on the line before
        const line = (i) => {
          const r = document.createRange();
          r.setStart(t, i);
          r.setEnd(t, i + 1);
          return Math.round([...r.getClientRects()].at(-1)?.top ?? 0);
        };
        if (line(m.index) !== line(m.index + m[0].length - 1)) split.push(m[0]);
      }
  const found = {
    split,
    over: over.map((e) => `${e.tagName}.${e.className}:${e.textContent.slice(0, 40)}`),
    font: Math.min(...seen.map((e) => Number.parseFloat(getComputedStyle(e).fontSize))),
    small: taps.filter((e) => e.getBoundingClientRect().height < 43.5).map((e) => `${e.className}`),
  };
  dots.remove();
  return found;
}
