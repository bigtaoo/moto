// The smoke test's checkpoints (T03 split them out of scripts/smoke.mjs): step the fake clock until a
// screen is there, press its buttons, see the canvas is lit. Every run records into one `Checks`, which
// gives the verdict at the end.

import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { between, sleep } from './browser.mjs';
import { LIT } from './shim.mjs';

export const BEAT = 1000 / 60;

export const SHOWN = (id) =>
  `!!document.querySelector('${id}') && !document.querySelector('${id}').classList.contains('hidden')`;
export const TITLE = `__game.state === 'title' && ${SHOWN('#title')} && !document.querySelector('.launch') && !document.querySelector('.overlay.subpage')`;
export const RESULTS = `__game.state === 'results' && ${SHOWN('#results')}`;
export const RACING = `__game.state === 'race' && !!__game.world && __game.world.countdown <= 0`;
export const BOOTED = `!!(window.__game && __game.world && __game.state === 'race')`;
/** A page over the card (T06: or over the More page, which is a page of its own and not counted here). */
export const SUBPAGE = `!!document.querySelector('.overlay.subpage:not(.morepage)')`;
export const PAGE = 'document.querySelector(".overlay.subpage:not(.morepage)")';
/** T06: the More page, where the card's doors past Race, the garage and today's one thing are. */
export const MORE = 'document.querySelector(".overlay.morepage")';
/** S09: the results' main button is on the first screen, not under the fold of the card (U03: the race's
 *  next race where there is one, else the way home; the cup card's menu button is in its fold). */
const FIRST_SCREEN = `(() => { const b = document.querySelector('#results .again') || document.querySelector('#results .home'); if (!b) return false;
  const r = b.getBoundingClientRect(); return r.height > 0 && r.top >= 0 && r.bottom <= innerHeight; })()`;
/** In the page: every one of `sels` in the results is shown and wholly on the first screen, where it comes to
 *  rest (CSS motion runs on the real clock, not the fake one: the place sign may still be falling in). */
export const ON_FIRST = (
  ...sels
) => `(document.getAnimations().forEach((a) => { try { a.finish(); } catch {} }), ${JSON.stringify(sels)}).every((s) => { const e = document.querySelector('#results ' + s);
  const r = e && e.getBoundingClientRect(); return !!r && r.height > 0 && r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth; })`;
/** U03 (§3.3.151): the cup race's card is road signs -- the place, the money plate (the fold, closed), the
 *  route sign and the main button on the first screen, the way to the menu inside the fold. The place is its
 *  post's box: a sign hung crooked (4th on) pokes its box's corners out, not the diamond drawn in it.
 *  §3.3.204: and the button starts where the route sign ends -- it used to lie on the sign's last line. */
const CLEAR = `document.querySelector('#results .again').getBoundingClientRect().top >= document.querySelector('#results .route').getBoundingClientRect().bottom - 1`;
const ROAD = `!!document.querySelector('#results.road') && !document.querySelector('#results details.more[open]')
  && ${ON_FIRST('.post', 'summary.earn', '.route', '.again')}
  && ${CLEAR}
  && [...document.querySelectorAll('#results .home')].every((h) => !!h.closest('details.more'))`;

/** §3.3.265: the second note about one chunk has a reload for a button. */
const OVER = `!!document.querySelector('.loadnote.on button.over')`;

export class Checks {
  passed = [];
  failed = [];
  #shot = 0;

  constructor(browser, shots) {
    this.b = browser;
    this.shots = shots;
  }

  /** §3.3.278: `n` frames, about a second of real time at a go. A slow runner took eight over 120 of them, and the
   *  game gives up on a chunk it has waited 8 s for (src/lazy.ts), also on one that came while the page stood still. */
  async beats(n) {
    for (let left = n; left > 0; ) {
      left -= await this.b.evaluate(`__clock.go(${left}, ${BEAT})`);
      if (left > 0) await sleep(5);
    }
  }

  /** Step the clock `n` frames at a time, with real time in between for chunks and promises, until `expr`
   *  holds in the page. False if it never did within `tries`. A throw out of the stepping (one the shim did
   *  not catch) is the page's error, and is counted as one. */
  async until(expr, { n = 4, tries = 200, real = 15 } = {}) {
    for (let i = 0; i < tries; i++) {
      try {
        if (await this.b.evaluate(expr)) return true;
      } catch {
        /* the page is between documents, or not there yet */
      }
      await sleep(real);
      try {
        await this.beats(n);
      } catch (e) {
        if (!between(e)) this.b.errors.push(`stepping: ${e instanceof Error ? e.message : e}`);
      }
    }
    return false;
  }

  /** Until nothing more comes on the page on top: a page is drawn a part to a frame, and its pictures after that
   *  (X06). A look at it before then is a look at half of it. False if it never came to rest, or a picture never came:
   *  the graphics card can keep one waiting for half a second, and nothing on the page moves meanwhile. */
  async whole() {
    let was = '';
    let same = 0;
    for (let i = 0; i < 400; i++) {
      await this.beats(1);
      await sleep(10);
      const [is, wait] = await this.b.evaluate(
        `(() => { const p = [...document.querySelectorAll('.overlay.subpage')].at(-1); return [p?.innerHTML ?? '', p ? [...p.querySelectorAll('[data-art]')].filter((e) => !e.querySelector('img')).length : 0]; })()`,
      );
      same = is === was && !wait ? same + 1 : 0;
      was = is;
      if (same >= 15) return true;
    }
    return false;
  }

  /** A fact about the page, checked once: pass or fail under `name`. */
  async fact(name, expr) {
    let ok = false;
    try {
      ok = !!(await this.b.evaluate(expr));
    } catch {
      /* counted as a fail */
    }
    this.mark(name, ok);
    return ok;
  }

