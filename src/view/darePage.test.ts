// §3.3.177: the link a copied challenge ends in (src/challenge.ts `dareLink`) and the card it opens
// (src/view/darePage.ts): what the card says for a daily code, a free one and a daily code gone stale, and
// that its one button closes the card before it starts the race. The platform and the page shell are stood
// in for; the words are the real English tables.
import { describe, expect, it, vi } from 'vitest';
import type { Dare } from '../challenge';

const host = vi.hoisted(() => ({
  id: 'playgama',
  body: '',
  title: '',
  closed: 0,
  btn: { onclick: null as null | (() => void) },
}));
vi.mock('../platform', async (orig) => ({
  ...(await orig<typeof import('../platform')>()),
  live: () => ({ platform: { id: host.id } }),
}));
vi.mock('./subpage', () => ({
  openPage: (_app: unknown, title: string, body: string) => {
    host.title = title;
    host.body = body;
    return {
      el: { querySelector: (sel: string) => (sel === '.primary' ? host.btn : null) },
      close: () => host.closed++,
    };
  },
}));

const { dareCode, dareLink, readDare } = await import('../challenge');
const { dareSays, openDare } = await import('./darePage');
const { loadLate } = await import('../i18n/late');
await loadLate('en');

const DAILY: Dare = { daily: true, seed: 100, div: 0, tier: 0, val: 700 };
const FREE: Dare = { daily: false, seed: 4242, div: 3, tier: 2, val: 1830 };

describe('the link a copied challenge ends in', () => {
  it("is the game's page on Playgama with the code as its payload, after a space", () => {
    host.id = 'playgama';
    const code = dareCode(DAILY);
    expect(dareLink(code)).toBe(` https://playgama.com/game/dummy-brawl?payload=${code}`);
    expect(readDare(new URL(dareLink(code).trim()).searchParams.get('payload'))).toEqual(DAILY);
  });

  it('is left off everywhere else: no other platform has a page that hands the code in', () => {
    for (const id of ['mock', 'crazy_games', 'poki', 'yandex']) {
      host.id = id;
      expect(dareLink(dareCode(FREE))).toBe('');
    }
  });
});

describe('the card a challenge link opens', () => {
  it("names the friend's score for a daily code", () => {
    const s = dareSays(DAILY, false);
    expect(s.say).toContain('700');
    expect(s.go).toBe('Take it on');
  });

  it("names the friend's time and stage for a free code", () => {
    const s = dareSays(FREE, false);
    expect(s.say).toContain('61.0'); // 1830 ticks at 30 a second
    expect(s.say).toContain(dareCode(FREE));
    expect(s.go).toBe('Take it on');
  });

  it("names a licence class's road by its own name, not the first division's", () => {
    const road: Dare = { daily: false, seed: 77, div: 5, tier: 0, val: 2000 };
    expect(dareSays(road, false).say).toContain('Crane Harbour');
    expect(readDare(dareCode(road))).toEqual(road);
  });

  it("says a day gone by is over and offers today's race instead", () => {
    const s = dareSays(DAILY, true);
    expect(s.say).toBe("That day's race is over.");
    expect(s.say).not.toContain('700');
    expect(s.go).toBe("Today's race");
  });

  it('is a page of its own with one button, which closes it and then starts the race', () => {
    const order: string[] = [];
    host.closed = 0;
    openDare({} as HTMLElement, DAILY, false, () => order.push(`go after ${host.closed} close`));
    expect(host.title).toBe('Challenge code');
    expect(host.body.match(/<button/g)).toHaveLength(1);
    expect(host.body).toContain('700');
    expect(order).toEqual([]); // nothing starts until the button
    host.btn.onclick?.();
    expect(order).toEqual(['go after 1 close']);
  });
});
