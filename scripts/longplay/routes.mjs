// §3.3.267: the ways through the game that are walked over and over in one page. `once(i)` is run in the page, the i-th
// time round, with `__lp` (gauges.mjs) as `L` and the game's own `__game` as `G`; it begins and ends at the title card.
// `turn`: after how many times everything that takes turns (the zones, the weather, the bikes, the departments) has been
// by; the samples are always that far apart. `per`: what one time round is.

import { freePort, relay } from '../smoke/online.mjs';

/** A player with every bike, enough cash, and every department's door open. */
const RICH = {
  races: 80,
  played: 80,
  div: 2,
  cash: 5e6,
  reborn: 1,
  tier: 1,
  garage: { cur: 3, owned: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] },
  cup: { race: 0, pts: [] },
  lab: { licence: { earned: 1 } },
};
const RACE = 'bot&lang=en&len=500';

const L = globalThis.__lp;
const G = globalThis.__game;

/** The career's next race somewhere else, on another bike and in other clothes: the save is what decides it. */
const elsewhere = `
  const s = G.save;
  s.div = i % 5;
  s.tier = Math.floor(i / 5) % 2;
  s.cup = { race: i % 3, pts: s.cup.pts.map(() => 0) };
  s.garage.cur = s.garage.owned[i % s.garage.owned.length];
`;

