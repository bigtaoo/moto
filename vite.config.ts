import { defineConfig, type Plugin } from 'vite';
import { readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { legalPages } from './scripts/legalPages.ts';
import { slimThree } from './scripts/slimThree.ts';

// the build on every analytics event (src/telemetry.ts), so metrics compare release to release. The package
// version alone stayed 0.2.0 across a dozen sandbox uploads, so builds could only be told apart by time:
// the commit goes on it too (3.3.62), with `+dirty` when the tree had changes nobody committed.
const pkg = (JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string })
  .version;
const git = (cmd: string): string => {
  try {
    return execSync(cmd, { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
  } catch {
    return '';
  }
};
const rev = git('git rev-parse --short=7 HEAD');
const version = rev ? `${pkg}+${rev}${git('git status --porcelain -uno') ? '.dirty' : ''}` : pkg;

// ?stats in a dev build posts its samples here (src/view/devStats.ts): one line each in the dev server's log, so
// a phone on USB (`adb reverse tcp:5182 tcp:5182`, the `phone` entry in .claude/launch.json) can be measured from the desktop. Dev server only.
const phoneStats = (): Plugin => ({
  name: 'phone-stats',
  configureServer(server) {
    server.middlewares.use('/__stats', (req, res) => {
      let body = '';
      req.on('data', (c: Buffer) => (body += c));
      req.on('end', () => {
        try {
          const m = JSON.parse(body) as { id: string; device?: unknown; samples?: Record<string, unknown>[] };
          if (m.device) console.log(`[stats ${m.id}] device ${JSON.stringify(m.device)}`);
          for (const s of m.samples ?? []) {
            console.log(
              `[stats ${m.id}] ${s.at} ${s.fps} fps worst ${s.worst} ms slow ${s.slow} | ${s.calls} calls ${Math.round(Number(s.tris) / 1000)}k tris ${s.geos} geos ${s.tex} tex ${s.progs} progs`,
            );
          }
        } catch {
          /* not ours */
        }
        res.statusCode = 204;
        res.end();
      });
    });
  },
});

// Relative base: portals serve the zip from a sub-path (same as Swarm Orbit).
export default defineConfig({
  base: './',
  plugins: [phoneStats(), slimThree(), legalPages()],
  define: { __BUILD__: JSON.stringify(version) },
  server: { port: 5180, watch: { ignored: ['**/docs/**', '**/dist/**', '**/store/**'] } },
  // three.js is one ~700 kB chunk; scripts/checkBundle.mjs holds the real budget. It goes in a chunk of
  // its own (S03): the engine changes once a dependency bump, the game every release, so a returning
  // player's cache keeps the bigger half. The screens a first race doesn't use load on first use.
  // S11: every game module the first screen loads goes in one `app` chunk. Left to itself, rolldown split
  // modules shared with a lazy screen (sim/ladder, the rng) into little chunks of their own, each
  // compressing worse than inside the big one: 0.6 kB on the first screen, and which modules split
  // changed with any new lazy import (3.3.107).
  build: {
    chunkSizeWarningLimit: 900,
    rolldownOptions: {
      // §3.3.213: a module imported both ways stays where the static import puts it and the dynamic one fetches
      // nothing. That is a slip somebody means to know about, so it stops the build rather than scroll past
      onLog(level, log, next) {
        if (log.code === 'INEFFECTIVE_DYNAMIC_IMPORT') throw new Error(log.message);
        next(level, log);
      },
      output: {
        codeSplitting: {
          groups: [
            { name: 'three', test: /node_modules[\\/]three[\\/]/ },
            // §3.3.163: the made sounds and the interface's sound cues load together on the first tap; one chunk
            // compresses their shared names once (0.3 kB less than two)
            { name: 'synth', test: /[\\/]src[\\/]view[\\/](synth|uiSounds)\.ts$/ },
            // §3.3.174: the rivals' looks, lines and gear load together (rivalsLoad.ts) and the live event's More
            // page with its event page; one chunk each compresses their shared names once (0.7 kB less in all).
            // Only the named modules go in: with the default, the group pulls the app modules they import out of
            // the first screen and becomes an initial chunk itself
            {
              name: 'rivals',
              test: /[\\/]src[\\/]view[\\/](looks|talk|gear|exhaust)\.ts$/,
              includeDependenciesRecursively: false,
            },
            // §3.3.262: every look there is, what draws them, and the two things that hand them out or count them (the
            // week's prize, the book): none of it is needed before a first race is drawn, and a boot already waits
            // for what draws them (rivalsLoad.ts), so this is that request, bigger, and not one more
            {
              name: 'wardrobe',
              test: /[\\/]src[\\/](wardrobe|wardrobeMore|weekPay|book|ach2|view[\\/]wardrobeModels)\.ts$/,
              includeDependenciesRecursively: false,
            },
            {
              name: 'eventPages',
              test: /[\\/]src[\\/]view[\\/](liveMore|eventPage)\.ts$/,
              includeDependenciesRecursively: false,
            },
            // P05: what a race and the More page pay by (the season's score, the welcome back, the ad's double) load
            // together, and the return page, which needs them too, is a chunk of its own that no race fetches.
            // §3.3.174: so do the store's three modules
            {
              name: 'season',
              test: /[\\/]src[\\/](season|welcome|liveTake)\.ts$/,
              includeDependenciesRecursively: false,
            },
            {
              name: 'pay',
              test: /[\\/]src[\\/](view[\\/])?(paidGoods|platformPay|storePage)\.ts$/,
              includeDependenciesRecursively: false,
            },
            // G01: the crash lab. What every department shares and all sixteen shells are one chunk, its words'
            // loader another, and the rules of all the departments a third (§3.3.216): they are always fetched
            // together and count only together (src/app/overScreens.ts `rules`), and as fifteen requests one of them
            // refused lost the lot. A new department needs no line here. Pages split by their dynamic imports.
            // core/price.ts stays out (§3.3.208): the garage's prices need it on the first screen, and in here it
            // would bring all of the lab with it, 12 kB. The tables the core reads from a department are in
            // (§3.3.211): with the rules they made a ring with this one (scripts/checkBundle.mjs). So are
            // the classes' rules in the sim (§3.3.213), which only its core/build.ts asks for, and the archive's
            // levels, which the profile reads without the rest. crew/wing.ts is with nobody: the race's paint shop
            // reads it before the first race, and must not bring the lab along
            {
              name: 'labWords',
              test: /[\\/]src[\\/]i18n[\\/]lab\.ts$/,
              includeDependenciesRecursively: false,
            },
            // one chunk of words a language, all the departments' (§3.3.216; scripts/checkBundle.mjs `LAB`)
            {
              name: (id: string) => `${/[\\/](\w+)\.\w+\.ts$/.exec(id)?.[1]}.lab`,
              test: /[\\/]src[\\/]i18n[\\/]lab[\\/]\w+[\\/]\w+\.\w+\.ts$/,
              includeDependenciesRecursively: false,
            },
            {
              name: 'lab',
              test: /[\\/]src[\\/]lab[\\/](core[\\/](?!price\.)[^\\/]+|\w+[\\/]index|crew[\\/]table|licence[\\/]numbers|archive[\\/](levels|road))\.ts$|[\\/]src[\\/](sim[\\/](classParts|puddles|wrongWay)|i18n[\\/]late[\\/]spare)\.ts$/,
              includeDependenciesRecursively: false,
            },
            // with the two files outside src/lab that nobody else on the way needs: apart, they made a ring with it
            {
              name: 'labRules',
              test: /[\\/]src[\\/](lab[\\/](?!core[\\/]|crew[\\/]wing\.)\w+[\\/][^\\/]+|sim[\\/]hunt|rebirth)\.ts$/,
              includeDependenciesRecursively: false,
            },
            // §3.3.216: the lab's scraps, which were a request each. What needs no rules (the lobby and the pages
            // outside the lab read these). The player's title reads the sponsors' rules: in here it shut the lobby
            // whenever those did not come (§3.3.221). Then the departments' rows on a results card, always fetched
            // together; and what the lobby asks for beside itself: the lines at its top and the sign before a new door
            {
              name: 'labShared',
              test: /[\\/]src[\\/]view[\\/]lab[\\/](gapRow|labAd|rows|shy|weekEnds)\.ts$/,
              includeDependenciesRecursively: false,
            },
            {
              name: 'labRows',
              test: /[\\/]src[\\/]view[\\/]lab[\\/](?!gapRow)\w+Row\.ts$/,
              includeDependenciesRecursively: false,
            },
            {
              name: 'labHall',
              test: /[\\/]src[\\/]view[\\/]lab[\\/](signPage|sponsorPurse|sponsorStrip|trophyArt|trophyStrip)\.ts$/,
              includeDependenciesRecursively: false,
            },
            // §3.3.177: the card a challenge link opens rides in the ghost's chunk, which it needs anyway (the
            // dared race is on the friend's road and its card says who won): 0.1 kB less than a chunk of its own
            {
              name: 'ghostRun',
              test: /[\\/]src[\\/](netGhost|app[\\/](ghostRun|dareOffer)|view[\\/](ghostView|darePage))\.ts$/,
              includeDependenciesRecursively: false,
            },
            // P13: what waits until the game is up and the fetch of the remote switches, one name on the first screen
            // (what they say, src/remote.ts, is asked there: an ad's placement, the licence plate)
            {
              name: 'after',
              test: /[\\/]src[\\/](remoteLoad|app[\\/]afterReady)\.ts$/,
              includeDependenciesRecursively: false,
            },
            // X06: a page over the scene and how it is drawn, a part to a frame: together wherever there is a page, and
            // the first screen lists one name for them and not eight
            {
              name: 'page',
              test: /[\\/]src[\\/]view[\\/](arm|drawn|gpuFree|inTurn|patch|patchParts|scrollHint|subpage|lab[\\/]look)\.ts$/,
              includeDependenciesRecursively: false,
            },
            { name: 'app', tags: ['$initial'], test: /[\\/]src[\\/]/ },
          ],
        },
      },
    },
  },
  // `npm run coverage`. What is measured is what a node test can actually reach and judge: the
  // simulation, the game flow, the language table lookups, and the two view modules that hold real
  // logic (the audio mixer, the quality ladder). Left out are the entry point, the modules that only
  // exist to drive three.js, the DOM or the host's SDK, and the six translation tables, which are data
  // and are checked key by key in i18n.test.ts instead. Measured against everything, the drawing code
  // buries the number that matters under a few thousand lines nothing here can run (doc 3.3.32).
  test: {
    // Vitest's default is 5 s. That is a number nobody here chose, and it is the wrong one for this
    // suite: a dozen of these tests are deterministic sim loops -- seeds x 300 simulated seconds --
    // that honestly take two to five, so what they run against is a budget, not a hang. Two of them
    // failed CI on separate commits inside one day, each a few hundred ms over, and each time the
    // answer was one more per-test argument; six of those had piled up. So the number is set once,
    // here. A test that really hangs still dies, thirty seconds later. The 90_000s that remain are
    // three that only add up what tests before them played out (S03 cut the two AI ones into 20-seed
    // pieces of their own, which fit inside 30 s even under coverage) and career.test.ts's long one.
    // Those thirty seconds are CI's, which has its machine to itself. On a desk where several sessions run the whole
    // suite at once (docs/养成开发计划.md §1.4) a test of three seconds has taken thirty-three, and four runs in a row
    // each failed on a different one (G02): the clock was measuring the neighbours. So a desk gets 120, and half
    // the cores a run; CI still says when a test has really grown slow.
    // §3.3.264: a hook gets what a test gets. Vitest gives it 10 s, and what the hooks here do is read modules (the
    // lab's rules, the words): under two seconds alone, over ten when other sessions have the cores.
    testTimeout: process.env.CI ? 30_000 : 120_000,
    hookTimeout: process.env.CI ? 30_000 : 120_000,
    maxWorkers: process.env.CI ? undefined : '50%',
    // A parallel session works in its own checkout under .claude/worktrees/, with its own copy of every
    // test. Picked up from here, the whole suite ran twice on one CPU and seven sim loops blew their
    // budgets (3.3.94). Each checkout runs its own tests.
    exclude: ['**/node_modules/**', '**/.git/**', '.claude/**'],
    coverage: {
      provider: 'v8',
      include: [
        'src/*.ts',
        'src/app/**/*.ts',
        'src/lab/**/*.ts',
        'src/sim/**/*.ts',
        'src/i18n/index.ts',
        'src/view/audio.ts',
        'src/view/quality.ts',
      ],
      exclude: ['src/**/*.test.ts', 'src/main.ts', 'src/platform.ts', 'src/haptics.ts'],
      reporter: ['text-summary'],
      // S03: floors a little under what the suite reached on 12-08 (sim 98.9 / 98.3 / 99.4 / 97.6 and
      // flow 90.1 / 86.1 / 82.7 / 82.9, lines / statements / functions / branches), so a change that
      // lands untested code in either layer fails `npm run check` instead of slowly wearing them down.
      // T03 (§3.3.119): src/app/ counted too (73.0 / 69.8 / 47.6 / 57.4 on 12-13, with director, boot,
      // launch mode, the ghost and the race tested; the over-screens are the gap), and the flow's floors
      // raised to what its new tests reached (93.9 / 92.3 / 90.2 / 86.8)
      thresholds: {
        'src/sim/**/*.ts': { lines: 98, statements: 97, functions: 98, branches: 96 },
        'src/*.ts': { lines: 92, statements: 90, functions: 88, branches: 84 },
        'src/lab/**/*.ts': { lines: 95, statements: 92, functions: 92, branches: 85 }, // G01
        'src/app/**/*.ts': { lines: 70, statements: 67, functions: 45, branches: 55 },
      },
    },
  },
});
