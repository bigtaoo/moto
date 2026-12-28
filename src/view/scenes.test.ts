// §3.3.267: the free race page has one more button with the look of a stake, the challenge code's "Take it on"
// (src/view/freeGhost.ts). It was wired as a stake too, one of no amount: pressed before a track was picked, it staked
// NaN, and the player's cash was gone at the next load. The page shell is stood in for; the page's own words are real.
import { describe, expect, it, vi } from 'vitest';

interface Btn {
  cls: string;
  /** In the row of stakes. */
  row: boolean;
  dataset: Record<string, string>;
  classList: { toggle(): void };
  onclick: null | (() => void);
}
const host = vi.hoisted(() => ({ btns: [] as Btn[] }));

/** The buttons of a piece of HTML, with what the page asks of them. */
function buttons(html: string): Btn[] {
  const row = /<div class="bets">.*?<\/div>/s.exec(html)?.[0] ?? '';
  return [...html.matchAll(/<button class="([^"]*)"([^>]*)>/g)].map((m) => ({
    cls: m[1],
    row: row.includes(m[0]),
    dataset: Object.fromEntries([...m[2].matchAll(/data-(\w+)="([^"]*)"/g)].map((d) => [d[1], d[2]])),
    classList: { toggle: () => {} },
    onclick: null,
  }));
}
const has = (b: Btn, cls: string) => b.cls.split(' ').includes(cls);

vi.mock('./subpage', () => ({
  openPage: (_app: unknown, _title: string, body: string) => {
    host.btns = buttons(body);
    const find = (sel: string) =>
      host.btns.filter((b) => has(b, sel.split('.').pop() ?? '') && (!sel.startsWith('.bets ') || b.row));
    return { el: { querySelectorAll: find, querySelector: () => ({ innerHTML: '' }) }, close: () => {} };
  },
}));
vi.mock('./freeGhost', async (orig) => ({ ...(await orig<typeof import('./freeGhost')>()), wireGhost: () => {} }));

const { openFree } = await import('./scenes');
const { parseSave } = await import('../meta');
const { loadLate } = await import('../i18n/late');
await loadLate('en');

/** Open the page with 5000 in hand, press the buttons `press` picks out, then the first track: what was staked. */
function staked(press: (b: Btn) => boolean): number {
  let stake = -1;
  const save = { ...parseSave(null), cash: 5000, reach: 2, races: 20 };
  openFree(null as unknown as HTMLElement, save, (f) => (stake = f.stake));
  const some = host.btns.filter(press);
  expect(some.length).toBe(1);
  some[0].onclick?.();
  host.btns.find((b) => has(b, 'pick'))?.onclick?.();
  return stake;
}

describe('the free race page', () => {
  it("stakes nothing for the challenge code's button", () => {
    expect(staked((b) => has(b, 'bet') && !b.row)).toBe(0);
  });

  it('stakes what the lit chip says', () => {
    const top = Math.max(...host.btns.filter((b) => b.row).map((b) => Number(b.dataset.b)));
    expect(top).toBeGreaterThan(0);
    expect(staked((b) => b.row && Number(b.dataset.b) === top)).toBe(top);
  });
});
