// P15: "what's new". A career older than the lab finds a dot on the lobby's news door; opening the page is reading
// it, so the dot is gone when it closes and after a reload. What is open has a button that goes there, what is not
// has none. A career whose lobby is newer than the news has no dot to begin with.

import { MORE, PAGE, SUBPAGE } from './checks.mjs';
import { VETERAN } from './shim.mjs';
import { QUERY, toTitle } from './veteran.mjs';

const DOT = `!!document.querySelector('.morepage .newsgo.has')`;
const NO_DOT = `!!document.querySelector('.morepage .newsgo:not(.has)')`;
const ROWS = `[...document.querySelectorAll('.newspage .nwrow')]`;
const READ = `JSON.parse(localStorage.getItem('dummy-brawl-v1')).lab.lobby.news`;
/** The lobby is on the page; whether its door wears the dot is settled once the rules are in. */
const more = async (c, name) =>
  (await c.press(`${name}: More`, '#titleinfo .morego')) && (await c.reach(`${name}: the lobby`, `!!(${MORE})`));

export async function news(b, c) {
  if (!(await toTitle(b, c, 'news', VETERAN))) return;
  if (!(await more(c, 'news'))) return;
  await c.reach('news: a dot on the door', DOT);
  if (!(await c.press('news: the door', '.newsgo', MORE)) || !(await c.reach('news: opens', SUBPAGE))) return;
  // its rows come some to a frame (X06)
  await c.reach('news: everything is on it', `${ROWS}.length >= 25 && ${ROWS}.every((e) => e.textContent.trim())`);
  await c.fact('news: the archive has a button', `!!document.querySelector('[data-news=archive] button')`);
  await c.fact(
    'news: a shut one says when, and has no button',
    `/60/.test(document.querySelector('[data-news=hunt] .nwwhen').textContent) && !document.querySelector('.nwshut button')`,
  );
  await c.fact('news: the new weapons are named', `document.querySelectorAll('[data-news=arms] li').length === 5`);
  await c.fact(
    'news: the odds have a button to the crates',
    `!!document.querySelector('[data-news=odds] [data-go=box]')`,
  );
  await c.press('news: back', '.back', PAGE);
  await c.reach('news: the dot is gone', `!(${PAGE}) && ${NO_DOT}`);
  await c.reach('news: and in the save', `${READ} >= 1`);

  await c.press('news: the door again', '.newsgo', MORE);
  await c.reach('news: opens again', `${SUBPAGE} && !!document.querySelector('[data-news=archive] button')`);
  await c.press('news: go to the archive', '[data-news=archive] button', PAGE);
  await c.reach('news: the archive', `document.querySelectorAll('.overlay.subpage:not(.morepage)').length > 1`);

  const kept = await b.evaluate(`localStorage.getItem('dummy-brawl-v1')`);
  if (!(await toTitle(b, c, 'news, reloaded', kept, QUERY))) return;
  if (!(await more(c, 'news, reloaded'))) return;
  await c.reach('news, reloaded: no dot', NO_DOT);
  await c.beats(60); // the rules come in after the page and draw it again
  await c.fact('news, reloaded: still none', NO_DOT);
}
