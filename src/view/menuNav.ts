// Menus by arrow keys or a gamepad (S11), in its own chunk: loaded on the first arrow press off the road
// (view/wiring.ts) or with the pad (view/pad.ts). It moves the focus between the buttons the player can
// see, to the nearest one in the direction pressed; Enter or the pad's A presses the focused one, the pad's B
// takes the screen's Back. No Escape: Playgama rule 1.5.2 keeps it for the host (3.3.105).
//
// The focus frame (style.css `.kbnav`) shows from the first move until the next pointer press.

const PICK = 'button, input[type="range"], [tabindex="0"]';
/**
 * A screen's way out, nearest first: a second-level page's Back, the menu's Back, the pause menu's Resume,
 * the leaderboard's only button (view/board.ts).
 */
const BACK = '.back, [data-a="back"], [data-m="no"], [data-a="resume"], .lx, .boardview .primary';

const centre = (r: DOMRect) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });

/** Whether `el` is on screen and not under another layer (a page over the title, the menu over the race). */
function onTop(el: HTMLElement): boolean {
  const r = el.getBoundingClientRect();
  if (!r.width || !r.height) return false;
  const c = centre(r);
  if (c.x < 0 || c.y < 0 || c.x > innerWidth || c.y > innerHeight) return false;
  const hit = document.elementFromPoint(c.x, c.y);
  return !!hit && (el === hit || el.contains(hit));
}

/**
 * What the focus may go to: every enabled control on the top layer, and those of its scrolled-off cards
 * (a long list scrolls them into view when the focus gets there).
 */
export function targets(): HTMLElement[] {
  const all = [...document.querySelectorAll<HTMLElement>(PICK)].filter(
    (el) => !(el as HTMLButtonElement).disabled && el.getClientRects().length > 0,
  );
  const top = all.filter(onTop);
  const cards = new Set(top.map((el) => el.closest('.card, .overlay')).filter(Boolean));
  return all.filter((el) => top.includes(el) || cards.has(el.closest('.card, .overlay')));
}

function lit(): void {
  const root = document.documentElement;
  if (root.classList.contains('kbnav')) return;
  root.classList.add('kbnav');
  addEventListener('pointerdown', () => root.classList.remove('kbnav'), { once: true, capture: true });
}

function focus(el: HTMLElement): void {
  lit();
  el.focus({ preventScroll: true });
  el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

/** Where the focus starts on a screen that has none yet: its main button, else its first. */
function first(ts: HTMLElement[]): HTMLElement | undefined {
  return ts.find((el) => el.classList.contains('primary') && onTop(el)) ?? ts.find(onTop) ?? ts[0];
}

/** The focused control, if it is one the player can reach now. */
function current(ts: HTMLElement[]): HTMLElement | null {
  const a = document.activeElement as HTMLElement | null;
  return a && ts.includes(a) ? a : null;
}

/** Move the focus one step: dx/dy are -1, 0 or 1. A focused slider takes left and right as its own steps. */
export function move(dx: number, dy: number): void {
  const ts = targets();
  const cur = current(ts);
  if (!cur) {
    const f = first(ts);
    if (f) focus(f);
    return;
  }
  if (dx && cur instanceof HTMLInputElement && cur.type === 'range') {
    const v = Math.max(Number(cur.min), Math.min(Number(cur.max), Number(cur.value) + dx * Number(cur.step || 1)));
    lit();
    if (String(v) === cur.value) return;
    cur.value = String(v);
    cur.dispatchEvent(new Event('input', { bubbles: true }));
    cur.dispatchEvent(new Event('change', { bubbles: true }));
    return;
  }
  const from = cur.getBoundingClientRect();
  const o = centre(from);
  let best: HTMLElement | null = null;
  let score = Infinity;
  for (const el of ts) {
    if (el === cur) continue;
    const r = el.getBoundingClientRect();
    const c = centre(r);
    // how far ahead, edge to edge (overlapping boxes count as not ahead), and how far off to the side
    const ahead = dx
      ? dx > 0
        ? r.left - from.right
        : from.left - r.right
      : dy > 0
        ? r.top - from.bottom
        : from.top - r.bottom;
    const along = dx ? (c.x - o.x) * dx : (c.y - o.y) * dy;
    if (along <= 4 || ahead < -Math.min(r.width, r.height, from.width, from.height) / 2) continue;
    // off to the side: the gap between the boxes, so a slider at the right of the row under a wide button is
    // straight below it; the centres only break ties
    const gap = dx
      ? Math.max(0, r.top - from.bottom, from.top - r.bottom)
      : Math.max(0, r.left - from.right, from.left - r.right);
    const side = gap + (dx ? Math.abs(c.y - o.y) : Math.abs(c.x - o.x)) * 0.1;
    const s = Math.max(0, ahead) + side * 3;
    if (s < score) {
      score = s;
      best = el;
    }
  }
  if (best) focus(best);
  else lit();
}

/** Arrow keys: true when the key was one of them. */
export function key(k: string): boolean {
  const d = (
    { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] } as Record<string, number[]>
  )[k];
  if (!d) return false;
  move(d[0], d[1]);
  return true;
}

/**
 * The pad's A: press the focused control. With none focused it is the keyboard's Enter first -- which starts
 * from the title, goes on from the results, skips the replay and the podium, and throws in launch mode --
 * and where Enter does nothing, it puts the focus on the screen's main button.
 */
export function press(): void {
  const ts = targets();
  const cur = current(ts);
  if (!cur) {
    const enter = new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true });
    if (!(document.activeElement ?? document.body).dispatchEvent(enter)) return;
    const f = first(ts);
    if (f) focus(f);
    return;
  }
  if (cur instanceof HTMLInputElement) return;
  cur.click();
}

/** The pad's B: the top screen's way out, if it has one. */
export function back(): boolean {
  const b = targets().find((el) => el.matches(BACK) && onTop(el));
  if (!b) return false;
  b.click();
  return true;
}