export const ROUTES = {
  // the race, its card, and on to the next one: the player who never goes home
  again: {
    per: 'a race and "race again"',
    save: RICH,
    query: RACE,
    turn: 10,
    turns: 20,
    warm: 2,
    // the first race of every turn is one and the same (its road is the count of races'), and its frames are timed
    once: async (i) => {
      if (i % 10 === 1) (L.costs ??= []).push(await L.cost());
      await L.finish();
      L.elsewhere(i);
      G.save.races = i % 10 ? 100 + i : 80;
      const w = G.world;
      L.must('#results .again');
      await L.until('the next race', () => {
        L.click('#garage:not(.hidden) .gfirst') || L.click('#garage:not(.hidden) .primary.gback');
        return G.world !== w && G.state === 'race';
      });
    },
  },
  // started again and left half way, by the pause menu
  quit: {
    per: 'a race started again, then left',
    save: RICH,
    query: RACE,
    turn: 10,
    turns: 9,
    warm: 2,
    once: async (i) => {
      L.elsewhere(i);
      L.must('#title .primary');
      await L.until('racing', L.racing, 10);
      window.__clock.beats(60, 1000 / 30);
      const w = G.world;
      L.must('.pausebtn');
      await L.until('the pause menu', () => L.shown('#paused'));
      L.must('#paused [data-a=restart]');
      await L.until('racing again', () => G.world !== w && L.racing(), 10);
      window.__clock.beats(60, 1000 / 30);
      L.must('.pausebtn');
      await L.until('the pause menu', () => L.shown('#paused'));
      L.must('#paused [data-a=home]');
      await L.until('the title', L.title);
    },
  },
  // the garage and its stand: every tab, another bike, other clothes
  garage: {
    per: 'the garage in and out, a bike and clothes changed',
    save: RICH,
    query: RACE,
    turn: 10,
    turns: 8,
    warm: 2,
    once: async (i) => {
      G.save.cash = 5e6;
      L.must('#titleinfo .garagego');
      await L.until('the garage', () => L.shown('#garage'));
      const tabs = [...document.querySelectorAll('#garage [data-tab]')].map((b) => b.dataset.tab);
      for (const tab of tabs) {
        L.click(`#garage [data-tab="${tab}"]`);
        await L.until(tab, () => !!L.one(`#garage [data-tab="${tab}"].on`), 2, 60);
        const pick =
          tab === 'rides' ? '.ride' : tab === 'looks' ? '.card button:not(.tab):not(.back):not(.play)' : null;
        if (pick) {
          const all = [...document.querySelectorAll(`#garage ${pick}`)].filter((b) => !b.disabled);
          all[i % all.length]?.click();
        }
        window.__clock.beats(20, 1000 / 30);
        await L.rest(30);
      }
      await L.back(); // a door in the garage may have opened a department's page over it
      if (L.shown('#garage')) L.must('#garage .gback');
      await L.until('the title', L.title);
    },
  },
  // the lobby and every page behind it, one department after the other
  lab: {
    per: 'the lobby and every department in and out',
    save: RICH,
    query: RACE,
    turn: 1,
    turns: 16,
    warm: 4,
    once: async () => {
      await L.more();
      const ids = [...document.querySelectorAll('.overlay.morepage .dept')].map((e) => e.dataset.dept);
      L.seen = ids.length;
      for (const id of ids) {
        const n = document.querySelectorAll('.overlay.subpage').length;
        const more = () => document.querySelectorAll('.overlay.subpage').length > n;
        L.must(`.overlay.morepage .dept[data-dept="${id}"]`);
        await L.until(id, more, 2, 400);
        const sign = L.page().querySelector('.signgo');
        if (sign) {
          sign.click();
          await L.until(`${id} after its sign`, () => more() && !L.page().querySelector('.signgo'), 2, 400);
        }
        window.__clock.beats(20, 1000 / 30);
        await L.rest(40);
        for (let k = 0; k < 4 && more(); k++) {
          const p = L.page();
          L.must('.back', p);
          await L.until(`${id} closed`, () => L.page() !== p, 1, 200);
        }
      }
      await L.back();
    },
  },
  // the small pages over the title: the day, the week, the settings, the badges, the free race's list
  pages: {
    per: 'every small page over the title in and out',
    save: RICH,
    query: RACE,
    turn: 1,
    turns: 20,
    warm: 4,
    once: async () => {
      for (const b of [
        '.dailygo',
        '.wkgo',
        '.examgo',
        '.stopgo',
        '.freego',
        '.achsgo',
        '.profgo',
        '.trkgo',
        '.evgo',
        '.newsgo',
        '.powgo',
      ]) {
        const n = document.querySelectorAll('.overlay.subpage').length;
        if (!L.click(`#titleinfo ${b}`)) {
          await L.more();
          if (!L.click(`.overlay.morepage ${b}`)) {
            await L.back();
            continue;
          }
        }
        await L.until(
          b,
          () => document.querySelectorAll('.overlay.subpage').length !== n || L.shown('#garage'),
          2,
          200,
        );
        window.__clock.beats(10, 1000 / 30);
        await L.rest(30);
        if (L.shown('#garage')) L.must('#garage .gback');
        await L.back();
      }
      L.must('#titleinfo .optsgo');
      await L.until('the settings', () => L.shown('#paused'));
      L.must('#paused [data-a=resume]');
      await L.until('the title', () => !L.shown('#paused'));
    },
  },
  // the side races: the daily one, a free one, a shift, and home again
  side: {
    per: 'a daily, a free and a shift race, each to its card and home',
    save: RICH,
    query: RACE,
    turn: 1,
    turns: 14,
    warm: 4,
    once: async (i) => {
      L.must('#titleinfo .dailygo');
      await L.until('the day page', () => !!L.one('.overlay.subpage .dracego'));
      L.must('.overlay.subpage .dracego');
      await L.finish();
      await L.home();
      await L.more('.freego');
      await L.until('the free list', () => !!L.one('.overlay.subpage .pick'));
      const all = document.querySelectorAll('.overlay.subpage .pick');
      all[i % all.length].click();
      await L.finish();
      await L.home();
      if (await L.more('.shiftgo')) {
        await L.finish();
        await L.home();
      }
    },
  },
  // the rally: its page, a stage, the page again, given up
  rally: {
    per: 'a rally stage ridden and the run ended',
    save: RICH,
    query: RACE,
    turn: 1,
    turns: 14,
    warm: 4,
    once: async () => {
      const page = () => L.one('.overlay.rallypage');
      await L.more();
      L.must('.overlay.morepage .dept[data-dept="rally"]');
      await L.until(
        'the rally',
        () => {
          L.click('.overlay.subpage .signgo');
          return !!page();
        },
        2,
        400,
      );
      // on from wherever the run stands to the next stage, or its end
      for (let k = 0; k < 40 && page(); k++) {
        await L.until(
          'something to press',
          () => !!page()?.querySelector('.rago, .radoneb, .raend, .offer, .raoffer button'),
          2,
          200,
        );
        L.click('.rago', page()) ||
          L.click('.raoffer button', page()) ||
          L.click('.raend', page()) ||
          L.click('.radoneb', page());
        window.__clock.beats(4, 1000 / 30);
        await L.rest(20);
      }
      await L.until('the stage', () => G.state === 'race', 4);
      await L.until('racing', L.racing, 10);
      await L.until('the rally again', () => G.state === 'results' && !!page(), 30, 900, 1);
      window.__clock.beats(20, 1000 / 30);
      // a card that has just come up takes no tap for a moment
      await L.until('the title', () => L.title() || (L.click('.back', page()), false));
    },
  },
  // the launch over the title: three rounds
  launch: {
    per: 'two launches and home',
    save: RICH,
    query: RACE,
    turn: 5,
    turns: 9,
    warm: 2,
    once: async (i) => {
      G.save.div = i % 5;
      await L.more('.launchgo');
      for (let k = 0; k < 2; k++) {
        await L.until('the run-up', () => !!L.one('.launch .lmeter'));
        await L.until('the lip', () => !!L.one('.launch .lmeter.near'), 4);
        L.one('.launch').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: 9 }));
        await L.until('the card', () => !!L.one('.launch .lcard'), 10);
        if (!k) L.must('.launch .lagain');
      }
      L.must('.launch .lback');
      await L.until('the title', L.title);
    },
  },
};

