// The UI audit's camera (scripts/ui_audit_shots.mjs): one language at one page size. It names the files,
// waits for what runs on real time (fonts, CSS transitions, the stand-in ad) before each PNG, hides the
// interface for the clean backdrops, and keeps the list of what was taken and what was skipped and why.

import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Browser, sleep } from '../smoke/browser.mjs';
import { RESULTS, SUBPAGE, TITLE } from '../smoke/checks.mjs';

/** Every screen, in the order of its number in the file name. */
export const SCREENS = [
  'title',
  'more',
  'hud_start',
  'hud_race',
  'pause',
  'results_cup',
  'results_final',
  'results_event',
  'garage_upgrades',
  'garage_looks',
  'garage_pit',
  'shop',
  'daily',
  'event',
  'gift',
  'settings',
  'mp_lobby',
  // the scene alone, the interface hidden (German only): backdrops for mock-ups
  'clean_title',
  'clean_race',
  'clean_results',
  // not on the audit's list, but passed on the way to the ones that are
  'garage_rides',
  'licence',
  'settings_more',
  'podium',
  'mp_rooms',
  'welcome',
  'profile',
  'calendar',
  'week',
  'book',
  'track',
  'free',
  'division',
  'launch',
];

/** The page sizes: two desktops, and the Galaxy A16's page upright and on its side (drawn at 2x). */
export const VIEWS = [
  { w: 1280, h: 720, dsf: 1, mobile: false },
  { w: 1568, h: 698, dsf: 1, mobile: false },
  { w: 384, h: 636, dsf: 2, mobile: true },
  { w: 748, h: 241, dsf: 2, mobile: true },
];

/** The smoke test's browser, drawing at the device scale the session asks for (its own `open` says 1). */
export class ShotBrowser extends Browser {
  dsf = 1;

  cdp(method, params = {}) {
    const p = method === 'Emulation.setDeviceMetricsOverride' ? { ...params, deviceScaleFactor: this.dsf } : params;
    return super.cdp(method, p);
  }
}

const CLEAN_ON = `(() => { const s = document.createElement('style'); s.id = 'audit-clean';
  s.textContent = '#app > :not(#c), body > :not(#app) { opacity: 0 !important; }'; document.head.append(s); })()`;
const CLEAN_OFF = `document.getElementById('audit-clean')?.remove()`;
/** The stand-in ad of `?fakeads` (src/fakeAd.ts): a dark sheet over everything for 1.2 s of real time. */
const AD_UP = `[...document.body.children].some((e) => e.style && e.style.zIndex === '999')`;

export class Session {
  /** Screens taken, and screens skipped with the reason. */
  done = new Set();
  skipped = new Map();

  constructor(b, c, out, lang, view) {
    this.b = b;
    this.c = c;
    this.out = out;
    this.lang = lang;
    this.view = view;
    this.tag = `${lang}_${view.w}x${view.h}`;
  }

  has(screen) {
    return this.done.has(screen);
  }

  skip(screen, why) {
    if (this.done.has(screen) || this.skipped.has(screen)) return;
    this.skipped.set(screen, why);
    console.log(` skip ${this.tag} ${screen}: ${why}`);
  }

  /** What only real time brings: the fonts, the stand-in ad's end, a card's fade-in. */
  async settle() {
    await this.b.evaluate('document.fonts.ready.then(() => true)').catch(() => false);
    for (let i = 0; i < 40 && (await this.b.evaluate(AD_UP).catch(() => false)); i++) await sleep(100);
    await sleep(400);
  }

  /** One PNG of the page as it stands. */
  async shot(screen) {
    await this.settle();
    const nn = String(SCREENS.indexOf(screen) + 1).padStart(2, '0');
    const { data } = await this.b.cdp('Page.captureScreenshot', { format: 'png', fromSurface: true });
    writeFileSync(join(this.out, `${this.tag}_${nn}_${screen}.png`), Buffer.from(data, 'base64'));
    this.done.add(screen);
    this.skipped.delete(screen);
    console.log(` shot ${this.tag}_${nn}_${screen}.png`);
  }

  /** The same moment with every element but the canvas hidden (German only). */
  async clean(screen) {
    if (this.lang !== 'de') return;
    await this.b.evaluate(CLEAN_ON);
    try {
      await this.shot(screen);
    } finally {
      await this.b.evaluate(CLEAN_OFF);
    }
  }

  /** Ride the race that is on to its results card, with a PNG of the podium if it stands on the way. */
  async toResults() {
    const at = `${RESULTS} ? 'results' : __game.flow.over === 'podium' ? 'podium' : ''`;
    for (let i = 0; i < 1500; i++) {
      const now = await this.b.evaluate(at).catch(() => '');
      if (now === 'results') return true;
      if (now === 'podium' && !this.has('podium')) {
        await this.c.beats(50);
        await this.shot('podium');
      }
      await sleep(2);
      await this.c.beats(30).catch(() => undefined);
    }
    return false;
  }

  /** The results card at rest: the total counted up (on the fake clock), the unlock and achievement banners
   *  come and gone (they run on real timers, src/view/resultBeat.ts). */
  async resultsAtRest() {
    await this.c.beats(90);
    await sleep(1500);
    const up = `!!document.querySelector('#results .beat.on')`;
    for (let i = 0; i < 60 && (await this.b.evaluate(up)); i++) await sleep(300);
    await this.c.beats(4);
  }

  /** From the results card to the title card. */
  async home() {
    await this.c.armResults();
    if (!(await this.c.click('#results .home'))) return false;
    return this.c.until(TITLE, { tries: 400 });
  }

  /** A page off the title card (or its More page): opened by `door`, shot once `ready` holds, closed. */
  async page(screen, door, ready = 'true') {
    if (!(await this.c.press(screen, door))) {
      this.skip(screen, `no ${door} on the card or its More page`);
      // the search for the door leaves the More page open
      return this.c.closePage(screen);
    }
    if (await this.c.until(`${SUBPAGE} && ${ready}`)) {
      await this.c.beats(20);
      await this.shot(screen);
    } else this.skip(screen, `${door} opened no page`);
    await this.c.closePage(screen);
  }
}
