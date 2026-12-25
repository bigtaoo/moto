// P11: what the About page says, and above all what a letter from it carries: the build and the kind of device,
// nothing else. The page shell, the platform and the build's private facts are stood in for.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Save } from '../meta';

const at = vi.hoisted(() => ({
  bridge: null as null | { platform: { id: string; isExternalLinksAllowed?: boolean } },
  mail: null as string | null,
  pages: false,
  body: '',
}));
vi.mock('../style.about.css', () => ({}));
vi.mock('../platform', () => ({ live: () => at.bridge, deviceType: () => 'mobile' }));
vi.mock('../legal', async (orig) => ({
  ...(await orig<typeof import('../legal')>()),
  legal: () => ({ mail: at.mail, pages: at.pages }),
}));
vi.mock('./subpage', () => ({
  openPage: (_app: unknown, _title: string, body: string) => {
    at.body = body;
    return { el: { classList: { add: () => {} }, querySelector: () => ({}) }, close: () => {} };
  },
}));

const { facts, openAbout } = await import('./aboutPage');
const { linksOut, mailLink } = await import('../legal');
const { NOTICES } = await import('../notices');
const { loadAbout } = await import('../i18n/about');
await loadAbout('en');
declare const __BUILD__: string;

const PHONE = 'Mozilla/5.0 (Linux; Android 14; SM-A165F Build/UP1A) AppleWebKit/537.36 Chrome/130.0.0.0 Mobile';
const page = (bridge: typeof at.bridge, mail: string | null): string => {
  Object.assign(at, { bridge, mail });
  openAbout({} as HTMLElement, {} as Save);
  return at.body;
};
beforeEach(() => vi.stubGlobal('navigator', { userAgent: PHONE, maxTouchPoints: 5 }));

describe('the About page', () => {
  it("names the build and everybody whose work is in it, and nobody's own name as the maker", () => {
    const html = page(null, null);
    expect(html).toContain(__BUILD__);
    for (const n of NOTICES) for (const s of [n.name, n.by, n.licence]) expect(html).toContain(s);
    expect(html).toContain('<span>Game, art, music and sound</span><b>Dummy Brawl</b>');
  });

  it('has no Feedback in a build that was given no address', () => {
    expect(page({ platform: { id: 'mock' } }, null)).not.toMatch(/Feedback|mailto|@/);
  });

  it('writes a letter with the build and the kind of device, and not the model, the browser or an id', () => {
    const html = page({ platform: { id: 'mock' } }, 'someone@example.com');
    const href = /href="([^"]+)"/.exec(html)?.[1] ?? '';
    const url = new URL(href);
    expect(url.protocol + url.pathname).toBe('mailto:someone@example.com');
    expect([...url.searchParams]).toEqual([['subject', `Dummy Brawl ${__BUILD__}, android, mobile`]]);
    expect(html).toContain(`the mail says only this: ${__BUILD__}, android, mobile`);
  });

  it('gives the address to copy, and no link, where the platform lets no link out or does not say', () => {
    for (const b of [
      null,
      { platform: { id: 'playgama', isExternalLinksAllowed: false } },
      { platform: { id: 'x' } },
    ]) {
      const html = page(b, 'someone@example.com');
      expect(html).not.toContain('href');
      expect(html).toContain('someone@example.com');
      expect(html).toContain(`${__BUILD__}, android, mobile`);
    }
  });
});

describe('P10: the privacy policy and the terms', () => {
  it('have no row in a build without the pages, and one each in a build with them', () => {
    at.pages = false;
    expect(page(null, 'someone@example.com')).not.toMatch(/privacy|terms/i);
    at.pages = true;
    const html = page(null, null);
    at.pages = false;
    expect(html).toContain('data-go="privacy"><span>Privacy policy<');
    expect(html).toContain('data-go="terms"><span>Terms of use<');
    expect(html).not.toContain('href');
  });
});

describe('what the page is built from', () => {
  it('has one word or two for the device, whatever the browser says of itself', () => {
    expect(facts(PHONE, 5, 'mobile')).toBe(`${__BUILD__}, android, mobile`);
    expect(facts('Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 0, 'desktop')).toBe(`${__BUILD__}, desktop`);
    expect(facts('odd <b>', 0, 'fridge')).toBe(`${__BUILD__}, other`);
  });

  it('lets a link out on our own site and where the platform says yes', () => {
    at.bridge = { platform: { id: 'mock' } };
    expect(linksOut()).toBe(true);
    at.bridge = { platform: { id: 'crazy_games', isExternalLinksAllowed: true } };
    expect(linksOut()).toBe(true);
    at.bridge = { platform: { id: 'yandex', isExternalLinksAllowed: false } };
    expect(linksOut()).toBe(false);
    expect(mailLink('a@b.example', 'x & y')).toBe('mailto:a@b.example?subject=Dummy%20Brawl%20x%20%26%20y');
  });
});