/** The two that need more than the bot's page. */
Object.assign(ROUTES, {
  // without the bot: nobody steers, the rider falls, and the best moment is shown again before the card
  replay: {
    per: 'a race of a player, its best moment again, and home',
    save: RICH,
    query: 'lang=en&len=500',
    plain: true,
    turn: 2,
    turns: 9,
    warm: 3,
    once: async () => {
      L.must('#title .primary');
      await L.until('away', () => L.at() === 'race', 4);
      let cine = false;
      await L.until(
        'results',
        () => {
          cine ||= !!L.one('.cine .replaytag');
          return L.results();
        },
        6,
        6000,
        1,
      );
      L.replays = (L.replays ?? 0) + (cine ? 1 : 0);
      window.__clock.beats(40, 1000 / 30);
      await L.home();
    },
  },
  // a room of one's own on a relay on this machine, seven riders of the game's, and home. In step with real time
  online: {
    per: 'an online race alone in a room, and home',
    save: RICH,
    query: RACE,
    turn: 1,
    turns: 9,
    warm: 2,
    setup: async () => {
      const port = await freePort();
      const r = await relay(port);
      if (!r.up) throw new Error(`no relay: ${r.said().slice(-300)}`);
      return { query: `&relay=ws://127.0.0.1:${port}`, stop: () => r.stop() };
    },
    once: async () => {
      const rooms = () => L.one('.overlay.mppage');
      const real = (what, ok, tries) => L.until(what, ok, 2, tries, 1000 / 15);
      await L.more();
      await real('the online door', () => !!L.one('.overlay.morepage .mpgo'), 200);
      L.must('.overlay.morepage .mpgo');
      await real('the rooms', () => !!rooms()?.querySelector('.mpnew'), 200);
      L.must('.mpnew', rooms());
      await real('the lobby', () => !!rooms()?.querySelector('.mpgonow'), 200);
      L.must('.mpgonow', rooms());
      await real('the race', () => G.state === 'race' && !rooms(), 300);
      await real('its results', () => !!L.one('.overlay.mpres .mprow'), 2400);
      await L.back();
    },
  },
});

/** What `once` calls by a short name, put into the page beside the gauges. */
export const helpers = `__lp.elsewhere = (i) => { const G = __game; ${elsewhere} };`;

/** `f` of a route, called with `i`, as an expression for the page. */
export const lap = (f, i) => `((L, G) => (${f})(${i}))(__lp, window.__game)`;
