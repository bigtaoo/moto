// T06 (§3.3.123): a tab row wider than its card. It scrolls sideways, and the edge with more behind it fades
// (`.tabs.over.l` / `.r`, style.pages.css). A mouse has no sideways wheel and the row hides its scrollbar, so
// the wheel's up and down scroll it too: at 1280 x 720 the book's last five tabs were out of a desktop
// player's reach.

/** Watch `row`: mark it while it overflows, and which ends have more. Safe to call again on a redrawn row. */
export function tabHint(row: HTMLElement): void {
  const mark = (): void => {
    const over = row.scrollWidth > row.clientWidth + 1;
    row.classList.toggle('over', over);
    row.classList.toggle('l', over && row.scrollLeft > 1);
    row.classList.toggle('r', over && row.scrollLeft + row.clientWidth < row.scrollWidth - 1);
  };
  if (row.dataset.hint) return mark();
  row.dataset.hint = '1';
  row.addEventListener('scroll', mark, { passive: true });
  row.addEventListener(
    'wheel',
    (e) => {
      if (!row.classList.contains('over') || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      row.scrollLeft += e.deltaY;
      e.preventDefault();
    },
    { passive: false },
  );
  if (typeof ResizeObserver === 'function') new ResizeObserver(mark).observe(row);
  mark();
}