  mark(name, ok, why = '') {
    (ok ? this.passed : this.failed).push(name);
    console.log(`${ok ? '  ok ' : 'FAIL '} ${name}${why ? `: ${why}` : ''}`);
  }

  /** One checkpoint: `expr` must come true in the page. */
  async reach(name, expr, opts) {
    const ok = await this.until(expr, opts);
    this.mark(name, ok);
    if (ok && this.shots) {
      const { data } = await this.b.cdp('Page.captureScreenshot', { format: 'png', fromSurface: true });
      writeFileSync(
        join(this.shots, `${String(++this.#shot).padStart(3, '0')}_${name.replace(/[^a-z0-9]+/gi, '_')}.png`),
        Buffer.from(data, 'base64'),
      );
    }
    return ok;
  }

  /** Click the first `sel` in the page (inside `within`, if given); false if there is none. */
  click(sel, within = 'document') {
    return this.b.evaluate(
      `(() => { const b = (${within}).querySelector(${JSON.stringify(sel)}); if (!b) return false; b.click(); return true; })()`,
    );
  }

  /** Click, and count a missing button as a failed checkpoint. T06: a door asked for on the card
   *  (`#titleinfo …`) that is not there is looked for on the More page, opened from the card's More. */
  async press(name, sel, within) {
    if (await this.click(sel, within)) return true;
    if (!within && sel.startsWith('#titleinfo ') && (await this.viaMore(sel.slice('#titleinfo '.length)))) return true;
    this.mark(`${name} (no ${sel})`, false, `no ${sel} to press`);
    return false;
  }

  /** T06: open the More page (if it is not open already) and click `tile` on it; false if it is not there. */
  async viaMore(tile) {
    const on = `${MORE} && ${MORE}.querySelector(${JSON.stringify(tile)})`;
    if (!(await this.b.evaluate(`!!(${MORE})`)) && !(await this.click('#titleinfo .morego'))) return false;
    if (!(await this.until(`!!(${on})`, { tries: 60 }))) return false;
    return this.click(tile, MORE);
  }

  /** §3.3.265: what was refused and is there again does not come by a second tap in an engine that keeps a failed
   *  dependency (`b.keeps`: WebKit). The note offers a reload there; taken, true once the title card is back. False
   *  where `open` came true by itself: a chunk that stands alone does come. */
  async startedOver(name, open) {
    if (!this.b.keeps) return false;
    const either = await this.until(`${OVER} || (${open})`, { n: 1, tries: 400, real: 25 });
    if (either && (await this.b.evaluate(`!!(${open})`))) return false;
    if (!(await this.startOver(name))) return false;
    const up = `!!window.__game && !!__game.state && !document.querySelector('.loadnote')`;
    if (!(await this.reach(`${name}: the page starts over`, up, { n: 2, tries: 600, real: 50 }))) return false;
    return (await this.raceToResults(name)) && (await this.resultsHome(name)); // the bot's race at boot
  }
  async startOver(name) {
    if (!(await this.reach(`${name}: a reload is offered`, OVER, { n: 1, tries: 400, real: 25 }))) return false;
    return this.press(`${name}: reload`, '.loadnote.on button.over');
  }

  async lit(name, floor = 0.05) {
    const f = await this.b.evaluate(LIT);
    this.mark(`${name} lit`, f >= floor, `${(f * 100).toFixed(0)}% of the canvas lit`);
  }

  /** The results' buttons arm 600 ms after they show; a second of game time clears it. */
  armResults() {
    return this.beats(70);
  }

  /** The race the bot starts at boot, from the page's load. */
  booted(kind) {
    return this.reach(`${kind}: boot`, BOOTED, { n: 2, tries: 600, real: 50 });
  }

  /** A race from its countdown to its results, the bot riding it. */
  async raceToResults(kind) {
    if (!(await this.reach(`${kind}: racing`, RACING, { n: 30, tries: 100 }))) return false;
    await this.lit(`${kind} race`);
    if (!(await this.reach(`${kind}: results`, RESULTS, { n: 120, tries: 200, real: 2 }))) return false;
    await this.armResults();
    await this.fact(`${kind} results: main button on the first screen`, FIRST_SCREEN);
    if (await this.b.evaluate(`!!document.querySelector('#results.road')`))
      await this.fact(`${kind} results: the road signs`, ROAD);
    return true;
  }

  /** From the results back to the title card. */
  async resultsHome(kind) {
    await this.armResults();
    // U03: on the cup card the menu is in the fold, which a player opens first
    await this.b.evaluate(
      `(() => { const d = document.querySelector('#results .home')?.closest('details'); if (d) d.open = true; })()`,
    );
    if (!(await this.press(`${kind}: home`, '#results .home'))) return false;
    return this.reach(`${kind}: back on the title`, TITLE);
  }

  /** A title tile that opens a page over the card, closed by its Back. */
  async subpage(name, tile) {
    if (!(await this.press(name, `#titleinfo ${tile}`))) return;
    if (!(await this.reach(`${name}: page`, SUBPAGE))) return;
    await this.closePage(name);
  }

  /** The page over the card, closed by its Back (T06: and the More page under it, if it was opened from
   *  there). */
  async closePage(name, title = TITLE) {
    if (await this.b.evaluate(`!!(${PAGE})`)) await this.press(`${name}: back`, '.back', PAGE);
    if (await this.until(`!(${PAGE}) && !!(${MORE})`, { tries: 10 }))
      await this.press(`${name}: more back`, '.back', MORE);
    await this.reach(`${name}: closed`, title);
  }
}
